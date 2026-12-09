import Link from "next/link";
import { PolicyPage } from "@/components/PolicyPage";
import { COMPANY_LEGAL, SUPPORT_EMAIL } from "@/lib/site";

import { pageMeta } from "@/lib/seo";
export const metadata = pageMeta({
  title: "Terms of Use",
  description: "The terms for using aitokenmaxxing on the web and on iPhone.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <PolicyPage title="Terms of Use">
      <p>aitokenmaxxing is made and run by {COMPANY_LEGAL} (&ldquo;we&rdquo;). These terms apply to aitokenmaxxing on the web and on iPhone. By creating an account, you agree to these terms and the <Link href="/privacy">Privacy Policy</Link>. The iPhone app license is governed by <a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/">Apple’s Standard EULA</a>.</p>
      <section>
        <h2>Who Can Use It</h2>
        <p>You must be at least 13 years old, and old enough to agree to these terms where you live, to create an account. Keep your sign-in details to yourself; you are responsible for what happens on your account.</p>
      </section>
      <section>
        <h2>Your Use of aitokenmaxxing</h2>
        <p>You may use aitokenmaxxing to track and share your AI usage. You keep ownership of what you post and give aitokenmaxxing permission to host and display it as part of the service. Only share content you have permission to post.</p>
      </section>
      <section>
        <h2>What Is Public</h2>
        <p>Your profile, synced daily totals, posts and captions are public. They can appear on your profile, in the feed, on leaderboards, on team pages and on the home page. Your email is never shown.</p>
      </section>
      <section>
        <h2>Numbers Are Estimates</h2>
        <p>Token counts come from the logs your AI tools keep on your computer, and costs are estimates at public API prices. They can be incomplete or wrong. They are not bills, and you should not rely on them for billing, budgeting or financial decisions.</p>
      </section>
      <section>
        <h2>Community Rules</h2>
        <p>aitokenmaxxing has zero tolerance for objectionable content and abusive behavior. Hate speech, threats, harassment, sexually explicit content, and sharing someone else’s private information are prohibited. We may remove content or suspend or delete accounts that break these rules.</p>
      </section>
      <section>
        <h2>Report Abuse</h2>
        <p>Use the menu on a post or profile to report abuse or block someone. If you need help reporting abuse, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
      </section>
      <section>
        <h2>Other Companies&apos; Names</h2>
        <p>aitokenmaxxing is independent. It is not affiliated with, sponsored by or endorsed by Anthropic, OpenAI, Google, xAI, GitHub, or the maker of any other tool or model it mentions. Their names and marks belong to their owners and are used only to say which tools and models aitokenmaxxing works with. See <Link href="/licenses">Licenses</Link> for the open source software we use.</p>
      </section>
      <section>
        <h2>Ending Your Account</h2>
        <p>You can delete your account at any time from your profile settings. We may suspend or close accounts that break these terms, or stop offering aitokenmaxxing, and will try to give notice when we reasonably can.</p>
      </section>
      <section>
        <h2>No Warranty</h2>
        <p>aitokenmaxxing is free and provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without warranties of any kind, to the fullest extent the law allows. We don&apos;t promise it will be accurate, uninterrupted or error free.</p>
      </section>
      <section>
        <h2>Limits on Liability</h2>
        <p>To the fullest extent the law allows, {COMPANY_LEGAL} is not liable for indirect, incidental, special or consequential damages, or for lost profits or data, arising from your use of aitokenmaxxing. Our total liability for any claim is limited to $50. Some places don&apos;t allow these limits, so they may not apply to you.</p>
      </section>
      <section>
        <h2>Changes</h2>
        <p>We may update these terms. If a change is significant, we will say so on the site before it takes effect. If you keep using aitokenmaxxing after that, the new terms apply. Questions go to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
        <p>Last updated December 7, 2026.</p>
      </section>
    </PolicyPage>
  );
}
