import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite, types } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, vi } from "vitest";

// The real routes, the real supabase-js client and the real migrations. Only the hosted service in
// between is replaced: fetch() answers from a Postgres that runs inside the test, as the role and
// person the request signs in as, so grants and row policies decide what comes back.
//
// Not covered: sign-in through cookies, and Supabase's own Auth and Storage services.

const root = path.resolve(__dirname, "../..");
const migrations = path.join(root, "supabase/migrations");

let db: PGlite;

/** Call once at the top of a test file. */
export function startSupabase() {
  beforeAll(async () => {
    // Dates and numerics as PostgREST writes them: "2026-12-24" and a number.
    db = await PGlite.create({ extensions: { pgcrypto }, parsers: { [types.DATE]: String, [types.NUMERIC]: Number } });
    await db.exec(readFileSync(path.join(__dirname, "project.sql"), "utf8"));
    for (const file of readdirSync(migrations).filter((name) => name.endsWith(".sql")).sort()) {
      await migrate(file);
    }
    vi.stubGlobal("fetch", answer);
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    await db.close();
  });
}

/** Runs one migration, as on a database that already has posts. */
export async function migrate(file: string) {
  await db.exec(readFileSync(path.join(migrations, file), "utf8"));
}

/** Straight to the database, past every rule. For setting things up and looking at what was stored. */
export async function sql<Row = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<Row[]> {
  return (await db.query<Row>(text, params)).rows;
}

export type Person = { id: string; handle: string; token: string; joinCode: string };

let people = 0;
/** Someone with a confirmed account. Their token signs a request in as them. */
export async function person(name = "person"): Promise<Person> {
  const handle = `${name}_${(people += 1)}`;
  const [user] = await sql<{ id: string }>(
    `insert into auth.users (email, password, email_confirmed_at, raw_user_meta_data)
     values ($1, 'password', now(), $2) returning id`,
    [`${handle}@example.com`, { handle, display_name: name }],
  );
  const [profile] = await sql<{ join_code: string }>("select join_code from public.profiles where id = $1", [user.id]);
  return { id: user.id, handle, token: `token-${user.id}`, joinCode: profile.join_code };
}

export async function follow(from: Person, to: Person) {
  await sql("insert into public.follows (follower_id, following_id) values ($1, $2)", [from.id, to.id]);
}

export async function burn(by: Person, tokens = 1_000_000, daysAgo = 0): Promise<string> {
  const [row] = await sql<{ id: string }>(
    `insert into public.burns (user_id, tokens, cost, model, image_url, caption, created_at)
     values ($1, $2, 1.5, 'Claude Code', 'https://example.com/a.png', 'A day', now() - make_interval(days => $3)) returning id`,
    [by.id, tokens, daysAgo],
  );
  return row.id;
}

type Handler = (request: Request, context: { params: Promise<never> }) => Response | Promise<Response>;
type Call = { as?: Person | string; body?: unknown; path?: string; headers?: Record<string, string>; params?: Record<string, string> };

/** Calls a route handler and reads its JSON. `as` is a person, or any other token. */
export async function call(handler: Handler, method: string, { as, body, path: url = "/", headers = {}, params = {} }: Call = {}) {
  const token = typeof as === "string" ? as : as?.token;
  const form = body instanceof FormData;
  const request = new Request(new URL(url, "http://site.test"), {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined && !form ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : form || typeof body === "string" ? (body as BodyInit) : JSON.stringify(body),
  });
  const response = await handler(request, { params: Promise.resolve(params as never) });
  const text = await response.text();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: response.status, body: (text ? JSON.parse(text) : null) as any, text };
}

