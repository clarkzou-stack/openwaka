import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

/** Locale-aware links for the public pages: `<Link href="/solutions/agencies">` is `/pt-br/solutions/agencies` on a Portuguese page. */
export const { Link, getPathname, usePathname } = createNavigation(routing);
