import Link from "next/link";
import { HomeWallet } from "./HomeWallet";

export function HomeHero() {
  return (
    <section className="rise flex w-full flex-col items-center pt-5 text-center md:pt-[clamp(8px,calc(16vh-114px),40px)]">
      <h1 className="text-balance font-display text-[clamp(3.25rem,13.5vw,4.75rem)] font-bold leading-[0.96] tracking-[-0.055em] sm:text-[8.9vw] xl:text-[112px]">
        Your Day In Tokens
      </h1>
      <p className="mt-5 max-w-[44rem] text-balance text-[18px] leading-snug text-fog md:mt-6 md:text-[21px]">
        Track your AI tokens by model and share your daily wallet with friends.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 md:mt-7 md:gap-3">
        <Link href="/login" className="btn btn-primary btn-lg max-sm:px-[4.5vw]">
          Start burning
        </Link>
        <Link href="/start" className="btn btn-soft btn-lg max-sm:px-[4.5vw]">
          How it works
        </Link>
      </div>
      <HomeWallet />
    </section>
  );
}
