import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PlaybookLibraryView } from "@/components/landing/playbook-library-view";
import { publicPageMetadata } from "@/i18n/metadata";
import { PLAYBOOKS_PATH } from "@/lib/landing-path";
import type { Locale } from "@/lib/locale";

/** The playbook library, prerendered for every language: `/playbooks`, `/zh/playbooks`, `/pt-br/playbooks`. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("Meta.playbooks");
  return publicPageMetadata({ path: PLAYBOOKS_PATH, locale, title: t("title"), description: t("description") });
}

export default async function PlaybooksPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  return <PlaybookLibraryView locale={locale} />;
}
