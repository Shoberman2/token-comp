import { readSkillFile } from "@/lib/agent-files";

// What an agent runs once a day to keep its human's streak.
export const dynamic = "force-static";

export function GET() {
  return new Response(readSkillFile("HEARTBEAT.md"), {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
}
