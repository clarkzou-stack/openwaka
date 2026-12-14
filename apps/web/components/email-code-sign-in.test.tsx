import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { renderToStaticMarkup } from "react-dom/server";

import { LegalNotice } from "@/components/email-code-sign-in";
import { legalLinks } from "@/lib/auth/legal-links";
import { LocaleProvider } from "@/lib/i18n";
import type { Locale } from "@/lib/locale";

const TERMS = "https://example.test/terms";
const PRIVACY = "https://example.test/privacy";

function render(env: Record<string, string>, locale: Locale = "en") {
  const html = renderToStaticMarkup(
    <LocaleProvider initialLocale={locale}>
      <LegalNotice legal={legalLinks(env)} />
    </LocaleProvider>,
  );
  // Plain text with links written as [label](href).
  return html
    .replace(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g, "[$2]($1)")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "'");
}

describe("sign-in legal notice", () => {
  it("is hidden when neither page is configured (blank values count as unset)", () => {
    assert.equal(render({}), "");
    assert.equal(render({ WAKA_TERMS_URL: "  ", WAKA_PRIVACY_URL: "" }), "");
  });

  it("links both pages when both are configured", () => {
    assert.equal(
      render({ WAKA_TERMS_URL: ` ${TERMS} `, WAKA_PRIVACY_URL: PRIVACY }),
      `By continuing, you agree to the [Terms of Service](${TERMS}) and [Privacy Policy](${PRIVACY})`,
    );
    assert.equal(render({ WAKA_TERMS_URL: TERMS, WAKA_PRIVACY_URL: PRIVACY }, "zh"), `继续即表示同意[服务条款](${TERMS})和[隐私政策](${PRIVACY})`);
    assert.equal(
      render({ WAKA_TERMS_URL: TERMS, WAKA_PRIVACY_URL: PRIVACY }, "pt-BR"),
      `Ao continuar, você concorda com os [Termos de Serviço](${TERMS}) e a [Política de Privacidade](${PRIVACY})`,
    );
  });

  it("names only the page that is configured", () => {
    assert.equal(render({ WAKA_TERMS_URL: TERMS }), `By continuing, you agree to the [Terms of Service](${TERMS})`);
    assert.equal(render({ WAKA_PRIVACY_URL: PRIVACY }, "pt-BR"), `Ao continuar, você concorda com a [Política de Privacidade](${PRIVACY})`);
  });
});
