import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InfoDocumentView } from "@/components/landing/info-view";
import { publicPageMetadata } from "@/i18n/metadata";
import { PRIVACY_PATH } from "@/lib/landing-path";
import type { Locale } from "@/lib/locale";

/** Public Privacy Policy, prerendered for every language: `/privacy`, `/zh/privacy`, `/pt-br/privacy`. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("Meta.info.privacy");
  return publicPageMetadata({ path: PRIVACY_PATH, locale, title: t("title"), description: t("description") });
}

export default async function PrivacyPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  return <InfoDocumentView locale={locale} page="privacy" />;
}
