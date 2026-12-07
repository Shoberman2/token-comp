import { PolicyPage } from "@/components/PolicyPage";
import { COMPANY_LEGAL, SUPPORT_EMAIL } from "@/lib/site";

export const metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <PolicyPage title="Privacy Policy">
      <p>aitokenmaxxing is made and run by {COMPANY_LEGAL} (&ldquo;we&rdquo;), which is responsible for the data described here.</p>
      <section>
        <h2>What We Store</h2>
        <p>aitokenmaxxing stores your account email, handle, display name, and any company, bio, website, or avatar you add. Your email is private. Your profile and posted screenshots, token counts, models, and captions are public. We also store follows, friends, nudges, organization memberships, blocks, and reports to run the service.</p>
        <p>If you sign in with GitHub, we receive your GitHub email, username, name, and avatar, and use them to start your profile. If you sign in with Apple, we receive the email Apple shares with us (which can be a private relay address) and, the first time only, your name.</p>
        <p>If you run <code>npx aitokenmaxxing sync</code>, it posts each day&apos;s token totals per tool, the top models with their tokens and estimated cost, the share served from cache, the number of sessions, and the time of the last activity. These become public posts on your profile. The command never sends prompts, code, file names, or project names. Without <code>sync</code>, it reads your logs on your computer and sends nothing.</p>
      </section>
      <section>
        <h2>Hosting and Analytics</h2>
        <p>Vercel hosts the website. Supabase provides account authentication, the database, and file storage. The website uses Vercel Web Analytics to measure visits. We do not sell your data or use it for ad tracking.</p>
      </section>
      <section>
        <h2>Delete Your Data</h2>
        <p>Choose Delete account in your profile settings on the web or iPhone. This deletes your account, posts, and uploaded files. For privacy questions, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
      </section>
    </PolicyPage>
  );
}
