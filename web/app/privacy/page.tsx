import { PolicyPage } from "@/components/PolicyPage";
import { COMPANY_LEGAL, SUPPORT_EMAIL } from "@/lib/site";

import { pageMeta } from "@/lib/seo";
export const metadata = pageMeta({
  title: "Privacy Policy",
  description: "What aitokenmaxxing stores, what is public, what sync sends and how to delete your account.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <PolicyPage title="Privacy Policy">
      <p>aitokenmaxxing is made and run by {COMPANY_LEGAL} (&ldquo;we&rdquo;), which is responsible for the data described here.</p>
      <section>
        <h2>What We Store</h2>
        <p>aitokenmaxxing stores your account email, handle, display name, and any company, bio, website, or avatar you add. Your email is private. Your profile and posted screenshots, token counts, models, and captions are public. We also store follows, friends, nudges, organization memberships, blocks, and reports to run the service.</p>
        <p>If you sign in with GitHub, we receive your GitHub email, username, name, and avatar, and use them to start your profile. If you sign in with Apple, we receive the email Apple shares with us (which can be a private relay address) and, the first time only, your name.</p>
        <p>When you approve a post, or have chosen daily posts, <code>npx aitokenmaxxing</code> posts each day&apos;s token totals per tool, the top models with their tokens and estimated cost, the share served from cache, the number of sessions, and the time of the last activity. These become public posts on your profile. When you connect a computer, we store its name so you can recognize it. The command never sends prompts, code, file names, or project names. Otherwise, the usage report stays on your computer. To estimate costs, the CLI may download LiteLLM’s public price list from GitHub. This request contains no usage logs.</p>
      </section>
      <section>
        <h2>Hosting and Analytics</h2>
        <p>Vercel hosts the website. Supabase provides account authentication, the database, and file storage. The website uses Vercel Web Analytics to measure visits. We do not sell your data or use it for ad tracking.</p>
        <p>Vercel Web Analytics counts page views without cookies and without following you across other sites. Supabase also sends account emails, such as password resets. If you sign in with GitHub or Apple, they handle that sign-in under their own privacy policies. Some images, like the Product Hunt badge and GitHub avatars, load from those services, which can see your IP address when they do.</p>
      </section>
      <section>
        <h2>Cookies</h2>
        <p>We only set the cookies needed to keep you signed in. Your light or dark theme choice is saved in your browser and never sent to us.</p>
      </section>
      <section>
        <h2>Why We Use Your Data</h2>
        <p>We use your data to run your account and show what you choose to share (our agreement with you), to keep the service safe, prevent abuse and understand overall visits (our legitimate interests), and where the law requires it, to meet legal obligations.</p>
      </section>
      <section>
        <h2>Where It Is Stored</h2>
        <p>Your data is stored in the United States (Supabase, us-east-1). Our providers may process it in other countries, under their own data protection commitments.</p>
      </section>
      <section>
        <h2>How Long We Keep It</h2>
        <p>We keep your data while your account exists. When you delete your account, we delete your profile, posts and uploaded files right away. Copies in backups expire on the providers&apos; normal backup schedule.</p>
      </section>
      <section>
        <h2>Your Rights</h2>
        <p>You can see and change your profile at any time, and delete your account yourself. You can also email us to ask for a copy of your data, a correction, or deletion. Depending on where you live (for example the EU, the UK or California), you may have more rights, including to object to how we use your data and to complain to your local data protection authority. We do not sell or share your personal information for targeted advertising.</p>
      </section>
      <section>
        <h2>Children</h2>
        <p>aitokenmaxxing is not for children under 13. If we learn that a child under 13 has an account, we will delete it.</p>
      </section>
      <section>
        <h2>Delete Your Data</h2>
        <p>Choose Delete account in your profile settings on the web or iPhone. This deletes your account, posts, and uploaded files. For privacy questions, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
      </section>
      <section>
        <h2>Changes</h2>
        <p>If we change this policy in a significant way, we will say so on the site before the change takes effect.</p>
        <p>Last updated December 7, 2026.</p>
      </section>
    </PolicyPage>
  );
}
