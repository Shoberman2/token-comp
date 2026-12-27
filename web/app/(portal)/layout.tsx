import { PortalShell } from "@/components/portal/PortalShell";
import { SiteShell } from "@/components/SiteShell";
import { account } from "@/lib/account";

// Signed in, every page here is in the portal. Visitors can open some of them too (a shared post, a
// public profile), and see those inside the website. Decided on the server, so neither flashes first.
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const me = await account();
  return me ? <PortalShell me={me}>{children}</PortalShell> : <SiteShell>{children}</SiteShell>;
}
