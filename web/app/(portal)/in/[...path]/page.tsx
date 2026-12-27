import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { viewer } from "@/lib/account";
import { sitePage, type SITE_PAGES } from "@/lib/site-pages";

type Params = { params: Promise<{ slug: string }> };
type SitePageModule = {
  default: (props: Params) => React.ReactNode | Promise<React.ReactNode>;
  metadata?: Metadata;
  generateMetadata?: (props: Params) => Promise<Metadata>;
};

const load: Record<(typeof SITE_PAGES)[number], () => Promise<unknown>> = {
  compare: () => import("@/app/(site)/compare/page"),
  developers: () => import("@/app/(site)/developers/page"),
  guides: () => import("@/app/(site)/guides/page"),
  "guides/[slug]": () => import("@/app/(site)/guides/[slug]/page"),
  licenses: () => import("@/app/(site)/licenses/page"),
  privacy: () => import("@/app/(site)/privacy/page"),
  start: () => import("@/app/(site)/start/page"),
  support: () => import("@/app/(site)/support/page"),
  terms: () => import("@/app/(site)/terms/page"),
  tools: () => import("@/app/(site)/tools/page"),
  "tools/[slug]": () => import("@/app/(site)/tools/[slug]/page"),
};

// These have the portal's own page title, which leaves room for the profile picture.
const TITLED = new Set<string>(["licenses", "privacy", "support", "terms"]);

type Props = { params: Promise<{ path: string[] }> };

async function find({ params }: Props) {
  const found = sitePage((await params).path.join("/"));
  if (!found || !(await viewer())) return null;
  return { name: found.page, page: (await load[found.page]()) as SitePageModule, props: { params: Promise.resolve({ slug: found.slug ?? "" }) } };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const found = await find(props);
  return found?.page.metadata ?? (await found?.page.generateMetadata?.(found.props)) ?? {};
}

/** A page of the website, for members, inside the portal. See lib/site-pages.ts. */
export default async function SitePageInPortal(props: Props) {
  const found = await find(props);
  if (!found) notFound();
  const Page = found.page.default;
  const page = <Page {...found.props} />;
  return TITLED.has(found.name) ? page : <div className="below-account">{page}</div>;
}
