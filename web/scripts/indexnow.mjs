#!/usr/bin/env node
// Tells Bing and the other IndexNow engines (indexnow.org) about every page in the live sitemap,
// so new and changed pages get crawled in hours instead of weeks. Bing's index also feeds
// ChatGPT search and Copilot answers. Run after a production deploy that adds or changes pages:
//
//   npm run indexnow            # every URL in the sitemap
//   npm run indexnow -- /guides /guides/what-is-tokenmaxxing   # just these paths
//
// The key file lives in public/, so the key is public by design: it only proves the ping comes
// from this site.

const SITE = "https://www.aitokenmaxxing.co";
const HOST = "www.aitokenmaxxing.co";
const KEY = "6f595b2c9afc0d127a29dcc5b50788cf";

const paths = process.argv.slice(2);
let urls;
if (paths.length) {
  urls = paths.map((p) => (p.startsWith("http") ? p : `${SITE}${p.startsWith("/") ? p : `/${p}`}`));
} else {
  const res = await fetch(`${SITE}/sitemap.xml`);
  if (!res.ok) throw new Error(`sitemap.xml answered ${res.status}`);
  urls = [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
}
urls = [...new Set(urls)].filter((u) => u.startsWith(SITE)).slice(0, 10000);
if (!urls.length) throw new Error("No URLs to submit.");

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList: urls }),
});
// 200 and 202 both mean accepted.
console.log(`IndexNow answered ${res.status} for ${urls.length} URLs.`);
if (res.status !== 200 && res.status !== 202) {
  console.error(await res.text());
  process.exit(1);
}
