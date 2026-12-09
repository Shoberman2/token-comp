import Link from "next/link";
import { Fragment } from "react";

/** Renders a guide paragraph: plain text with `code` and [label](href) links. */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`|\[[^\]]+\]\([^)]+\))/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("`") && part.endsWith("`")) {
          return (
            <code key={i} className="font-mono text-[0.94em] text-bone">
              {part.slice(1, -1)}
            </code>
          );
        }
        const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (link) {
          const [, label, href] = link;
          if (href.startsWith("/")) {
            return (
              <Link key={i} href={href} className="text-bone underline underline-offset-4">
                {label}
              </Link>
            );
          }
          if (href.startsWith("https://")) {
            return (
              <a key={i} href={href} target="_blank" rel="noopener noreferrer" className="text-bone underline underline-offset-4">
                {label}
              </a>
            );
          }
          return <Fragment key={i}>{label}</Fragment>;
        }
        return <Fragment key={i}>{part}</Fragment>;
      })}
    </>
  );
}
