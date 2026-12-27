import { notFound } from "next/navigation";

// An address nothing answers. It has its own folder so members see that inside the portal, and without
// a loading screen, which would send "200 OK" before the 404.
export const metadata = { title: "Not found", robots: { index: false } };

export default function MissingPage() {
  notFound();
}
