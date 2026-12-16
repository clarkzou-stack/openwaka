# Partner attribution with Dub

The [partner page](../../apps/web/app/(landing)/[locale]/experts/page.tsx) sends applications to Dub Partners. Referral tracking is separate. It follows a referred **customer** from a public landing page through signup to a paying team. Applying for the program never creates a lead.

## Set up staging first

1. Switch to [Dub staging](https://dub.co/docs/testing). Create a staging partner and a conversion-enabled link to a **public marketing page** such as `/pricing` on the same host as sign-in. Dub Partners enables conversion tracking on its links by default. A direct link to the workbench, a document, an invitation or a login screen bypasses the public landing layout.
2. Install the [Dub Stripe app](https://dub.co/docs/integrations/stripe) on the Stripe **test** account used by Waka. Connect it to that Dub staging workspace. Keep Waka's own Stripe webhook for credits and billing. Verify the app receives Checkout completions, paid invoices, refunds and disputes. Never forward the same payment to `/track/sale` separately.
3. Configure sale rewards for the program. Confirm the pilot dates, eligible plans and packs, 20% of qualifying net payments for 12 months from the first payment, a $50 payout threshold and the 60-day reversal policy with the program owner. Keep payouts subject to review. On Dub's hosted application use the same example as Waka. A $50 monthly subscription plus $25 in top-ups earns $15 for that month, or $180 over 12 identical months.
4. Set the server secret `DUB_API_KEY` to a staging key (`dub_test_…`) that can track leads. The opt-in smoke test also needs customer read access. Configure the secret for the web build and runtime. Never use a `NEXT_PUBLIC_` key. Set `WAKA_PARTNER_APPLICATION_URL` to the matching hosted form when testing applications. An explicitly empty or invalid URL disables attribution.
5. For direct `?via=partner-key` links, set `DUB_REFERRAL_DOMAIN` to the short hostname alone, allowlist the landing host in [Dub Tracking](https://app.dub.co/settings/tracking), and rebuild. Only the key and optional campaign tags (`utm_*`) are supported on these links. Ordinary redirects with `?dub_id=…` need no domain setting. The browser sends no lead or sale events.

## Verify the integration

- In a fresh browser, follow an actual staging partner link. Check the first-party `dub_id` cookie and the click in Dub Events. Test `?via=` separately if configured. A synthetic `?dub_id=test` only tests cookie capture. Use a new real click for each conversion test.
- Sign up and create the first team. Check for exactly one `Sign Up` lead with that team's ID as the external customer ID and the original signup time in metadata. Another login or team must create no second lead. For the automated staging test, supply a fresh `DUB_TEST_CLICK_ID` and the staging API key in the local environment, then run the command below. It creates a real staging lead and reads it back. It does not charge a card.

  ```sh
  WAKA_REAL_DUB=1 pnpm --filter @waka/web with-test-db tsx --test --test-name-pattern="real lead in Dub staging" lib/auth/account-flow.test.ts
  ```

- In the browser team, complete a test subscription. Verify Checkout metadata `dubCustomerExternalId`, one sale per paid invoice, the correct partner and the net amount. Check a renewal, one-time and automatic top-ups, BRL/Pix if enabled, a partial refund and a dispute. Verify the commission in Dub for each, including any adjustments that require manual reconciliation. Replay a Stripe event and check for duplicates.
- After staging passes, use the live workspace, linked Stripe account, partner links, allowlisted production host and production server secret together. Rebuild and repeat the cookie check. To stop new attribution remove the key and redeploy. The Stripe app can still process previously attributed customers until disconnected in Dub.

## How it works and how to recover

The [Next.js component](../../apps/web/components/landing/dub-referral.tsx) uses the [Dub React SDK](https://dub.co/docs/sdks/client-side/installation-guides/react) on referral visits. The last partner click within 90 days before signup wins. The [Better Auth Dub plugin](https://better-auth.com/docs/plugins/dub) consumes the cookie when it creates the account. Its [customLeadTrack hook](../../apps/web/lib/analytics/dub.ts) records a temporary signup claim. Waka bills teams, so the plugin's default individual lead and optional Dub account linking are unused.

The first eligible team creation consumes that claim in the same transaction. A prior membership, a repeat starter identity or a private invitation signup does not qualify. The SDK sends a lead only after commit. [Stripe Checkout](../../apps/web/lib/auth/stripe.ts) supplies the same server-authorized team ID even if a different admin pays. Stripe handles the ongoing customer mapping through the native Dub integration.

A delivery attempt times out after 2.5 seconds. Failure leaves an expiring record in Better Auth's verification store. A new Checkout attempt retries it before the billing lock. A successful or duplicate lead clears the record. Unused claims expire 90 days after signup. Account and team deletion remove their respective pending records. There is no new schema or local commission ledger.

Investigate `Dub signup attribution could not be saved` and `Dub lead delivery failed` in server logs. Verify the workspace key, permissions, click and dashboard events. If the lead still failed when the client paid, reconcile the specific team and Stripe invoice in Dub before approving payouts. Do not replay payments blindly. Independently reconcile email reservations (60 days), earlier email confirmation versus signup, existing customers, active sales prospects, self-referrals and previously paid reversals. These are partner operations decisions outside the SDK.
