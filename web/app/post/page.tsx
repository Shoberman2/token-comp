import { PostForm } from "@/components/PostForm";
import { PageHeader } from "@/components/PageHeader";

export const metadata = {
  title: "Post your burn — aitokenmaxxing",
};

export default function PostPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Post token usage" sub="Upload a usage screenshot and select the AI model" />
      <PostForm />
      <p className="text-sm text-fog">
        Code with Claude Code, Codex, Gemini CLI, OpenCode, Copilot or another AI agent? Run <code className="font-mono text-bone">npx aitokenmaxxing sync</code> in a terminal to post your real daily totals from all of them instead of a screenshot.
      </p>
    </div>
  );
}
