import Link from "next/link";
import { TokenMark } from "./Logo";

export function HomeHero() {
  return (
    <section className="rise flex flex-col items-center gap-7 pb-2 pt-8 text-center md:gap-8 md:pt-20">
      <TokenMark size={60} />
      <h1 className="max-w-[14ch] font-display text-[46px] font-bold leading-[0.95] tracking-[-0.05em] sm:text-[64px] md:text-[92px] lg:text-[112px]">
        Who Burned The Most Tokens Today?
      </h1>
      <p className="max-w-[30rem] text-[18px] leading-relaxed text-fog md:text-[21px]">
        Track your AI coding tokens and see how you stack up against your friends.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link href="/login" className="btn btn-primary btn-lg">
          Start burning
        </Link>
        <Link href="/start" className="btn btn-soft btn-lg">
          How it works
        </Link>
      </div>
    </section>
  );
}
