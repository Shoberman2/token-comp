import Link from "next/link";
import { PolicyPage } from "@/components/PolicyPage";
import { COMPANY_LEGAL, SUPPORT_EMAIL } from "@/lib/site";

export const metadata = { title: "Terms of Use" };

export default function TermsPage() {
  return (
    <PolicyPage title="Terms of Use">
      <p>aitokenmaxxing is made and run by {COMPANY_LEGAL} (&ldquo;we&rdquo;). These terms apply to aitokenmaxxing on the web and on iPhone. By creating an account, you agree to these terms and the <Link href="/privacy">Privacy Policy</Link>. The iPhone app license is governed by <a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/">Apple’s Standard EULA</a>.</p>
      <section>
        <h2>Your Use of aitokenmaxxing</h2>
        <p>You may use aitokenmaxxing to track and share your AI usage. You keep ownership of what you post and give aitokenmaxxing permission to host and display it as part of the service. Only share content you have permission to post.</p>
      </section>
      <section>
        <h2>Community Rules</h2>
        <p>aitokenmaxxing has zero tolerance for objectionable content and abusive behavior. Hate speech, threats, harassment, sexually explicit content, and sharing someone else’s private information are prohibited. We may remove content or suspend or delete accounts that break these rules.</p>
      </section>
      <section>
        <h2>Report Abuse</h2>
        <p>Use the menu on a post or profile to report abuse or block someone. If you need help reporting abuse, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
      </section>
    </PolicyPage>
  );
}
