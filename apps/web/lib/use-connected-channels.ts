"use client";

import * as React from "react";

import { readSlackConnection } from "@/lib/api/real-client";
import { resolveConnectedSkillChannels, type ConnectedSkillChannel } from "@/lib/skill-showcase";
import { parseSlackConnection, type SlackConnection } from "@/lib/slack-connection-view";
import { useDemo } from "@/lib/state";

type ChannelStatusPayload = {
  orgId: string;
  channelViews: { platform: string; phase: string; openUrl: string | null }[];
  telegram: { linked?: unknown; openUrl?: unknown } | null;
  slack: SlackConnection | null;
};

/**
 * Returns the external chat apps (WhatsApp, Telegram, Slack) currently connected and launchable
 * for the active member/organization, in canonical order. Disconnected or unavailable apps are omitted.
 */
export function useConnectedSkillChannels(): readonly ConnectedSkillChannel[] {
  const { organizationId } = useDemo();
  const [loaded, setLoaded] = React.useState<ChannelStatusPayload | null>(null);

  React.useEffect(() => {
    if (!organizationId) return;
    const controller = new AbortController();
    let live = true;

    const channelsPromise = fetch(`/api/orgs/${organizationId}/channels`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((res) => (res.ok ? (res.json() as Promise<{ channels?: unknown }>) : null))
      .then((body) => (Array.isArray(body?.channels) ? body.channels : []))
      .catch(() => []);

    const telegramPromise = fetch(`/api/orgs/${organizationId}/channels/telegram`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((res) => (res.ok ? (res.json() as Promise<{ linked?: unknown; openUrl?: unknown }>) : null))
      .catch(() => null);

    const slackPromise = readSlackConnection(organizationId)
      .then((res) => (res.status >= 200 && res.status < 300 ? parseSlackConnection(res.body) : null))
      .catch(() => null);

    void Promise.all([channelsPromise, telegramPromise, slackPromise]).then(([channelViews, telegram, slack]) => {
      if (!live) return;
      setLoaded({
        orgId: organizationId,
        channelViews: channelViews as ChannelStatusPayload["channelViews"],
        telegram,
        slack,
      });
    });

    return () => {
      live = false;
      controller.abort();
    };
  }, [organizationId]);

  const scoped = loaded && loaded.orgId === organizationId ? loaded : null;
  return React.useMemo(
    () =>
      scoped
        ? resolveConnectedSkillChannels({
            channelViews: scoped.channelViews,
            telegram: scoped.telegram,
            slack: scoped.slack,
          })
        : [],
    [scoped],
  );
}
