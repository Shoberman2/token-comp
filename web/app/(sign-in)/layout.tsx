import Link from "next/link";
import { Logo } from "@/components/Logo";

/** The door to the portal: the form and the way back, without the website's nav and footer. */
export default function SignInLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="flex h-16 items-center px-5 md:h-[72px] md:px-8 xl:px-10">
        <Link href="/" aria-label="aitokenmaxxing home">
          <Logo size={22} />
        </Link>
      </header>
      <main className="page flex-1 pb-16 pt-5 md:pt-10">{children}</main>
    </>
  );
}
