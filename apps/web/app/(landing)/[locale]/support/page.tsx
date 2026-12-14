import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InfoDocumentView } from "@/components/landing/info-view";
import { publicPageMetadata } from "@/i18n/metadata";
import { SUPPORT_PATH } from "@/lib/landing-path";
import type { Locale } from "@/lib/locale";

/** Public Help & Support page (no sign-in required), prerendered for every language: `/support`, `/zh/support`, `/pt-br/support`. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("Meta.info.support");
  return publicPageMetadata({ path: SUPPORT_PATH, locale, title: t("title"), description: t("description") });
}

export default async function SupportPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  return <InfoDocumentView locale={locale} page="support" />;
}
