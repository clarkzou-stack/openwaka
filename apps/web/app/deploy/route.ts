import { deployRedirect } from "@/lib/deploy-link";

/** `/deploy`: counts a Deploy button click (when PostHog is configured) and redirects to the Vercel clone page. */
export function GET(request: Request) {
  return deployRedirect(request);
}
