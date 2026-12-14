import * as React from "react";

import { browserTimeZone } from "@/lib/time-zone";

const subscribe = () => () => {};

/** The browser's IANA time zone; null during server rendering and hydration, so the first client render matches the server. */
export function useBrowserTimeZone(): string | null {
  return React.useSyncExternalStore(subscribe, browserTimeZone, () => null);
}
