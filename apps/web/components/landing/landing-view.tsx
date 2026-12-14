import "./landing-hero.css";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { ArrowRight, Check, Plus } from "lucide-react";
import { ChannelLogo } from "@/components/brand-icons";
import { SampleAvatar } from "@/components/landing/sample-avatar";
import { WakaMark } from "@/components/waka-mark";
import { SURFACES, type LandingCopy, type Surface } from "@/components/landing/copy";
import { getLandingMessages } from "@/components/landing/messages";
import { EntryLink } from "@/components/landing/entry-link";
import { LandingNav } from "@/components/landing/landing-nav";
import { navMenus } from "@/components/landing/product-nav";
import { HomeDemo } from "@/components/landing/home-demo";
import { RotatingWords } from "@/components/landing/rotating-words";
import { CompareTabs } from "@/components/landing/compare-tabs";
import { StillCard, TeamMemoryCard } from "@/components/landing/sample-cards";
import { CONNECTOR_CATALOG_URL, INTEGRATIONS, INTEGRATION_ROWS, LandingFooter } from "@/components/landing/channel-links";
import { INK, LANDING_FRAME as FRAME, MUTED, PRIMARY_BUTTON, SUBTLE } from "@/components/landing/palette";
import { OPENWAKA_REPOSITORY_URL } from "@/lib/landing-path";
import type { Locale } from "@/lib/locale";

/** Section heading. */
const H2 = "text-[30px] leading-[1.15] font-bold tracking-[-0.03em] sm:text-[44px]";
/** Large section heading. */
const H2_BIG = "text-[34px] leading-[1.1] font-bold tracking-[-0.035em] sm:text-[56px]";
const KICKER = "text-sm font-semibold text-[#1029D6]";
/** A rotating headline's ending that is only punctuation. */
const PUNCTUATION = /^\p{P}+$/u;
const BODY = `text-pretty text-[15px] leading-[1.75] ${MUTED}`;
const HERO_CHANNELS = [
  ["slack", "bg-[#f7f0f8] text-[#55305c]"],
  ["whatsapp", "bg-[#e9f9ef] text-[#195c35]"],
  ["telegram", "bg-[#eaf6fe] text-[#195579]"],
] as const;

/**
 * The public homepage, following the Waka homepage redesign: a centered hero, an animated workspace demo, integrations,
 * a rotating headline, collaboration in a group chat, why Waka is a coworker, a comparison with personal AI tools, setup,
 * safety, chat apps, FAQ and the closing call to action. Rendered per locale on the server; only the header, entry
 * buttons, the demo, the rotating word and the comparison buttons run in the browser. No organization API calls.
 */
