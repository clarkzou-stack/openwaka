export { cn } from "cn"

import { isPlaceholderEmail } from "@/lib/auth/placeholder-email"

/** The email to show for a person: empty for a channel placeholder, so labels fall back to the name. */
export function visibleEmail(email: string | null | undefined): string {
  return email && !isPlaceholderEmail(email) ? email : ""
}
