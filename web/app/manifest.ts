import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "aitokenmaxxing — AI Token Tracker",
    short_name: "aitokenmaxxing",
    description: "Post AI token usage, keep a streak, and climb the leaderboard.",
    start_url: "/",
    display: "standalone",
    background_color: "#09090b",
    theme_color: "#09090b",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
