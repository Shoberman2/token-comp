import { NextResponse } from "next/server";
import { readViewer } from "@/lib/read-viewer";
import { createBurn, listBurns } from "@/lib/store";
import { saveImage } from "@/lib/storage";
import { getAuthenticatedRequest, isSupabaseConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
]);

// The database holds everybody to these too: burnt_private.check_burn_size().
const MAX_TOKENS_A_DAY = 100_000_000_000;
const MAX_COST = 1_000_000;

export async function GET(request: Request) {
  const { supabase, denied } = await readViewer(request);
  if (denied) return denied;
  const burns = await listBurns(100, supabase);
  return NextResponse.json({ burns });
}

export async function POST(req: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured. Add the Supabase env vars before users can post." },
      { status: 501 }
    );
  }

  const { supabase, user } = await getAuthenticatedRequest(req);

  if (!supabase || !user) {
    return NextResponse.json({ error: "Sign in before posting a burn." }, { status: 401 });
  }

  const contentType = req.headers.get("content-type") || "";
  if (!contentType.includes("multipart/form-data")) {
    return NextResponse.json(
      { error: "Send multipart/form-data with an image and tokens." },
      { status: 415 }
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Could not parse form data." }, { status: 400 });
  }

  const image = form.get("image");
  const tokens = Number(form.get("tokens"));

  if (!Number.isFinite(tokens) || tokens <= 0) {
    return NextResponse.json({ error: "Enter how many tokens you burned." }, { status: 400 });
  }
  if (tokens > MAX_TOKENS_A_DAY) {
    return NextResponse.json({ error: "That is more tokens than one person can use in a day." }, { status: 400 });
  }
  if (!(image instanceof File) || image.size === 0) {
    return NextResponse.json({ error: "Attach a screenshot of your usage." }, { status: 400 });
  }
  if (image.size > 12 * 1024 * 1024) {
    return NextResponse.json({ error: "Image is too large (max 12MB)." }, { status: 413 });
  }
  if (!ALLOWED_IMAGE_TYPES.has(image.type)) {
    return NextResponse.json(
      { error: "Use a JPG, PNG, WebP, GIF, HEIC, or HEIF image." },
      { status: 415 }
    );
  }

  const costRaw = form.get("cost");
  const cost = costRaw != null && costRaw !== "" ? Number(costRaw) : undefined;
  if (cost !== undefined && !(Number.isFinite(cost) && cost <= MAX_COST)) {
    return NextResponse.json({ error: "Enter a cost of at most $1,000,000." }, { status: 400 });
  }

  const caption = String(form.get("caption") || "").trim().slice(0, 180);
  const { data: objectionable, error: filterError } = await supabase.rpc("contains_objectionable_text", { input: caption });
  if (filterError) return NextResponse.json({ error: "Could not check this caption. Try again." }, { status: 500 });
  if (objectionable) {
    return NextResponse.json({ error: "Please remove objectionable language from your caption." }, { status: 400 });
  }

  try {
    const picture = await saveImage(image, user.id, supabase);
    const burn = await createBurn(
      {
        userId: user.id,
        tokens,
        cost,
        model: String(form.get("model") || "").trim() || undefined,
        imageUrl: picture.url,
        caption: caption || undefined,
      },
      supabase
    ).catch(async (error) => {
      // The post was refused: leave no picture behind. Without an answer (an empty code) it may have been stored.
      if (error?.code !== "") await supabase.storage.from("burns").remove([picture.path]);
      throw error;
    });

    return NextResponse.json({ burn }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not post this burn.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
