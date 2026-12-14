import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InfoDocumentView } from "@/components/landing/info-view";
import { publicPageMetadata } from "@/i18n/metadata";
import { TERMS_PATH } from "@/lib/landing-path";
import type { Locale } from "@/lib/locale";

/** Public Terms of Service, prerendered for every language: `/terms`, `/zh/terms`, `/pt-br/terms`. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("Meta.info.terms");
  return publicPageMetadata({ path: TERMS_PATH, locale, title: t("title"), description: t("description") });
}

export default async function TermsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  return <InfoDocumentView locale={locale} page="terms" />;
}
