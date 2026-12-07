import Link from "next/link";
import { TokenMark } from "./Logo";

export function HomeHero() {
  return (
    <section className="rise flex flex-col items-center gap-6 pb-2 pt-8 text-center md:pt-16">
      <TokenMark size={56} />
      <h1 className="max-w-[15ch] font-display text-[44px] font-bold leading-[1] tracking-[-0.04em] sm:text-[56px] md:text-[76px]">
        Compare Your AI Token Burn With Friends
      </h1>
      <p className="max-w-[34rem] text-[17px] leading-relaxed text-fog md:text-[19px]">
        See who burns the most, which models they run, and where your day ranks against everyone else.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/login"
          className="rounded-(--radius-control) bg-bone px-6 py-3 text-[15px] font-bold text-ink transition hover:-translate-y-px hover:opacity-90 active:scale-[0.98]"
        >
          Start burning
        </Link>
        <Link
          href="/leaderboard"
          className="rounded-(--radius-control) border border-line px-6 py-3 text-[15px] font-semibold text-fog transition hover:-translate-y-px hover:border-smoke hover:text-bone"
        >
          See the leaderboard
        </Link>
      </div>
    </section>
  );
}