export const image = (type = "image/png", bytes = 10) => new File([new Uint8Array(bytes)], "picture", { type });
export function form(fields: Record<string, string | File>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

/* ------------------------------ The stand-in service ------------------------------ */

type Tx = { query: <Row>(text: string, params?: unknown[]) => Promise<{ rows: Row[] }> };
type Row = Record<string, unknown>;
class ServiceError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const userId = (headers: Headers) => headers.get("authorization")?.match(/^Bearer token-(.+)$/)?.[1] ?? "";

async function answer(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const headers = new Headers(init.headers);
  const method = init.method ?? "GET";
  const json = () => (typeof init.body === "string" ? JSON.parse(init.body) : {});
  if (url.host !== "supabase.test") throw new Error(`A test must not reach ${url.host}`);
  try {
    if (url.pathname.startsWith("/auth/v1/")) return await auth(url, method, headers, json());
    const id = userId(headers);
    const role = id ? "authenticated" : "anon";
    return await db.transaction(async (tx) => {
      await tx.query("select set_config('request.user_id', $1, true)", [id]);
      await tx.exec(`set local role ${role}`);
      return url.pathname.startsWith("/storage/v1/")
        ? await storage(tx as Tx, url, method, headers, init.body, id)
        : await rest(tx as Tx, url, method, headers, json());
    });
  } catch (error) {
    const { status, code, message } = error as ServiceError;
    if (!code) throw error;
    const known: Record<string, number> = { "42501": 403, "23505": 409, "23503": 409, "28000": 403 };
    return Response.json({ code, message, details: null, hint: null }, { status: status ?? known[code] ?? 400 });
  }
}

async function auth(url: URL, method: string, headers: Headers, body: Row): Promise<Response> {
  const user = (row?: Row) => row && { id: row.id, email: row.email, aud: "authenticated", app_metadata: {}, user_metadata: row.raw_user_meta_data, created_at: "2026-01-01T00:00:00Z" };
  const session = (row: Row) => ({ access_token: `token-${row.id}`, refresh_token: `refresh-${row.id}`, token_type: "bearer", expires_in: 3600, expires_at: 4_000_000_000, user: user(row) });
  const refuse = (message: string) => Response.json({ code: 400, error_code: "invalid", msg: message }, { status: 400 });
  const find = async (where: string, value: unknown) => (await sql(`select * from auth.users where ${where}`, [value]))[0];

  if (url.pathname.endsWith("/user")) {
    const id = userId(headers);
    const row = /^[0-9a-f-]{36}$/.test(id) ? await find("id = $1", id) : undefined;
    return row ? Response.json(user(row)) : Response.json({ code: 401, error_code: "bad_jwt", msg: "invalid JWT" }, { status: 401 });
  }
  if (url.pathname.endsWith("/token")) {
    const grant = url.searchParams.get("grant_type");
    const row = grant === "password" ? await find("email = $1", body.email)
      : grant === "refresh_token" ? await find("'refresh-' || id = $1", body.refresh_token)
      : await find("'apple-' || id = $1", body.id_token);
    if (!row || (grant === "password" && row.password !== body.password)) return refuse("Invalid login credentials");
    return Response.json(session(row));
  }
  if (url.pathname.endsWith("/signup")) {
    const [row] = await sql("insert into auth.users (email, password, raw_user_meta_data) values ($1, $2, $3) returning *", [body.email, body.password, body.data]);
    return Response.json(user(row)); // the email is not confirmed yet, so there is no session
  }
  if (url.pathname.endsWith("/logout")) return new Response(null, { status: 204 });
  throw new Error(`The stand-in does not know ${method} ${url.pathname}`);
}

async function storage(tx: Tx, url: URL, method: string, headers: Headers, body: unknown, owner: string): Promise<Response> {
  const [, list, bucket, name] = decodeURIComponent(url.pathname).match(/\/object\/(list\/)?([^/]+)\/?(.*)$/)!;
  if (list) {
    const { prefix, limit, offset } = JSON.parse(String(body));
    const { rows } = await tx.query<{ name: string; id: string | null }>(
      `select part as name, (array_agg(id) filter (where name = $2 || '/' || part))[1] as id
         from (select id, name, split_part(substr(name, length($2) + 2), '/', 1) as part from storage.objects
                where bucket_id = $1 and name like $2 || '/%') files
        group by part order by part limit $3 offset $4`,
      [bucket, prefix, limit, offset],
    );
    return Response.json(rows);
  }
  if (method === "DELETE") {
    const { rows } = await tx.query("delete from storage.objects where bucket_id = $1 and name = any($2) returning name", [bucket, JSON.parse(String(body)).prefixes]);
    return Response.json(rows);
  }
  const parts: unknown[] = body instanceof FormData ? [...body.values()] : [body];
  const file = parts.find((part) => typeof part !== "string") as File;
  const { rows: [limits] } = await tx.query<{ file_size_limit: number; allowed_mime_types: string[] }>("select * from storage.buckets where id = $1", [bucket]);
  if (file.size > Number(limits.file_size_limit) || !limits.allowed_mime_types.includes(file.type)) {
    throw new ServiceError(400, "InvalidFile", "The bucket does not take this file");
  }
  const upsert = headers.get("x-upsert") === "true" ? "on conflict (bucket_id, name) do update set owner_id = excluded.owner_id" : "";
  const { rows } = await tx.query<{ id: string }>(`insert into storage.objects (bucket_id, name, owner_id) values ($1, $2, $3) ${upsert} returning id`, [bucket, name, owner]);
  return Response.json({ Id: rows[0].id, Key: `${bucket}/${name}` });
}

/** Supabase sends at most this many rows, whatever the limit in the request. */
const MAX_ROWS = 1000;
const OPERATORS: Record<string, string> = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", ilike: "ilike" };
const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;
const column = (value: string) => `"${value.trim().replaceAll('"', '""')}"`;

function condition(name: string, filter: string): string {
  const [operator, ...rest] = filter.split(".");
  const value = rest.join(".");
  if (operator === "not") return `not (${condition(name, value)})`;
  if (operator === "is") return `${column(name)} is ${value === "null" ? "null" : quote(value)}`;
  if (operator === "in") {
    const list = value.slice(1, -1).split(",").filter(Boolean).map((item) => quote(item.replace(/^"|"$/g, "")));
    return list.length ? `${column(name)} in (${list.join(", ")})` : "false";
  }
  if (!OPERATORS[operator]) throw new Error(`The stand-in does not know the filter ${name}=${filter}`);
  return `${column(name)} ${OPERATORS[operator]} ${quote(operator === "ilike" ? value.replaceAll("*", "%") : value)}`;
}

function where(params: URLSearchParams): string {
  const parts = [...params]
    .filter(([key]) => !["select", "order", "limit", "offset", "columns"].includes(key))
    .map(([key, value]) => key !== "or" ? condition(key, value)
      : `(${value.slice(1, -1).split(",").map((part) => condition(part.slice(0, part.indexOf(".")), part.slice(part.indexOf(".") + 1))).join(" or ")})`);
  return parts.length ? ` where ${parts.join(" and ")}` : "";
}

// organization_members → organizations is the only relation a route asks for.
function selection(select: string | null): string {
  if (!select || select === "*") return "*";
  return select.split(/,(?![^(]*\))/).map((part) => {
    const embed = part.trim().match(/^organizations\((.+)\)$/);
    return embed ? `(select row_to_json(o) from (select ${embed[1]} from public.organizations where id = org_id) o) as organizations` : column(part);
  }).join(", ");
}

const tail = (params: URLSearchParams) =>
  (params.get("order") ? ` order by ${params.get("order")!.split(",").map((part) => part.replace(/^(\w+)\.?(asc|desc)?.*/, '"$1" $2')).join(", ")}` : "")
  + (params.get("limit") ? ` limit ${Number(params.get("limit"))}` : "")
  + (params.get("offset") ? ` offset ${Number(params.get("offset"))}` : "");

async function rest(tx: Tx, url: URL, method: string, headers: Headers, body: Row | Row[]): Promise<Response> {
  const params = url.searchParams;
  const rpc = url.pathname.match(/\/rpc\/(\w+)$/)?.[1];
  if (rpc) return Response.json(await callFunction(tx, rpc, body as Row, params));

  const table = `public.${column(url.pathname.split("/").pop()!)}`;
  const returning = headers.get("prefer")?.includes("return=representation") ? ` returning ${selection(params.get("select"))}` : "";
  const run = async () => {
    if (method === "GET" || method === "HEAD") return tx.query<Row>(`select ${selection(params.get("select"))} from ${table}${where(params)}${tail(params)}`);
    if (method === "DELETE") return tx.query<Row>(`delete from ${table}${where(params)}${returning}`);
    const rows = [body].flat() as Row[];
    const names = Object.keys(rows[0]).map(column).join(", ");
    const values = `select ${names} from json_populate_recordset(null::${table}, ${quote(JSON.stringify(rows))}::json)`;
    if (method === "POST") return tx.query<Row>(`insert into ${table} (${names}) ${values}${returning}`);
    return tx.query<Row>(`update ${table} set (${names}) = row(${Object.keys(rows[0]).map((name) => `(select ${column(name)} from (${values}) new)`).join(", ")})${where(params)}${returning}`);
  };
  const { rows } = await run();
  if (method === "HEAD") return new Response(null, { headers: { "content-range": `*/${rows.length}` } });
  if (headers.get("accept")?.includes("vnd.pgrst.object")) {
    if (rows.length !== 1) throw new ServiceError(406, "PGRST116", `The result contains ${rows.length} rows`);
    return Response.json(rows[0]);
  }
  return Response.json(rows.slice(0, MAX_ROWS));
}

async function callFunction(tx: Tx, name: string, args: Row, params: URLSearchParams): Promise<unknown> {
  const { rows: [found] } = await tx.query<{ many: boolean; table: boolean; types: Record<string, string> }>(
    `select p.proretset as many, (t.typtype = 'c' or t.typname = 'record') as table,
            (select json_object_agg(n, format_type(ty, null)) from unnest(p.proargnames[1:p.pronargs], p.proargtypes::oid[]) as a(n, ty)) as types
       from pg_proc p join pg_type t on t.oid = p.prorettype where p.pronamespace = 'public'::regnamespace and p.proname = $1`, [name]);
  if (!found) throw new ServiceError(404, "PGRST202", `Could not find the function public.${name}`);
  const keys = Object.keys(args);
  const list = keys.map((key, i) => `${column(key)} => $${i + 1}::${found.types[key]}`).join(", ");
  const values = keys.map((key) => (found.types[key] === "jsonb" ? JSON.stringify(args[key]) : args[key]));
  const { rows } = await tx.query<Row>(`select ${found.table ? "*" : "r"} from public.${column(name)}(${list}) as r${where(params)}${tail(params)}`, values);
  const results = found.table ? rows : rows.map((row) => row.r);
  return found.many ? results.slice(0, MAX_ROWS) : results[0] ?? null;
}
