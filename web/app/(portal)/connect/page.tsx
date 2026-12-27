import { redirect } from "next/navigation";
import { ConnectComputer } from "@/components/ConnectComputer";
import { PairComputer } from "@/components/PairComputer";
import { getUserById, hasPosted } from "@/lib/social";
import { createServerSupabaseClient, getCurrentSupabaseUser } from "@/lib/supabase/server";
import { TOOLS } from "@/lib/tools";

export const metadata = {
  title: "Connect your computer",
};

export const dynamic = "force-dynamic";

function one(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

// Where people land after signing up (`?first=1`), and where they add another computer: it shows one
// command to paste. `npx aitokenmaxxing login` also opens it, with a challenge. Approving that sends
// a one-time code back to the command, which listens on 127.0.0.1 on the same computer.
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
  if (!challenge) {
    const first = one(params.first) === "1";
    if (!user) redirect(`/login?next=${encodeURIComponent(first ? "/connect?first=1" : "/connect")}`);
    // Sign-in sends everyone here. People who already post go on to their profile.
    if (first && (await hasPosted(user.id, await createServerSupabaseClient()))) redirect("/profile");
    return <PairComputer tools={TOOLS.length} />;
  }
  if (!user) {
    const query = new URLSearchParams();
    if (port && state) {
      query.set("port", String(port));
      query.set("state", state);
    }
    query.set("challenge", challenge);
    query.set("name", name);
    redirect(`/login?next=${encodeURIComponent(`/connect?${query}`)}`);
  }

  const profile = await getUserById(user.id, await createServerSupabaseClient());

  return (
    <ConnectComputer
      port={port && state ? port : null}
      state={port && state ? state : null}
      challenge={challenge}
      name={name}
      handle={profile?.handle}
    />
  );
}
