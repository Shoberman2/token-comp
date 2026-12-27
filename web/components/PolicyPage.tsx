import { PageHeader } from "./PageHeader";

export function PolicyPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="reading flex flex-col gap-8 in-data-portal:mx-0">
      <PageHeader title={title} />
      <div className="space-y-6 leading-relaxed text-fog [&_a]:text-bone [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mb-2 [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-bone">
        {children}
      </div>
    </article>
  );
}
