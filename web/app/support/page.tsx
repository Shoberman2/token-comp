import { PolicyPage } from "@/components/PolicyPage";
import { SUPPORT_EMAIL } from "@/lib/site";

import { pageMeta } from "@/lib/seo";
export const metadata = pageMeta({
  title: "Support",
  description: "Get help with aitokenmaxxing: syncing your tokens, reporting abuse and deleting your account.",
  path: "/support",
});

const faq = [
  { question: "How do I post my AI usage?", answer: "Run npx aitokenmaxxing@latest sync in a terminal. The first time, a browser page opens so you can approve your computer. Then your daily totals post to your profile, one burn per day, and update each time you sync." },
  { question: "How do I report abuse?", answer: "Open the more menu on a post or profile, choose Report, and tell us what happened. You can also block the account from the same menu." },
  { question: "How do I delete my account?", answer: "Open your profile and choose Delete account. Confirm to permanently delete your account, posts, and uploads." },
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
