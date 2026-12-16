import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMessages } from "next-intl/server";
import { ArrowDown, ArrowUpRight, ChevronDown, Download, Mail } from "lucide-react";
import { ApplicationButton, ApplicationDraft, CommissionCalculator } from "@/components/landing/experts-controls";
import { Illustration } from "@/components/landing/illustration";
import { LANDING_FRAME, LandingFaq, LandingPageShell } from "@/components/landing/landing-primitives";
import { localePath, publicPageMetadata } from "@/i18n/metadata";
import { EXPERTS_PATH, PRICING_PATH } from "@/lib/landing-path";
import { htmlLanguage, type Locale } from "@/lib/locale";
import { applicationUrl, showPartnerProgram } from "@/lib/partner-program";
import { SITE_ORIGIN } from "@/lib/site";
import "./experts.css";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if (!showPartnerProgram) notFound();
  const locale = (await params).locale as Locale;
  const { Meta } = await getMessages();
  return {
    ...publicPageMetadata({ path: EXPERTS_PATH, locale, ...Meta.experts }),
    ...(!applicationUrl && { robots: { index: false } }),
  };
}

export default async function ExpertsPage({ params }: Props) {
  if (!showPartnerProgram) notFound();
  const locale = (await params).locale as Locale;
  const { Experts: copy, Product } = await getMessages();
  const { template } = copy;
  const email = [template.subject, template.body].join("\n\n");
  const application = { label: applicationUrl ? copy.apply : copy.prepare, url: applicationUrl };
  const faq = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    url: SITE_ORIGIN + localePath(EXPERTS_PATH, locale),
    inLanguage: htmlLanguage(locale),
    mainEntity: copy.faq.items.map(({ q, a }) => ({
      "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a },
    })),
  };
  return (
    <LandingPageShell path={EXPERTS_PATH} locale={locale}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faq).replace(/</g, "\\u003c") }} />
      <section aria-labelledby="partner-title" className={LANDING_FRAME + " partner-hero"}>
        <div>
          <p className="partner-kicker">{Product.shared.menu.resources.partners.menu}</p>
          <h1 id="partner-title">{copy.headline} <em>{copy.accent}</em></h1>
          <p className="partner-lead">{copy.intro}</p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <ApplicationButton {...application} />
            <a href="#commission" className="inline-flex min-h-11 items-center gap-2 font-semibold hover:underline">
              {copy.estimate}<ArrowDown aria-hidden size={17} />
            </a>
          </div>
          <p className="partner-pilot">{copy.pilot}</p>
        </div>
        <Illustration scene="team" eager />
      </section>
      <section id="commission" className="paper-tint" aria-labelledby="commission-title">
        <div className={LANDING_FRAME + " partner-section"}>
          <div className="partner-heading">
            <div>
              <h2 id="commission-title">{copy.calc.title}</h2>
              <p>{copy.calc.intro}</p>
            </div>
            <a href={localePath(PRICING_PATH, locale)}>{copy.calc.pricing}<ArrowUpRight aria-hidden size={16} /></a>
          </div>
          <CommissionCalculator copy={copy.calc} locale={locale} />
          <p className="partner-note">{copy.calc.note}</p>
        </div>
      </section>
      <section aria-labelledby="referrals-title" className={LANDING_FRAME + " partner-section partner-process"}>
        <div>
          <h2 id="referrals-title">{copy.steps}</h2>
          <ol>
            {copy.flow.map((step, index) => (
              <li key={step.title}>
                <span aria-hidden>0{index + 1}</span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                  {index === 1 && (
                    <details id="referral-template">
                      <summary>
                        <Mail size={17} aria-hidden />{template.label}<ChevronDown size={16} aria-hidden />
                      </summary>
                      <div>
                        <strong>{template.subject}</strong>
                        <p>{template.body}</p>
                        <a href={"data:text/plain;charset=utf-8," + encodeURIComponent(email)} download="waka-referral.txt">
                          <Download size={16} aria-hidden />{template.download}
                        </a>
                        <p>{template.note}</p>
                      </div>
                    </details>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="partner-support">
          <Illustration scene="agencies" />
          <h3>{copy.support}</h3>
          <p>{copy.benefits}</p>
        </div>
      </section>
      <LandingFaq {...copy.faq} surface="muted" />
      <section className="night-sky" aria-labelledby="partner-close">
        <div>
          <h2 id="partner-close">{copy.closing}</h2>
          <p>{copy.closingBody}</p>
          <ApplicationButton {...application} closing />
        </div>
      </section>
      {!applicationUrl && <ApplicationDraft copy={copy.draft} />}
    </LandingPageShell>
  );
}
