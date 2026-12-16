"use client";

import { useRef, useState } from "react";
import { ArrowRight, Download, RotateCcw, X } from "lucide-react";
import { COMMISSION_MONTHS, RATE_PERCENT, commissionEstimate } from "./commission";
import { DEFAULT_TEAM_TIER_ID, TEAM_TIERS, TOP_UP_PACKS } from "./pricing-copy";
import { PRIMARY_BUTTON } from "./palette";
import type en from "@/messages/en.json";
import type { Locale } from "@/lib/locale";

type Copy = typeof en.Experts;
const topUpStep = Math.min(...TOP_UP_PACKS.map((pack) => pack.priceUsd));

export function CommissionCalculator({ copy, locale }: { copy: Copy["calc"]; locale: Locale }) {
  const [clients, setClients] = useState("1");
  const [months, setMonths] = useState(COMMISSION_MONTHS);
  const [plan, setPlan] = useState(DEFAULT_TEAM_TIER_ID);
  const [topUp, setTopUp] = useState(String(topUpStep));
  const tier = TEAM_TIERS.find((item) => item.id === plan)!;
  const extra = Number(topUp);
  const validTopUp = /^\d+$/.test(topUp) && Number.isSafeInteger(extra) && extra % topUpStep === 0;
  const validClients = /^[1-9]\d{0,3}$/.test(clients);
  const valid = validClients && validTopUp;
  const estimate = valid ? commissionEstimate(Number(clients), tier.priceUsd, extra, months) : null;
  const money = new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const usd = (amount?: number) => amount === undefined ? "—" : money.format(amount);
  const threshold = estimate?.firstThreshold ? copy.month.replace("{n}", String(estimate.firstThreshold)) : copy.carry;

  function reset() {
    setClients("1");
    setMonths(COMMISSION_MONTHS);
    setPlan(DEFAULT_TEAM_TIER_ID);
    setTopUp(String(topUpStep));
  }

  return (
    <div className="commission-sheet">
      <div className="commission-fields">
        <label>{copy.clients}
          <input id="partner-clients" type="number" min="1" max="9999" step="1" inputMode="numeric" required value={clients}
            aria-invalid={!validClients} aria-describedby={validClients ? undefined : "clients-error"} onChange={(e) => setClients(e.target.value)} />
          {!validClients && <span role="alert" className="col-span-full text-sm text-destructive" id="clients-error">{copy.invalid}</span>}
        </label>
        <label>{copy.plan}
          <select id="partner-plan" value={plan} onChange={(e) => setPlan(e.target.value as typeof plan)}>
            {TEAM_TIERS.map((item) => <option key={item.id} value={item.id}>{money.format(item.priceUsd)}</option>)}
          </select>
        </label>
        <div>
          <label htmlFor="partner-topups">
            {copy.topups}
            <input id="partner-topups" type="number" min={0} step={topUpStep} inputMode="numeric" required value={topUp}
              aria-invalid={!validTopUp} aria-describedby={validTopUp ? "topups-hint" : "topups-hint topups-error"}
              onChange={(e) => setTopUp(e.target.value)} />
          </label>
          <p id="topups-hint">{copy.topUpHint}</p>
          {!validTopUp && <p role="alert" className="text-sm text-destructive" id="topups-error">
            {copy.invalidTopUp.replace("{step}", money.format(topUpStep))}
          </p>}
        </div>
        <label className="commission-months">
          <span>{copy.months}</span><strong>{months}</strong>
          <input id="partner-months" type="range" min={1} max={COMMISSION_MONTHS} value={months}
            onChange={(e) => setMonths(e.target.valueAsNumber)} />
        </label>
        <button type="button" onClick={reset}><RotateCcw aria-hidden size={15} />{copy.reset}</button>
      </div>
      <div className="commission-result" aria-live="polite" aria-atomic="true">
        <p className="font-semibold">{copy.total}</p>
        <output htmlFor="partner-clients partner-plan partner-topups partner-months">{usd(estimate?.total)}</output>
        {estimate && <p className="text-sm">{usd(estimate.eligible)} × {RATE_PERCENT}% × {months}</p>}
        <dl>
          <div><dt>{copy.eligible}</dt><dd>{usd(estimate?.eligible)}</dd></div>
          <div><dt>{copy.monthly} · {RATE_PERCENT}%</dt><dd>{usd(estimate?.monthly)}</dd></div>
          <div><dt>{copy.threshold}</dt><dd>{valid ? threshold : "—"}</dd></div>
        </dl>
      </div>
    </div>
  );
}

export function ApplicationButton({ label, url, closing = false }: { label: string; url?: string; closing?: boolean }) {
  const classes = closing ? "partner-closing-button" : PRIMARY_BUTTON + " min-h-13 px-7";
  const content = <>{label}<ArrowRight aria-hidden size={18} /></>;
  return url ? <a href={url} className={classes}>{content}</a> : (
    <button type="button" className={classes} aria-haspopup="dialog"
      onClick={() => document.querySelector<HTMLDialogElement>("#partner-application")?.showModal()}>{content}</button>
  );
}

export function ApplicationDraft({ copy }: { copy: Copy["draft"] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saved, setSaved] = useState(false);

  function download(form: HTMLFormElement) {
    const fields = new FormData(form);
    const lines = (["name", "email", "company", "plan"] as const).map((key) => copy[key] + "\n" + fields.get(key));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([[copy.title, ...lines].join("\n\n")], { type: "text/plain;charset=utf-8" }));
    link.download = "waka-partner-draft.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    setSaved(true);
  }

  return (
    <dialog className="partner-dialog" id="partner-application" aria-labelledby="draft-title" aria-describedby="draft-note"
      ref={dialog} onClick={(event) => { if (event.target === dialog.current) dialog.current.close(); }}>
      <form method="dialog" onChange={() => setSaved(false)} onSubmit={(event) => { event.preventDefault(); download(event.currentTarget); }}>
        <div className="flex items-center justify-between gap-4">
          <h2 id="draft-title">{copy.title}</h2>
          <button type="button" aria-label={copy.close} onClick={() => dialog.current?.close()}><X size={20} /></button>
        </div>
        <p id="draft-note">{copy.note}</p>
        {(["name", "email", "company"] as const).map((key) => (
          <label key={key}>{copy[key]}<input id={"draft-" + key} type={key === "email" ? "email" : "text"} name={key}
            autoComplete={key === "company" ? "organization" : key} required maxLength={160} pattern={key === "email" ? undefined : ".*\\S.*"} /></label>
        ))}
        <label>{copy.plan}<textarea id="draft-plan" name="plan" rows={3} maxLength={1500} required placeholder={copy.hint} /></label>
        <button type="submit" className={PRIMARY_BUTTON + " min-h-12"}><Download aria-hidden size={18} />{copy.save}</button>
        {saved && <p role="status">{copy.saved}</p>}
      </form>
    </dialog>
  );
}
