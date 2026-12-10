"use client";

import { useState } from "react";

type ShareButtonProps = {
  path: string;
  title: string;
  text: string;
  label?: string;
  className?: string;
};

export function ShareButton({
  path,
  title,
  text,
  label = "Share",
  className = "",
}: ShareButtonProps) {
  const [copied, setCopied] = useState(false);

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const input = document.createElement("textarea");
      input.value = url;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      input.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  async function share() {
    const url = new URL(path, window.location.origin).toString();
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await copy(url);
  }

  return (
    <button
      type="button"
      onClick={share}
      className={`btn btn-soft btn-sm ${className}`}
      aria-label={`${label} this burn`}
    >
      {copied ? "Link copied" : label}
    </button>
  );
}
