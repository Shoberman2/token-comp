import { PostForm } from "@/components/PostForm";
import { PageHeader } from "@/components/PageHeader";

export const metadata = {
  title: "Post your burn — Burnt",
};

export default function PostPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Post token usage" sub="Upload a usage screenshot and select the AI model" />
      <PostForm />
      <p className="text-sm text-fog">
        Use Claude Code or Codex? Run <code className="font-mono text-bone">npx aitokenmaxxing sync</code> in a terminal to post your real daily totals instead of a screenshot.
      </p>
    </div>
  );
}
