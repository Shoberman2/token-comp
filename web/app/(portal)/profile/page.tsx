import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { UsagePage } from "@/components/portal/UsagePage";
import { account, viewer } from "@/lib/account";
import { todayKey, usageDays } from "@/lib/insights";

export const metadata = {
  title: "Your usage",
  robots: { index: false },
};

// The portal's first screen. It keeps the address /profile, which the command, the iPhone app and
// old links open. Who you are is under your picture; what others see is /u/<handle>.
export default async function YourUsagePage() {
  const user = await viewer();
  if (!user) redirect("/login?mode=sign-in&next=/profile");
  const [me, days] = await Promise.all([account(), usageDays(user.id)]);
  if (!me) redirect("/login?mode=sign-in&next=/profile");

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Your Usage" />
      {days.length ? (
        <UsagePage days={days} todayKey={todayKey()} handle={me.handle} />
      ) : (
        <section className="flex flex-col items-center gap-3 rounded-[28px] bg-panel-2 px-6 py-16 text-center">
          <h2 className="text-balance font-display text-[36px] font-semibold leading-none tracking-[-0.045em] sm:text-5xl">
            See Your Token Stats
          </h2>
          <p className="max-w-md text-balance text-[17px] leading-relaxed text-fog">
            Run one command to see your last 7 days of usage, your streak and your most-used models.
          </p>
          <div className="mt-3 flex flex-col items-center gap-1">
            <Link href="/connect" className="btn btn-primary btn-lg">
              Connect your computer
            </Link>
            <Link href="/start" className="btn btn-quiet btn-lg">
              How syncing works
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
