"use client";

import * as React from "react";
import { Check, ExternalLink, Loader2 } from "lucide-react";
import { ChannelLogo } from "@/components/brand-icons";
import { ChannelOpenLink } from "@/components/channel-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { readWhatsappLink, startWhatsappLink, unbindOrgChannel } from "@/lib/api/real-client";
import { errorCopyKey } from "@/lib/error-copy";
import { qrCountdown } from "@/lib/channel-view";
import { useLocale } from "@/lib/i18n";
import { useDemo } from "@/lib/state";

type Status = {
  aiChatAvailable: boolean | null;
  linked: boolean;
  available: boolean;
  pendingUntil: string | null;
  openUrl: string | null;
};

function validWhatsappOpenUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return /^https:\/\/wa\.me\/[0-9]{6,20}$/.test(trimmed) ? trimmed : null;
}

type PreparedLink = {
  link: string;
  qrImage: string;
  expiresAt: string;
};

export function WhatsappRegionHelp({ className }: { className?: string }) {
  const { t } = useLocale();
  return (
    <details className={className}>
      <summary className="w-fit cursor-pointer text-[13px] text-muted-foreground hover:text-foreground">
        {t("whatsappRegionsSummary")}
      </summary>
      <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{t("whatsappEntryRegions")}</p>
    </details>
  );
}

