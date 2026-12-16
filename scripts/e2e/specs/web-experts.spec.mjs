import { readFile } from "node:fs/promises";
import { test } from "../harness.mjs";

test("web: partner estimates use real Team tiers and distinguish the payout threshold from accrued commission", async (t) => {
  const page = await t.page(null, { locale: "en", viewport: { width: 1440, height: 900 } });
  await page.goto("/experts");
  const result = page.locator(".commission-result");
  await result.waitFor({ timeout: 60_000 });
  t.assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex");
  t.assert.equal(await result.locator("output").innerText(), "$180");
  t.assert.match(await result.innerText(), /Month 4/);
  await t.screenshot(page, "partner-page", { caption: "Partner program and the default commission example.", fullPage: false });
  await page.getByRole("link", { name: "Estimate commission" }).click();
  await page.locator("#partner-months").press("Home");
  t.assert.equal(await result.locator("output").innerText(), "$15");
  t.assert.match(await result.innerText(), /rolls over/);
  await page.locator("#partner-clients").fill("-1");
  await page.locator("#clients-error").waitFor();
  t.assert.equal(await result.locator("output").innerText(), "—");
  await page.locator("#partner-clients").fill("2");
  await page.locator("#partner-plan").selectOption("80k");
  await page.locator("#partner-topups").fill("25");
  t.assert.equal(await result.locator("output").innerText(), "$50");
  t.assert.match(await result.innerText(), /Month 1/);
  await page.locator("#partner-topups").fill("0");
  t.assert.equal(await result.locator("output").innerText(), "$40");
  await page.locator("#partner-topups").fill("75");
  t.assert.equal(await result.locator("output").innerText(), "$70", "a $25 pack and a $50 automatic top-up both count");
  for (const invalid of ["", "-25", "26"]) {
    await page.locator("#partner-topups").fill(invalid);
    await page.locator("#topups-error").waitFor();
    t.assert.equal(await result.locator("output").innerText(), "—");
  }
  await page.getByRole("button", { name: "Reset example" }).click();
  t.assert.equal(await result.locator("output").innerText(), "$180");
  t.assert.match(await result.innerText(), /\$75 × 20% × 12/);
  await t.screenshot(page, "partner-estimate", { caption: "The fourth month crosses the payout threshold.", fullPage: false });
  const faq = page.locator("#faq");
  await faq.locator("summary").nth(1).click();
  t.assert.match(await faq.locator("details[open]").innerText(), /email referrals only.*60 days/);
  await faq.locator("summary").nth(3).click();
  t.assert.match(await faq.locator("details[open]").innerText(), /full 12 months.*20%.*after June 30/);
  t.assert.deepEqual(page.errors, []);
}, { timeout: 120_000 });

test("web: mobile partner applications download a local draft without submitting client data", async (t) => {
  const page = await t.page(null, { locale: "zh", viewport: { width: 390, height: 844 } });
  await page.goto("/zh");
  await page.locator('header button[aria-haspopup="dialog"]').click({ timeout: 60_000 });
  await page.getByRole("dialog").getByRole("link", { name: "合作伙伴计划" }).click();
  await page.waitForURL("**/zh/experts");
  const open = page.getByRole("button", { name: "准备申请材料" }).first();
  await open.click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  await dialog.locator("#draft-name").fill("Example");
  await dialog.locator("#draft-email").fill("test@example.com");
  await dialog.locator("#draft-company").fill("Example Studio");
  await dialog.locator("#draft-plan").fill("演示每周销售报告");
  await t.screenshot(page, "partner-application", { caption: "The draft stays on this device until intake opens.", fullPage: false });
  const downloaded = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "下载草稿" }).click();
  t.assert.equal((await downloaded).suggestedFilename(), "waka-partner-draft.txt");
  await dialog.getByRole("status").waitFor();
  await page.keyboard.press("Escape");
  t.assert.ok(await open.evaluate((el) => el === document.activeElement));
  for (const prefix of ["", "/pt-br", "/de", "/zh"]) {
    await page.goto(prefix + "/experts");
    await page.locator(".commission-result").waitFor();
    t.assert.equal(await page.locator("footer a[href$='/experts']").first().getAttribute("href"), prefix + "/experts");
    t.assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), prefix);
  }
  t.assert.deepEqual(page.errors, []);
}, { timeout: 120_000 });

test("web: email referrals use a local blank template and confirmed pilot terms in all four languages", async (t) => {
  const page = await t.page(null, { locale: "zh", viewport: { width: 390, height: 844 } });
  for (const [prefix, company, email, contact, continuation] of [
    ["/zh", "[公司名称]", "[注册邮箱]", "[联系人姓名]", /完整计佣 12 个月/],
    ["/pt-br", "[Nome da empresa]", "[Endereço de e-mail]", "[Nome da pessoa]", /12 meses completos/],
    ["/de", "[Firmenname]", "[E-Mail-Adresse]", "[Name]", /vollen 12 Monate/],
    ["", "[Company name]", "[Email address]", "[Contact name]", /full 12 months/],
  ]) {
    await page.goto(prefix + "/experts");
    const template = page.locator("#referral-template");
    await template.locator("summary").press("Enter", { timeout: 60_000 });
    await template.locator("a[download]").waitFor();
    t.assert.equal(await page.locator("main a[href^='mailto:'], main a[href*='partners.dub.co']").count(), 0);
    t.assert.equal(await template.locator("input,textarea").count(), 0);
    t.assert.ok(await template.evaluate((el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth));
    if (prefix === "/zh") {
      await template.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await t.screenshot(page, "partner-template", { caption: "A blank referral template, separate from the partner application.", fullPage: false });
    }
    const download = page.waitForEvent("download");
    await template.locator("a[download]").click();
    const file = await download;
    t.assert.equal(file.suggestedFilename(), "waka-referral.txt");
    const contents = await readFile(await file.path(), "utf8");
    for (const field of [company, email, contact]) t.assert.ok(contents.includes(field), prefix + field);
    const faq = JSON.parse(await page.locator("main script[type='application/ld+json']").textContent());
    const answer = faq.mainEntity[3].acceptedAnswer.text;
    t.assert.match(answer, continuation);
    t.assert.equal(await page.locator("#faq details").nth(3).locator("p").textContent(), answer);
  }
  t.assert.deepEqual(page.errors, []);
}, { timeout: 120_000 });
