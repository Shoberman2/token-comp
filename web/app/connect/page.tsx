import { redirect } from "next/navigation";
import { ConnectComputer } from "@/components/ConnectComputer";
import { PageHeader } from "@/components/PageHeader";
import { getUserById } from "@/lib/social";
import { createServerSupabaseClient, getCurrentSupabaseUser } from "@/lib/supabase/server";

export const metadata = {
  title: "Connect your computer",
};

export const dynamic = "force-dynamic";

function one(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

// `npx aitokenmaxxing login` opens this page. Approving it sends a sync token back to the
// command, which listens on 127.0.0.1 on the same computer.
export default async function ConnectPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const rawPort = Number(one(params.port));
  const port = Number.isInteger(rawPort) && rawPort >= 1024 && rawPort <= 65535 ? rawPort : null;
  const state = /^[A-Za-z0-9_-]{16,64}$/.test(one(params.state)) ? one(params.state) : null;
  const name = one(params.name).replace(/[^\w .'-]/g, "").trim().slice(0, 40) || "this computer";
  const challenge = /^[A-Za-z0-9_-]{43}$/.test(one(params.challenge)) ? one(params.challenge) : null;

  const user = await getCurrentSupabaseUser();
  // Without a challenge there is nothing to approve, only the command to show, so no sign-in first.
  if (!user && challenge) {
    const query = new URLSearchParams();
    if (port && state) {
      query.set("port", String(port));
      query.set("state", state);
    }
    query.set("challenge", challenge);
    query.set("name", name);
    redirect(`/login?next=${encodeURIComponent(`/connect?${query}`)}`);
  }

  const profile = user ? await getUserById(user.id, await createServerSupabaseClient()) : null;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <PageHeader
        title="Connect your computer"
        sub={`Post your daily AI coding totals${profile ? ` to @${profile.handle}` : ""} with npx aitokenmaxxing.`}
      />
      <ConnectComputer
        port={port && state ? port : null}
        state={port && state ? state : null}
        challenge={challenge}
        name={name}
      />
    </div>
  );
}
