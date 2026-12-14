import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InfoDocumentView } from "@/components/landing/info-view";
import { publicPageMetadata } from "@/i18n/metadata";
import { SECURITY_PATH } from "@/lib/landing-path";
import type { Locale } from "@/lib/locale";

/** Public Security & trust page, prerendered for every language: `/security`, `/zh/security`, `/pt-br/security`. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("Meta.info.security");
  return publicPageMetadata({ path: SECURITY_PATH, locale, title: t("title"), description: t("description") });
}

export default async function SecurityPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  return <InfoDocumentView locale={locale} page="security" />;
}
