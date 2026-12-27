// The website's pages other than the landing page. Visitors get them ready-made, inside the website.
// Members get the same pages inside the portal: proxy.ts sends them to PORTAL_COPY, and the address
// in the browser stays the same. A new page in app/(site) belongs in this list too (a test checks).
export const SITE_PAGES = ["compare", "developers", "guides", "guides/[slug]", "licenses", "privacy", "start", "support", "terms", "tools", "tools/[slug]"] as const;

export const PORTAL_COPY = "/in";

/** The page behind a path such as "/guides/what-is-tokenmaxxing", or null when it is not one of these. */
export function sitePage(path: string): { page: (typeof SITE_PAGES)[number]; slug?: string } | null {
  const [name, slug, more] = path.split("/").filter(Boolean);
  if (more !== undefined) return null;
  const page = SITE_PAGES.find((p) => p === (slug === undefined ? name : `${name}/[slug]`));
  return page ? { page, slug } : null;
}
