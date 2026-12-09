import { skillManifest } from "@/lib/agent-files";

// The skill's version and file list, so agents know when to read skill.md again.
export const dynamic = "force-static";

export function GET() {
  return Response.json(skillManifest());
}
