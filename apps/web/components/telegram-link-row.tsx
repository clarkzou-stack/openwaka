"use client";

import { useCallback, useEffect, useState } from "react";

import { ChannelCard, ChannelConnected, ChannelOpenLink } from "@/components/channel-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/lib/i18n";

function validTelegramOpenUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return /^https:\/\/t\.me\/[a-z0-9_]+$/i.test(trimmed) ? trimmed : null;
}

/** The Telegram card on Chat apps, for a deployment with a bot token: the member links, opens or unlinks their own chat. */
export function TelegramLinkRow({ orgId }: { orgId: string }) {
  const { t } = useLocale();
  const path = `/api/orgs/${orgId}/channels/telegram`;
  const [status, setStatus] = useState<{ available: boolean; linked: boolean; openUrl: string | null }>();
  const [link, setLink] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch(path, { signal, cache: "no-store" });
      if (!response.ok) throw new Error("Telegram status unavailable");
      const next = await response.json();
      setStatus({
        available: Boolean(next?.available),
        linked: Boolean(next?.linked),
        openUrl: next?.linked ? validTelegramOpenUrl(next?.openUrl) : null,
      });
      if (next?.linked) setLink(undefined);
      setError(false);
    } catch {
      if (!signal?.aborted) setError(true);
    }
  }, [path]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => void refresh(controller.signal), 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [refresh]);

  useEffect(() => {
    if (!link) return;
    const controller = new AbortController();
    const timer = window.setInterval(() => void refresh(controller.signal), 2500);
    window.addEventListener("focus", onFocus);
    function onFocus() {
      void refresh(controller.signal);
    }
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [link, refresh]);

  async function update(method: "POST" | "DELETE") {
    setBusy(true);
    setError(false);
    try {
      const response = await fetch(path, { method });
      if (!response.ok) throw new Error("Telegram binding update failed");
      if (method === "POST") {
        setLink((await response.json()).link);
      } else {
        setLink(undefined);
        setStatus((previous) => previous && { ...previous, linked: false, openUrl: null });
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const action = status?.linked ? (
    <>
      {status.openUrl ? <ChannelOpenLink href={status.openUrl} /> : null}
      <Button variant="outline" size="sm" disabled={busy} onClick={() => void update("DELETE")}>{t("telegramUnlink")}</Button>
    </>
  ) : link ? (
    <a className={buttonVariants({ size: "sm" })} href={link} target="_blank" rel="noopener noreferrer">{t("telegramOpen")}</a>
  ) : status ? (
    <Button variant="outline" size="sm" disabled={busy} onClick={() => void update("POST")}>{t("telegramLink")}</Button>
  ) : error ? (
    <Button variant="outline" size="sm" onClick={() => void refresh()}>{t("telegramRetry")}</Button>
  ) : null;

  return (
    <ChannelCard
      id="telegram"
      action={action}
      status={
        <>
          {!status && !error ? (
            <Skeleton className="h-3 w-24" />
          ) : status?.linked ? (
            <ChannelConnected label={t("telegramLinked")} />
          ) : status ? (
            <p>{t("botsPhaseNotBound")}</p>
          ) : null}
          {error ? <p role="alert">{t("telegramActionError")}</p> : null}
        </>
      }
    />
  );
}