export async function LandingView({ locale }: { locale: Locale }) {
  const [{ landing: copy, product }, hero] = await Promise.all([getLandingMessages(), getTranslations("Landing.hero")]);

  return (
    <div className="min-h-svh overflow-x-hidden bg-white [color-scheme:light] selection:bg-[#1029D6]/15" style={{ color: INK }}>
      <LandingNav copy={copy} locale={locale} menus={navMenus(product, locale, copy.nav)} />

      <main>
        {/* Text on the left, the large blinking Waka mark on the right; on narrower screens the mark sits above the text, smaller. */}
        <section aria-labelledby="landing-hero" className={`${FRAME} grid items-center gap-8 pt-10 pb-12 sm:pt-20 sm:pb-16 ${locale === "en" ? "lg:grid-cols-[minmax(0,1.28fr)_minmax(0,0.72fr)]" : "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]"} lg:gap-12 lg:pt-24`}>
          <div className="landing-hero-copy flex min-w-0 flex-col items-start gap-7">
            <h1
              id="landing-hero"
              className={`leading-[1.02] font-bold tracking-[-0.05em] ${locale === "en" ? "landing-hero-slogan" : "text-[48px] sm:text-[76px] lg:text-[80px] xl:text-[96px]"}`}
            >
              {copy.hero.title.map((line) => <span key={line} className="block">{line}</span>)}
            </h1>
            <a
              href={OPENWAKA_REPOSITORY_URL}
              className="group -order-1 inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-[#1029D6] bg-[#f5f6ff] py-1 pr-1 pl-3 text-[#10163f] transition-colors hover:bg-[#e9edff] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1029D6] sm:gap-3 sm:pl-4"
            >
              <Image src="/brands/integrations/github.svg" alt="" width={22} height={22} className="shrink-0" />
              <h2 className="min-w-0 text-balance text-[13px] leading-tight font-semibold sm:text-[15px]">{copy.hero.repository}</h2>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#1029D6] px-3 py-2 text-xs leading-none font-semibold text-white sm:px-4 sm:text-sm">
                GitHub
                <ArrowRight aria-hidden="true" className="size-3.5 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
              </span>
            </a>
            <p className={`max-w-[560px] text-pretty text-[17px] leading-[1.7] sm:text-[20px] ${MUTED}`}>
              {hero.rich("body", {
                channels: (names) => (
                  <span>
                    <span className="sr-only">{names}</span>
                    <span aria-hidden="true" className="hero-channel-list">
                      {HERO_CHANNELS.map(([id, colors]) => (
                        <span
                          key={id}
                          data-hero-channel={id}
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.9em] leading-tight font-semibold whitespace-nowrap ${colors}`}
                        >
                          <ChannelLogo id={id} className="size-5 sm:size-6" />
                          {copy.channels.cards[id].name}
                        </span>
                      ))}
                    </span>
                  </span>
                ),
              })}
            </p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <EntryLink placement="hero" className={`h-[52px] px-7 text-base ${PRIMARY_BUTTON}`} start={copy.start} openConsole={copy.openConsole} arrow={false} />
              <a href="#what" className="text-base underline underline-offset-4 transition-colors hover:text-[#1029D6]">
                {copy.seeMore} →
              </a>
            </div>
            <p className={`text-sm ${SUBTLE}`}>{copy.hero.note}</p>
          </div>
          <div className="-order-1 flex lg:order-none lg:justify-center">
            <WakaMark blink aria-hidden className="size-[96px] sm:size-[140px] lg:size-[300px] xl:size-[340px]" />
          </div>
        </section>

        <section id="what" aria-label={copy.nav.what} className={`${FRAME} scroll-mt-20 pb-16 sm:pb-24`}>
          <HomeDemo copy={copy.demo} names={Object.fromEntries(SURFACES.map((id) => [id, copy.channels.cards[id].name])) as Record<Surface, string>} />
        </section>

        <section id="integrations" aria-labelledby="landing-integrations" className="scroll-mt-16 border-y border-[#EFEFEF] bg-[#FBFBFB] py-14 sm:py-20">
          <div className={`${FRAME} flex flex-wrap items-end justify-between gap-x-10 gap-y-5`}>
            <div className="flex max-w-[640px] flex-col gap-2.5">
              <h2 id="landing-integrations" className="text-[26px] leading-[1.18] font-bold tracking-[-0.03em] sm:text-[34px]">
                {copy.integrations.title}
              </h2>
              <p className={`text-pretty text-[15px] leading-[1.7] sm:text-base ${MUTED}`}>{copy.integrations.body}</p>
            </div>
            <a
              href={CONNECTOR_CATALOG_URL}
              className="inline-flex h-11 shrink-0 items-center rounded-md border border-[#111111] bg-white px-5 text-[15px] font-medium transition-colors hover:bg-[#111111] hover:text-white"
            >
              {copy.integrations.all} →
            </a>
          </div>

          <div className="landing-marquee-fade mx-auto mt-9 flex max-w-[1440px] flex-col gap-3 overflow-hidden sm:mt-11">
            {INTEGRATION_ROWS.map((row, rowIndex) => (
              <div key={rowIndex} className="landing-marquee-row overflow-hidden">
                <div className={`flex w-max motion-reduce:w-auto ${rowIndex % 2 === 1 ? "landing-marquee-track-reverse" : "landing-marquee-track"}`}>
                  {[false, true].map((duplicate) => (
                    <ul
                      key={duplicate ? "dup" : "main"}
                      aria-hidden={duplicate ? true : undefined}
                      className={`flex shrink-0 gap-3 pr-3 ${duplicate ? "motion-reduce:hidden" : "motion-reduce:flex-wrap motion-reduce:px-5 motion-reduce:pr-5 sm:motion-reduce:px-12"}`}
                    >
                      {row.map(([name, file]) => (
                        <li
                          key={name}
                          className="flex shrink-0 items-center gap-2.5 rounded-xl border border-[#E5E5E5] bg-white px-4 py-3 text-[14px] font-medium whitespace-nowrap text-[#111111] transition-colors hover:border-[#111111]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- tiny static icons from the OOMOL catalog */}
                          <img src={`/brands/integrations/${file}`} alt="" width={24} height={24} className="size-6 shrink-0 object-contain" />
                          <span>{name}</span>
                        </li>
                      ))}
                    </ul>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className={`${FRAME} mt-8 flex flex-wrap items-center gap-2 text-[13px]`}>
            {copy.integrations.categories.map((category) => (
              <span key={category} className="rounded-full border border-[#E5E5E5] bg-white px-3 py-1 text-[#5E5E5E]">
                {category}
              </span>
            ))}
            <span className="rounded-full border border-[#1029D6]/25 bg-[#EEF1FD] px-3 py-1 font-medium text-[#1029D6]">
              {copy.integrations.mcp}
            </span>
            <span className="rounded-full border border-[#1029D6]/25 bg-[#EEF1FD] px-3 py-1 font-medium text-[#1029D6]">
              {copy.integrations.builtin}
            </span>
          </div>
        </section>

        <section aria-labelledby="landing-rotate" className={`${FRAME} flex flex-col items-center gap-9 py-20 text-center sm:py-32`}>
          <h2 id="landing-rotate" className="text-[32px] leading-[1.2] font-bold tracking-[-0.035em] sm:text-[56px]">
            <span className="sr-only">{copy.rotate.sentence}</span>
            <span aria-hidden>
              {copy.rotate.before}
              <br />
            </span>
            {/* A closing mark (English, Portuguese) stays on the word's line; Chinese closes with words on a line of its own. */}
            {PUNCTUATION.test(copy.rotate.after) ? (
              <RotatingWords words={copy.rotate.words} suffix={copy.rotate.after} className="text-[#1029D6]" />
            ) : (
              <>
                <RotatingWords words={copy.rotate.words} className="text-[#1029D6]" />
                <span aria-hidden>
                  <br />
                  {copy.rotate.after}
                </span>
              </>
            )}
          </h2>
          <EntryLink
            placement="use_cases"
            className="inline-flex h-[52px] items-center justify-center rounded-md bg-[#111111] px-7 text-base font-medium text-white transition-colors hover:bg-[#333333] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
            start={copy.start}
            openConsole={copy.openConsole}
            arrow={false}
          />
        </section>

        <Collab copy={copy} />
        <Why copy={copy} />

        <section aria-labelledby="landing-compare" className="border-t border-[#EFEFEF]">
          <div className={`${FRAME} flex flex-col gap-9 py-16 sm:py-28`}>
            <div className="flex flex-col gap-3.5">
              <p className={KICKER}>{copy.compare.kicker}</p>
              <h2 id="landing-compare" className={H2}>{copy.compare.title}</h2>
              <p className={`max-w-[640px] text-pretty text-[17px] leading-[1.65] sm:text-[18px] ${MUTED}`}>{copy.compare.body}</p>
            </div>
            <CompareTabs copy={copy.compare} />
            <p className={`text-[13px] ${SUBTLE}`}>{copy.compare.note}</p>
          </div>
        </section>

        <Steps copy={copy} />
        <Trust copy={copy} />

        <section id="channels" aria-labelledby="landing-channels" className="scroll-mt-16 border-t border-[#EFEFEF]">
          <div className={`${FRAME} flex flex-col gap-10 py-16 sm:py-28`}>
            <h2 id="landing-channels" className={H2}>{copy.channels.title}</h2>
            <ul className="grid gap-4 md:grid-cols-3">
              {SURFACES.map((id) => {
                const card = copy.channels.cards[id];
                const link = "flex-none text-[15px] underline underline-offset-4 transition-colors hover:text-[#1029D6]";
                return (
                  <li key={id} className="flex flex-col gap-3.5 rounded-xl border border-[#E5E5E5] bg-white p-7">
                    <ChannelLogo id={id} className="size-10" />
                    <h3 className="text-[22px] font-bold">{card.name}</h3>
                    <p className={`text-pretty text-[15.5px] leading-[1.75] ${MUTED}`}>{card.body}</p>
                    {/* Each card opens the demo above on its app's tab (home-demo.tsx reads the hash). */}
                    <a href={`#demo-${id}`} className={`mt-auto self-start ${link}`}>{card.demo} →</a>
                  </li>
                );
              })}
            </ul>
            <p className={`-mt-4 text-sm ${SUBTLE}`}>{copy.channels.note}</p>
          </div>
        </section>

        <FaqSection faq={copy.faq} />

        <section id="start" aria-labelledby="landing-cta" className="scroll-mt-16 bg-white">
          <div className={`${FRAME} pb-12 sm:pb-16`}>
          <div className="flex flex-col items-center gap-7 rounded-3xl bg-[#111111] px-6 py-20 text-center text-white sm:py-28">
            <WakaMark blink aria-hidden className="size-16 sm:size-20" />
            <h2 id="landing-cta" className="text-[36px] leading-[1.08] font-bold tracking-[-0.04em] sm:text-[64px]">{copy.cta.title}</h2>
            <p className="text-pretty text-base leading-[1.7] text-[#BDBDBD] sm:text-[18px]">{copy.cta.body}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <EntryLink
                placement="bottom"
                className="inline-flex h-[52px] items-center justify-center rounded-md bg-white px-7 text-base font-semibold text-[#111111] transition-colors hover:bg-[#E5E5E5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                start={copy.start}
                openConsole={copy.openConsole}
                arrow={false}
              />
              <a href="#channels" className="inline-flex h-[52px] items-center justify-center rounded-md border border-[#5E5E5E] px-7 text-base text-white transition-colors hover:border-white">
                {copy.cta.other}
              </a>
            </div>
          </div>
          </div>
        </section>
      </main>

      <LandingFooter locale={locale} path="/" />
    </div>
  );
}


const BUBBLE = "rounded-[16px] rounded-tl-[6px] px-[13px] py-[9px]";

/** A message with "@Waka" in it, the mention in the brand blue as chat apps show it. */
function WithMention({ text }: { text: string }) {
  return text.split(/(@Waka)/).map((part, index) => (part === "@Waka" ? <span key={index} className="text-[#1029D6]">@Waka</span> : part));
}

/** People and Waka in one group chat: a still sample where Waka finds the cause and asks the right person on a card. */
function Collab({ copy }: { copy: LandingCopy }) {
  const c = copy.collab;
  return (
    <section aria-labelledby="landing-collab" className="bg-[#F7F7F7]">
      <div className={`${FRAME} flex flex-wrap items-center gap-x-[72px] gap-y-12 py-16 sm:py-28`}>
        <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-5">
          <h2 id="landing-collab" className={H2}>{c.title}</h2>
          <p className={`text-pretty text-[17px] leading-[1.75] ${MUTED}`}>{c.body}</p>
        </div>
        <figure aria-label={c.label} className="m-0 flex min-w-0 flex-[1.3_1_480px] flex-col gap-[18px] overflow-hidden rounded-[16px] border border-[#E5E5E5] bg-white p-5 text-sm sm:p-6">
          <span className={`self-end rounded-full border border-[#E5E5E5] px-2 py-0.5 text-xs ${SUBTLE}`}>{copy.demo.sample}</span>
          <div className="flex items-start gap-3">
            <SampleAvatar name={c.who} className="size-[34px] text-xs" />
            <span className="flex min-w-0 flex-col gap-[5px]">
              <span className={`text-xs ${SUBTLE}`}>{c.who} · {c.where}</span>
              <span className={`${BUBBLE} bg-[#F2F2F2] leading-[1.55]`}><WithMention text={c.ask} /></span>
            </span>
          </div>
          <div className="flex items-start gap-3">
            <WakaMark aria-hidden className="size-[34px] shrink-0" />
            <span className="flex min-w-0 flex-col gap-1.5">
              <span className={`text-xs ${SUBTLE}`}>Waka</span>
              <span className={`${BUBBLE} bg-[#EEF1FD] leading-[1.6]`}>{c.answer}</span>
              <StillCard card={c.card} ask={copy.demo.ask} />
            </span>
          </div>
        </figure>
      </div>
    </section>
  );
}

/** Why Waka is a coworker: three cards, each over a small picture of the point. */
function Why({ copy }: { copy: LandingCopy }) {
  const w = copy.why;
  const tile = "flex h-[52px] items-center justify-center rounded-md border border-[#E5E5E5] bg-white";
  const pictures = [
    <div key="report" className="flex flex-col justify-center gap-2.5 text-[13px]">
      <span className="flex items-start gap-2.5">
        <WakaMark aria-hidden className="size-7 shrink-0" />
        <span className="rounded-xl border border-[#E5E5E5] bg-white px-[11px] py-2 leading-[1.5]">{w.report.line}</span>
      </span>
      <span className="ml-[38px] flex flex-col gap-[3px] rounded-xl border border-[#E5E5E5] bg-white px-3 py-2.5">
        <span className="font-semibold">{w.report.title}</span>
        <span className={`text-xs ${SUBTLE}`}>{w.report.meta}</span>
      </span>
    </div>,
    <div key="tools" className="grid grid-cols-3 content-center gap-2.5">
      {INTEGRATIONS.filter(([name]) => ["Gmail", "BigCommerce", "AfterShip", "Attio", "Google Search Console"].includes(name)).map(([name, file]) => (
        <span key={name} className={tile}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static SVG */}
          <img src={`/brands/integrations/${file}`} alt={name} width={26} height={26} className="size-[26px]" />
        </span>
      ))}
      <span className="flex h-[52px] items-center justify-center rounded-md bg-[#111111] text-[13px] font-semibold text-white">+ {w.more}</span>
    </div>,
    <div key="memory" className="flex items-center">
      <TeamMemoryCard memory={w.memory} />
    </div>,
  ];
  return (
    <section aria-labelledby="landing-why">
      <div className={`${FRAME} flex flex-col gap-12 py-20 sm:py-32`}>
        <div className="flex max-w-[760px] flex-col gap-3.5">
          <p className={KICKER}>{w.kicker}</p>
          <h2 id="landing-why" className={H2_BIG}>{w.title}</h2>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {w.items.map((item, index) => (
            <div key={item.title} className="flex flex-col overflow-hidden rounded-xl border border-[#E5E5E5]">
              <div aria-hidden className="flex h-[220px] flex-col justify-center border-b border-[#E5E5E5] bg-[#F7F7F7] p-6">{pictures[index]}</div>
              <div className="flex flex-col gap-2.5 p-6">
                <h3 className="text-[21px] font-bold">{item.title}</h3>
                <p className={BODY}>{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Getting started: three steps, each over a small picture. */
function Steps({ copy }: { copy: LandingCopy }) {
  const s = copy.steps;
  const pictures = [
    <span key="apps" className="flex items-center justify-center gap-[18px]">
      {SURFACES.map((id) => (
        <ChannelLogo key={id} id={id} className="size-11" />
      ))}
    </span>,
    <span key="tools" className="flex items-center justify-center gap-3">
      {INTEGRATIONS.filter(([name]) => ["Gmail", "BaseLinker", "PostHog"].includes(name)).map(([name, file]) => (
        // eslint-disable-next-line @next/next/no-img-element -- a small static SVG
        <img key={name} src={`/brands/integrations/${file}`} alt="" width={34} height={34} className="size-[34px]" />
      ))}
      <span className="inline-flex h-10 items-center rounded-md border border-[#D6D6D6] bg-white px-3.5 text-[13px]">{s.connect}</span>
    </span>,
    <span key="ask" className="flex items-center justify-center px-6">
      <span className="rounded-[16px] rounded-tl-[6px] bg-[#F2F2F2] px-3.5 py-2.5 text-sm">
        <span className="text-[#1029D6]">@Waka</span> {s.ask}
      </span>
    </span>,
  ];
  return (
    <section aria-labelledby="landing-steps" className="bg-[#F7F7F7]">
      <div className={`${FRAME} flex flex-col gap-12 py-16 sm:py-28`}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="landing-steps" className={H2}>{s.title}</h2>
          <EntryLink placement="getting_started" className={`h-12 px-6 text-base ${PRIMARY_BUTTON}`} start={copy.start} openConsole={copy.openConsole} arrow={false} />
        </div>
        <ol className="grid gap-6 md:grid-cols-3">
          {s.items.map((item, index) => (
            <li key={item.title} className="flex flex-col overflow-hidden rounded-xl border border-[#E5E5E5] bg-white">
              <span aria-hidden className="flex h-[150px] items-center justify-center border-b border-[#E5E5E5]">{pictures[index]}</span>
              <span className="flex flex-col gap-2 p-6">
                <span className="text-[13px] font-semibold tabular-nums text-[#1029D6]">{String(index + 1).padStart(2, "0")}</span>
                <h3 className="text-[20px] font-bold">{item.title}</h3>
                <p className={BODY}>{item.body}</p>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Works on its own but asks first: what it does alone and what waits for a person, beside a deletion that asks on a card. */
function Trust({ copy }: { copy: LandingCopy }) {
  const t = copy.trust;
  return (
    <section id="trust" aria-labelledby="landing-trust" className="scroll-mt-16">
      <div className={`${FRAME} flex flex-wrap items-center gap-x-[72px] gap-y-12 py-16 sm:py-28`}>
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-6">
          <h2 id="landing-trust" className={H2}>{t.title}</h2>
          <ul className="flex flex-col gap-4">
            {t.points.map((point) => (
              <li key={point} className="flex gap-3 text-base leading-[1.65]">
                <Check aria-hidden className="mt-[3px] size-5 shrink-0 text-[#1029D6]" strokeWidth={2.2} />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <figure aria-label={t.label} className="m-0 flex min-w-0 flex-[1.2_1_460px] flex-col gap-[18px] overflow-hidden rounded-[16px] border border-[#E5E5E5] bg-[#FBFBFB] p-5 text-sm sm:p-6">
          <span className={`self-end rounded-full border border-[#E5E5E5] bg-white px-2 py-0.5 text-xs ${SUBTLE}`}>{copy.demo.sample}</span>
          <div className="flex items-start gap-3">
            <SampleAvatar name={t.card.approver} className="size-[34px] text-xs" />
            <span className={`${BUBBLE} bg-[#F2F2F2] leading-[1.55]`}>
              <span className="text-[#1029D6]">@Waka</span> {t.ask}
            </span>
          </div>
          <div className="flex items-start gap-3">
            <WakaMark aria-hidden className="size-[34px] shrink-0" />
            <span className="flex min-w-0 flex-col gap-1.5">
              <span className={`${BUBBLE} bg-[#EEF1FD] leading-[1.6]`}>{t.answer}</span>
              <StillCard card={t.card} ask={copy.demo.ask} />
            </span>
          </div>
        </figure>
      </div>
    </section>
  );
}

/**
 * FAQ: native <details>, so collapsed answers are still in the HTML for search engines and AI. The first four show;
 * the rest sit behind a native "show all" toggle. The same Q&A is also written as FAQPage data (page.tsx).
 */
function FaqSection({ faq }: { faq: LandingCopy["faq"] }) {
  const item = (entry: { q: string; a: string }) => (
    <details key={entry.q} className="group border-b border-[#E5E5E5]">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-5 text-[16px] font-semibold [&::-webkit-details-marker]:hidden">
        {entry.q}
        <Plus aria-hidden className="mt-0.5 size-5 shrink-0 text-[#5E5E5E] transition-transform group-open:rotate-45" strokeWidth={1.6} />
      </summary>
      <p className={`-mt-1 max-w-[680px] pb-6 text-pretty text-[15px] leading-[1.75] ${MUTED}`}>{entry.a}</p>
    </details>
  );
  return (
    <section id="faq" aria-labelledby="landing-faq" className="scroll-mt-16 border-t border-[#EFEFEF]">
      <div className={`${FRAME} grid gap-x-16 gap-y-8 py-16 sm:py-28 lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)]`}>
        <h2 id="landing-faq" className={H2}>{faq.title}</h2>
        <div className="flex flex-col">
          <div className="border-t-2 border-[#111111]">{faq.items.slice(0, 4).map(item)}</div>
          <details className="group/more">
            {/* The summary stays in place when open (so keyboard focus is not lost) and reads "show fewer". */}
            <summary className="my-5 inline-flex h-11 cursor-pointer list-none items-center rounded-md border border-[#111111] bg-white px-[18px] text-[15px] transition-colors hover:bg-[#F4F4F4] [&::-webkit-details-marker]:hidden">
              <span className="group-open/more:hidden">{faq.more}</span>
              <span className="hidden group-open/more:inline">{faq.less}</span>
            </summary>
            {faq.items.slice(4).map(item)}
          </details>
        </div>
      </div>
    </section>
  );
}
