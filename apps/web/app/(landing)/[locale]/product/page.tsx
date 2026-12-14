import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getLandingMessages } from "@/components/landing/messages";
import { ProductOverviewView } from "@/components/landing/product-view";
import { localePath, publicPageMetadata } from "@/i18n/metadata";
import { PRODUCT_OVERVIEW } from "@/lib/landing-path";
import { htmlLanguage, type Locale } from "@/lib/locale";
import { SITE_ORIGIN } from "@/lib/site";

/** The product page, prerendered for every language: `/product`, `/zh/product`, `/pt-br/product`. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("Meta.product.overview");
  return publicPageMetadata({ path: PRODUCT_OVERVIEW, locale, title: t("title"), description: t("description") });
}

export default async function ProductOverviewPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  const { product } = await getLandingMessages();
  // Same FAQ as on the page, as structured data. Escape < so the content cannot close the script early.
  const faq = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    url: `${SITE_ORIGIN}${localePath(PRODUCT_OVERVIEW, locale)}`,
    inLanguage: htmlLanguage(locale),
    mainEntity: product.overview.faq.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faq).replace(/</g, "\\u003c") }} />
      <ProductOverviewView locale={locale} />
    </>
  );
}
