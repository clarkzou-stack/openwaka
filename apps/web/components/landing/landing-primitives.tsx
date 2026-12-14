import Image from "next/image";
import { Plus } from "lucide-react";
import { LandingFooter } from "@/components/landing/channel-links";
import { EntryLink } from "@/components/landing/entry-link";
import { LandingNav } from "@/components/landing/landing-nav";
import { getLandingMessages } from "@/components/landing/messages";
import { INK, MUTED, SUBTLE } from "@/components/landing/palette";
import { navMenus } from "@/components/landing/product-nav";
import { WakaMark } from "@/components/waka-mark";
import type { PublicPath } from "@/i18n/metadata";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/lib/locale";
import { skillSolutionHref, type SkillSolution } from "@/lib/skill-solutions";

export const LANDING_FRAME = "mx-auto max-w-[1200px] px-5 sm:px-12";
export const LANDING_H1 = "text-[40px] leading-[1.05] font-bold tracking-[-0.045em] sm:text-[60px] lg:text-[64px]";
export const LANDING_H2 = "text-[30px] leading-[1.15] font-bold tracking-[-0.03em] sm:text-[44px]";
export const LANDING_SECTION = "py-16 sm:py-28";
export const LANDING_BODY = `text-pretty text-[15.5px] leading-[1.75] ${MUTED}`;
const LANDING_SAMPLE_TAG = `shrink-0 rounded-full border border-[#E5E5E5] bg-white px-2 py-0.5 text-xs ${SUBTLE}`;

/** Shared light public page wrapper: sticky header, main landmark, and localized footer (language links for `locales`). */
export async function LandingPageShell({
  locale,
  path,
  locales,
  children,
}: {
  locale: Locale;
  path: PublicPath;
  locales?: readonly Locale[];
  children: React.ReactNode;
}) {
  const { landing, product } = await getLandingMessages();
  return (
    <div className="min-h-svh overflow-x-clip bg-white [color-scheme:light] selection:bg-[#1029D6]/15" style={{ color: INK }}>
      <LandingNav copy={landing} locale={locale} menus={navMenus(product, locale, landing.nav)} locales={locales} />
      <main>{children}</main>
      <LandingFooter locale={locale} path={path} locales={locales} />
    </div>
  );
}

