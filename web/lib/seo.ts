import type { Metadata } from "next";
import { COMPANY, COMPANY_LEGAL, COMPANY_URL, SITE_NAME, SITE_URL } from "./site";

// One place for page metadata and the structured data search engines and AI assistants read.
//
// Next.js replaces nested metadata objects (openGraph, twitter) per page instead of merging them,
// and a page that sets none inherits the layout's. Without this helper every page shared the home
// page's share title and URL.

const OG_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: "aitokenmaxxing: your daily AI tokens, shared" };

export function pageMeta({
  title,
  description,
  path,
  socialTitle,
  type = "website",
  images,
  noindex = false,
}: {
  /** The page's own title; the layout adds " · aitokenmaxxing". */
  title: string;
  description: string;
  /** The canonical path, starting with "/". */
  path: string;
  /** The share title, when it should differ from the page title. */
  socialTitle?: string;
  type?: "website" | "article" | "profile";
  images?: { url: string; width?: number; height?: number; alt?: string }[];
  noindex?: boolean;
}): Metadata {
  const shareTitle = socialTitle ?? `${title} · ${SITE_NAME}`;
  const shareImages = images ?? [OG_IMAGE];
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: shareTitle,
      description,
      url: path,
      siteName: SITE_NAME,
      type,
      images: shareImages,
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description,
      images: shareImages.map((i) => i.url),
    },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

export const ORG_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;
export const APP_ID = `${SITE_URL}/#software`;
const PARENT_ID = `${COMPANY_URL}/#organization`;

export const SAME_AS = [
  "https://www.npmjs.com/package/aitokenmaxxing",
  "https://github.com/Shoberman2/token-comp",
  "https://www.producthunt.com/products/burnt-2",
];

/** Organization and WebSite, on every page. */
export function siteJsonLd(description: string) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": ORG_ID,
        name: SITE_NAME,
        url: SITE_URL,
        logo: { "@type": "ImageObject", url: `${SITE_URL}/apple-icon.png`, width: 180, height: 180 },
        description,
        sameAs: SAME_AS,
        parentOrganization: { "@type": "Organization", "@id": PARENT_ID, name: COMPANY_LEGAL, alternateName: COMPANY, url: COMPANY_URL },
      },
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        name: SITE_NAME,
        url: SITE_URL,
        description,
        inLanguage: "en-US",
        publisher: { "@id": ORG_ID },
      },
    ],
  };
}

/** A trail of links from the home page to this one. */
export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "Home", path: "/" }, ...items].map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: `${SITE_URL}${item.path === "/" ? "" : item.path}`,
    })),
  };
}

export function faqPageJsonLd(faq: { q: string; a: string }[], path?: string) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    ...(path ? { url: `${SITE_URL}${path}` } : {}),
    mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}