export function WhatsappLinkDialog({ orgId, onClose, showRegions, configured }: { orgId: string; onClose(): void; showRegions: boolean; configured: boolean }) {
  const { t } = useLocale();
  const { refreshChannels } = useDemo();
  const [status, setStatus] = React.useState<Status | null>(null);
  const [prepared, setPrepared] = React.useState<PreparedLink | null>(null);
  const [issueError, setIssueError] = React.useState<string | null>(null);
  const [readError, setReadError] = React.useState<string | null>(null);
  const [unlinking, setUnlinking] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);
  const [now, setNow] = React.useState(Date.now);

  const [attempt, setAttempt] = React.useState(0);
  const mounted = React.useRef(false);
  const onBindingChanged = React.useEffectEvent(() => refreshChannels());
  const onBindingRemoved = React.useEffectEvent(() => {
    refreshChannels();
    onClose();
  });

  React.useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // Each open or explicit retry reads the binding first, then issues at most one link.
  // Schedule the next read after issuance so an older poll cannot expire the new link.
  React.useEffect(() => {
    if (!configured) return;
    let cancelled = false;
    let mayIssue = true;
    let wasLinked: boolean | undefined;
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      const result = await readWhatsappLink(orgId);
      if (cancelled) return;
      if (result.status !== 200) {
        setReadError(typeof result.body.error === "string" ? result.body.error : "whatsapp_unavailable");
      } else {
        setReadError(null);
        const body = result.body;
        const next: Status = {
          aiChatAvailable: typeof body.aiChatAvailable === "boolean" ? body.aiChatAvailable : null,
          linked: body.linked === true,
          available: body.available === true,
          pendingUntil: typeof body.pendingUntil === "string" ? body.pendingUntil : null,
          openUrl: body.linked === true ? validWhatsappOpenUrl(body.openUrl) : null,
        };
        // A removal in this or another tab ends the session. Only a new open or retry may issue a link.
        if (wasLinked && !next.linked) {
          onBindingRemoved();
          return;
        }
        setStatus(next);
        if (next.linked) {
          setPrepared(null);
          if (wasLinked === false) {
            setIssueError(null);
            onBindingChanged();
          }
        } else if (next.available && mayIssue) {
          const issued = await startWhatsappLink(orgId);
          if (cancelled) return;
          const { link, qrImage, expiresAt, error } = issued.body;
          if (issued.status === 200 && typeof link === "string" && typeof qrImage === "string" && typeof expiresAt === "string") {
            setPrepared({ link, qrImage, expiresAt });
            setStatus({ ...next, pendingUntil: expiresAt });
            setNow(Date.now());
            onBindingChanged();
          } else {
            setIssueError(typeof error === "string" ? error : "whatsapp_unavailable");
          }
        }
        if (next.linked || next.available) mayIssue = false;
        wasLinked = next.linked;
      }
      timer = setTimeout(() => void poll(), 2_000);
    }
    void poll();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [orgId, attempt, configured]);

  const retry = () => {
    setPrepared(null);
    setReadError(null);
    setIssueError(null);
    setAttempt(value => value + 1);
  };

  React.useEffect(() => {
    if (!prepared) return;
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [prepared]);

  const unlink = async () => {
    if (unlinking) return;
    setUnlinking(true);
    setIssueError(null);
    const result = await unbindOrgChannel(orgId, "whatsapp");
    if (!mounted.current) return;
    setUnlinking(false);
    setConfirm(false);
    if (result.status === 200) {
      refreshChannels();
      onClose();
    } else {
      setIssueError(typeof result.body.error === "string" ? result.body.error : "whatsapp_unavailable");
    }
  };

  const expired = Boolean(prepared && (Date.parse(prepared.expiresAt) <= now || status?.pendingUntil !== prepared.expiresAt));
  const countdown = prepared && !expired ? qrCountdown(prepared.expiresAt, now) : null;
  const activeError = issueError ?? readError;
  const preparing = !prepared && !activeError;
  const unavailable = !configured || status?.available === false;

  return (
    <>
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3">
              <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-card">
                <ChannelLogo id="whatsapp" className="size-6" />
              </span>
              WhatsApp
            </DialogTitle>
          </DialogHeader>

          {!unavailable && activeError ? (
            <div role="alert" className="border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-sm text-destructive">
              {t(errorCopyKey(activeError))}
            </div>
          ) : null}

          {unavailable ? (
            <p className="text-sm">{t("whatsappNotSetUp")}</p>
          ) : status?.linked ? (
            <div className="space-y-3">
              <p className="flex items-center gap-2 font-medium text-foreground">
                <Check className="size-4 text-success" aria-hidden />
                {t("whatsappLinked")}
              </p>
              {status.aiChatAvailable === false ? (
                <div className="border border-warning/30 bg-warning-bg px-3.5 py-3 text-[13px] leading-relaxed text-foreground">
                  {t("whatsappMarketUnavailable")}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {t("whatsappLinkedHint")}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {showRegions && <WhatsappRegionHelp />}
              {preparing ? (
                <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-border bg-muted/40 px-4 py-8 text-sm text-muted-foreground">
                  <Loader2 className="size-5 animate-spin text-foreground/70" aria-hidden />
                  <span>{t("whatsappPreparing")}</span>
                </div>
              ) : prepared && !expired ? (
                <>
                  <p className="text-sm text-muted-foreground">{t("whatsappLinkHint")}</p>
                  <a
                    className={buttonVariants({ size: "lg", className: "w-full" })}
                    href={prepared.link}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("whatsappOpen")}
                    <ExternalLink className="size-4" aria-hidden />
                  </a>
                  <div className="flex flex-col items-center gap-2.5 rounded-xl border border-border bg-muted/30 px-4 py-4">
                    {/* This opens a conversation with Waka; it is not a WhatsApp device-login QR. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={prepared.qrImage}
                      width={184}
                      height={184}
                      alt={t("whatsappQrAlt")}
                      className="rounded-xl border border-border bg-white p-2.5"
                    />
                    <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <span aria-hidden className="size-1.5 rounded-full bg-success-dot" />
                        {t("whatsappWaiting")}
                      </span>
                      {countdown ? (
                        <>
                          <span aria-hidden>·</span>
                          <span className="tabular-nums">{t("botsQrCountdown", { time: countdown })}</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                </>
              ) : prepared && expired ? (
                <>
                  <p className="text-sm text-muted-foreground">{t("whatsappCodeExpired")}</p>
                  <Button type="button" size="lg" className="w-full" onClick={retry}>
                    {t("whatsappNewCode")}
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={retry}
                >
                  {t("retry")}
                </Button>
              )}
            </div>
          )}

          <DialogFooter>
            {!unavailable && status?.linked && status.openUrl && status.aiChatAvailable !== false ? (
              <ChannelOpenLink href={status.openUrl} />
            ) : null}
            {!unavailable && status?.linked ? (
              <Button type="button" variant="destructive" disabled={unlinking} onClick={() => setConfirm(true)}>
                {t("botsConfigureRemoveBtn")}
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={onClose}>
              {t("close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("botsUnbindConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("whatsappUnlinkHint")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction disabled={unlinking} onClick={() => void unlink()}>
              {t("botsConfigureRemoveBtn")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
