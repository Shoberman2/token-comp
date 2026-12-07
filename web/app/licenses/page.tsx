import Link from "next/link";
import { PolicyPage } from "@/components/PolicyPage";
import { COMPANY_LEGAL, SUPPORT_EMAIL } from "@/lib/site";

export const metadata = {
  title: "Licenses",
  description: "Trademark notice and the open source software aitokenmaxxing uses.",
  alternates: { canonical: "/licenses" },
};

const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

export default function LicensesPage() {
  return (
    <PolicyPage title="Licenses">
      <section>
        <h2>Trademarks</h2>
        <p>aitokenmaxxing is made by {COMPANY_LEGAL} and is independent. It is not affiliated with, sponsored by or endorsed by Anthropic, OpenAI, Google, xAI, GitHub, or the maker of any other tool or model it names. Product and company names, and any logos shown, are trademarks of their owners and are used only to say which tools and models aitokenmaxxing works with. If you own a mark and want it shown differently or removed, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
      </section>
      <section>
        <h2>Fonts</h2>
        <p>Geist and Geist Mono, copyright 2023 Vercel, in collaboration with basement.studio, under the <a href="https://openfontlicense.org">SIL Open Font License 1.1</a>.</p>
      </section>
      <section>
        <h2>Logo Artwork</h2>
        <p>Tool and company logo artwork comes from <a href="https://github.com/lobehub/lobe-icons">LobeHub Icons</a>, copyright 2023 LobeHub, under the MIT License below. The license covers the artwork files only; each logo still belongs to its owner.</p>
      </section>
      <section>
        <h2>Usage Readers</h2>
        <p>The <code>aitokenmaxxing</code> command line tool reads several tools&apos; local logs using formats documented by <a href="https://github.com/junhoyeo/tokscale">tokscale</a>, copyright 2025 Junho Yeo, under the MIT License below.</p>
      </section>
      <section>
        <h2>Other Open Source</h2>
        <p>aitokenmaxxing is also built with Next.js, React, Supabase, Motion and Lucide icons, each under its own open source license (MIT or ISC).</p>
      </section>
      <section>
        <h2>MIT License</h2>
        <p className="whitespace-pre-line text-[15px]">{MIT}</p>
      </section>
      <p>
        See also the <Link href="/terms">Terms of Use</Link> and <Link href="/privacy">Privacy Policy</Link>.
      </p>
    </PolicyPage>
  );
}