/** Render inline backtick spans (e.g., filenames) inside short landing paragraphs without adding a Markdown runtime. */
export function InlineCodeText({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`)/g);
  return (
    <>
      {parts.map((part, index) =>
        part.startsWith("`") && part.endsWith("`") && part.length > 2 ? (
          <code key={index} className="font-mono text-[0.92em] text-[#111111]">
            {part.slice(1, -1)}
          </code>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

/**
 * Deliverable/report table section: title, lead copy, optional tag, and a 1px-bordered white table that scrolls horizontally on phones.
 * Shared between `/product/<page>` and `/solutions/<skill>`.
 */
export function SampleResultTable({
  id = "result",
  headingId = "page-result",
  title,
  body,
  sampleLabel,
  columns,
  rows,
  surface = "muted",
  after,
}: {
  id?: string;
  headingId?: string;
  title: string;
  body: string | readonly string[];
  sampleLabel?: string;
  columns: readonly string[];
  rows: readonly (readonly string[])[];
  surface?: "white" | "muted";
  after?: React.ReactNode;
}) {
  const paragraphs = typeof body === "string" ? [body] : body;
  return (
    <section id={id} aria-labelledby={headingId} className={`scroll-mt-16 ${surface === "muted" ? "bg-[#F7F7F7]" : "bg-white"}`}>
      <div className={`${LANDING_FRAME} flex flex-col gap-8 ${LANDING_SECTION}`}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex max-w-[680px] flex-col gap-3.5">
            <h2 id={headingId} className={LANDING_H2}>{title}</h2>
            {paragraphs.map((paragraph, index) => (
              <p key={index} className={`text-pretty text-[17px] leading-[1.65] ${MUTED}`}>
                <InlineCodeText text={paragraph} />
              </p>
            ))}
          </div>
          {sampleLabel ? <span className={LANDING_SAMPLE_TAG}>{sampleLabel}</span> : null}
        </div>
        <div className="overflow-x-auto rounded-xl border border-[#E5E5E5] bg-white">
          <table className="w-full min-w-[620px] border-collapse text-left text-[14.5px] tabular-nums">
            <thead>
              <tr className="bg-[#FBFBFB]">
                {columns.map((column) => (
                  <th key={column} scope="col" className="border-b border-[#E5E5E5] px-4 py-3 font-semibold whitespace-nowrap">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={`${row[0] ?? rowIndex}-${rowIndex}`} className="border-b border-[#EDEDED] last:border-b-0">
                  {row.map((cell, index) => (
                    <td
                      key={index}
                      className={`px-4 py-3.5 ${index === 0 ? "font-medium whitespace-nowrap text-[#111111]" : MUTED} ${/\.(md|csv|xlsx)$/i.test(cell) ? "font-mono text-[13.5px] whitespace-nowrap" : ""}`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {after}
      </div>
    </section>
  );
}

/** FAQ as native `<details>`/`<summary>`: every answer is in the HTML and paired with `FAQPage` JSON-LD. */
export function LandingFaq({
  title,
  items,
  surface = "white",
}: {
  title: string;
  items: readonly { q: string; a: string }[];
  surface?: "white" | "muted";
}) {
  return (
    <section id="faq" aria-labelledby="page-faq" className={`scroll-mt-16 ${surface === "muted" ? "bg-[#F7F7F7]" : "bg-white"}`}>
      <div className={`${LANDING_FRAME} grid gap-x-16 gap-y-8 ${LANDING_SECTION} lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]`}>
        <h2 id="page-faq" className={LANDING_H2}>{title}</h2>
        <div className="border-t-2 border-[#111111]">
          {items.map((item) => (
            <details key={item.q} className="group border-b border-[#E5E5E5]">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-5 text-[16px] font-semibold [&::-webkit-details-marker]:hidden">
                {item.q}
                <Plus aria-hidden className="mt-0.5 size-5 shrink-0 text-[#5E5E5E] transition-transform group-open:rotate-45" strokeWidth={1.6} />
              </summary>
              <p className={`-mt-1 max-w-[680px] pb-6 text-pretty text-[15.5px] leading-[1.75] ${MUTED}`}>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Grid of flat, rounded 1px-bordered skill solution article cards for audience pages and related sections. */
export function PlaybookCardList({
  solutions,
  locale,
  readLabel,
}: {
  solutions: readonly SkillSolution[];
  locale: Locale;
  readLabel: string;
}) {
  if (solutions.length === 0) return null;
  const cols = solutions.length === 1 ? "max-w-[640px]" : solutions.length === 2 ? "md:grid-cols-2" : "md:grid-cols-3";
  return (
    <ul className={`grid gap-4 ${cols}`}>
      {solutions.map((solution) => {
        const loc = solution.locales[locale];
        return (
          <li key={solution.slug} className="flex">
            <Link href={skillSolutionHref(solution.slug)} className="group flex w-full flex-col gap-3 rounded-xl border border-[#E5E5E5] bg-white p-6 transition-colors hover:border-[#BDBDBD] hover:bg-[#FBFBFB] sm:p-8">
              <span className="text-[20px] font-bold">{loc.title}</span>
              <span className={LANDING_BODY}>{loc.tagline}</span>
              <span className={`text-[13.5px] ${SUBTLE}`}>{loc.deliverable}</span>
              <span className="mt-auto pt-2 text-[15px] underline underline-offset-4 group-hover:text-[#1029D6]">{readLabel} →</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * A playbook as a picture card: its cover in a flat 1px frame, then a small grey line (its category), the title and one
 * line on what it does. The whole card links to the playbook; the cover is decoration, so it has no alt text.
 */
export function PlaybookCoverCard({ href, cover, eyebrow, title, blurb }: { href: `/solutions/${string}`; cover?: string; eyebrow: string; title: string; blurb: string }) {
  return (
    <Link href={href} className="group flex flex-col items-start">
      <span className="mb-5 block w-full overflow-hidden rounded-xl border border-[#E5E5E5] bg-white transition-colors group-hover:border-[#BDBDBD]">
        {cover ? (
          <Image src={cover} alt="" width={1536} height={1024} sizes="(min-width: 1024px) 352px, (min-width: 640px) 50vw, 100vw" className="block h-auto w-full" />
        ) : (
          <span className="block aspect-[3/2] bg-[#F7F7F7]" />
        )}
      </span>
      <span className={`mb-1.5 text-[13px] ${SUBTLE}`}>{eyebrow}</span>
      <h2 className="text-[20px] leading-[1.3] font-bold tracking-[-0.01em] transition-colors group-hover:text-[#1029D6]">{title}</h2>
      <span className={`mt-1.5 text-pretty text-[15px] leading-[1.7] ${MUTED}`}>{blurb}</span>
    </Link>
  );
}

/** The black closing call to action, shared across Product, Solutions, and Skill Solution pages. */
export function LandingClosingCta({
  title,
  body,
  start,
  openConsole,
  target,
}: {
  title: string;
  body: string;
  start: string;
  openConsole: string;
  target?: string;
}) {
  return (
    <section aria-labelledby="page-cta" className="bg-white">
      <div className={`${LANDING_FRAME} pb-12 sm:pb-16`}>
      <div className="flex flex-col items-center gap-7 rounded-3xl bg-[#111111] px-6 py-20 text-center text-white sm:py-28">
        <WakaMark blink aria-hidden className="size-16 sm:size-20" />
        <h2 id="page-cta" className="text-[34px] leading-[1.1] font-bold tracking-[-0.04em] sm:text-[56px]">{title}</h2>
        <p className="max-w-[640px] text-pretty text-base leading-[1.7] text-[#BDBDBD] sm:text-[18px]">{body}</p>
        <EntryLink
          placement="bottom"
          target={target}
          className="inline-flex h-[52px] items-center justify-center rounded-md bg-white px-7 text-base font-semibold text-[#111111] transition-colors hover:bg-[#E5E5E5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          start={start}
          openConsole={openConsole}
          arrow={false}
        />
      </div>
      </div>
    </section>
  );
}
