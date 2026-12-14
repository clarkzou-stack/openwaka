import type { Locale } from "@/lib/locale";

/**
 * The groups every Waka playbook belongs to, in display order. This is the one list behind the Solutions menu, the
 * playbook library (`/playbooks`) and the `/skills` gallery tabs; `category` in `skills/<slug>/solution.md` must be one
 * of these (scripts/build-managed-skills.mjs checks it at build time).
 */
export const PLAYBOOK_CATEGORIES = ["leads", "seo", "ads-social", "commerce"] as const;
export type PlaybookCategory = (typeof PLAYBOOK_CATEGORIES)[number];

/** A category's name and the one line that says what its playbooks get you. */
type PlaybookCategoryCopy = { label: string; blurb: string };

export const PLAYBOOK_CATEGORY_COPY: Record<PlaybookCategory, Record<Locale, PlaybookCategoryCopy>> = {
  leads: {
    en: { label: "Find customers", blurb: "Lists and contact details, ready to use" },
    zh: { label: "找客户", blurb: "名单和联系方式，直接拿到手" },
    "pt-BR": { label: "Encontrar clientes", blurb: "Listas e contatos, prontos para usar" },
  },
  seo: {
    en: { label: "SEO & AI search", blurb: "Get found in search results and in AI answers" },
    zh: { label: "SEO 与 AI 搜索", blurb: "让搜索和 AI 回答里都找得到你" },
    "pt-BR": { label: "SEO e busca por IA", blurb: "Apareça nas buscas e nas respostas de IA" },
  },
  "ads-social": {
    en: { label: "Ads & social", blurb: "See what competitors run and what people are talking about" },
    zh: { label: "广告与社媒", blurb: "看对手在投什么，大家在聊什么" },
    "pt-BR": { label: "Anúncios e redes sociais", blurb: "Veja o que a concorrência anuncia e o que está em alta" },
  },
  commerce: {
    en: { label: "E-commerce", blurb: "Products and categories: check the data before you commit" },
    zh: { label: "电商", blurb: "选品和类目，先看数据再下手" },
    "pt-BR": { label: "E-commerce", blurb: "Produtos e categorias: veja os dados antes de decidir" },
  },
};

/** Group items by category, in category order; each group keeps the items' own order. Empty categories are left out. */
export function groupByPlaybookCategory<T extends { category: PlaybookCategory }>(items: readonly T[]): { category: PlaybookCategory; items: T[] }[] {
  return PLAYBOOK_CATEGORIES.map((category) => ({ category, items: items.filter((item) => item.category === category) })).filter(
    (group) => group.items.length > 0,
  );
}
