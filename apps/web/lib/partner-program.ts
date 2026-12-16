/** Only an explicitly configured hosted application opens intake outside development. */
export function dubApplication(value: string | undefined) {
  if (!value || !URL.canParse(value)) return;
  const url = new URL(value);
  if (url.protocol === "https:" && url.origin === "https://partners.dub.co" && url.pathname !== "/" && !url.username && !url.password) {
    return url.href;
  }
}

export const applicationUrl = dubApplication(process.env.WAKA_PARTNER_APPLICATION_URL);
export const showPartnerProgram = process.env.NODE_ENV === "development" || !!applicationUrl;
