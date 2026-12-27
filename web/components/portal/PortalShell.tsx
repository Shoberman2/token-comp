import { WatchAccount } from "../AuthWatch";
import { PortalNav } from "./PortalNav";
import type { Account } from "@/lib/types";

/**
 * Everything signed in: a rail on the left of a computer, tabs at the bottom of a phone, and the
 * profile picture at the top right. No bar across the top and no footer; those are the website's.
 */
export function PortalShell({ me, children }: { me: Account; children: React.ReactNode }) {
  return (
    <div data-portal className="flex-1 lg:pl-60">
      <WatchAccount id={me.id} />
      <PortalNav me={me} />
      <main className="@container/page mx-auto w-full max-w-[1240px] px-5 pb-32 pt-4 sm:px-8 lg:pb-20 lg:pl-12 lg:pr-28 lg:pt-10">
        {children}
      </main>
    </div>
  );
}
