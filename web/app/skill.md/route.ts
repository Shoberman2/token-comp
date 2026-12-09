import { readSkillFile } from "@/lib/agent-files";

// The agent skill: read it and follow it. Same file as plugins/aitokenmaxxing/skills/aitokenmaxxing.
export const dynamic = "force-static";

export function GET() {
  return new Response(readSkillFile("SKILL.md"), {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
}
