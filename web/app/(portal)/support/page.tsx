import { PolicyPage } from "@/components/PolicyPage";
import { SUPPORT_EMAIL } from "@/lib/site";

import { pageMeta } from "@/lib/seo";
export const metadata = pageMeta({
  title: "Support",
  description: "Get help with aitokenmaxxing: syncing your tokens, reporting abuse and deleting your account.",
  path: "/support",
});

const faq = [
  { question: "How do I post my AI usage?", answer: "Sign in and open aitokenmaxxing.co/connect. Paste the command it shows into the terminal on your computer and press Enter to post. Your daily totals go on your profile, one burn per day. To update them later, run npx aitokenmaxxing@latest sync." },
  { question: "How do I report abuse?", answer: "Open the more menu on a post or profile, choose Report, and tell us what happened. You can also block the account from the same menu." },
  { question: "How do I delete my account?", answer: "On the website, press your profile picture, open Settings and choose Delete account. In the iPhone app, it is on your profile. Confirm to permanently delete your account, posts, and uploads." },
];

export default function SupportPage() {
  return (
    <PolicyPage title="Support">
      <p>Contact us at <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
      <section className="space-y-3">
        <h2>Common Questions</h2>
        {faq.map(({ question, answer }) => (
          <details key={question}>
            <summary className="cursor-pointer py-2 font-semibold text-bone">{question}</summary>
            <p className="pb-2">{answer}</p>
          </details>
        ))}
      </section>
      <script type="application/ld+json">{JSON.stringify({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faq.map(({ question, answer }) => ({
          "@type": "Question",
          name: question,
          acceptedAnswer: { "@type": "Answer", text: answer },
        })),
      })}</script>
    </PolicyPage>
  );
}
