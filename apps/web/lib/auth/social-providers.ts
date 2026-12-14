import { aisaLoginEnabled } from "./aisa";
import { googleLoginEnabled } from "./google";

/** Which third-party sign-ins are registered. Reads the environment on the server only; the result goes to the client components of the login, invitation and join pages. */
export type SocialProviders = { aisa: boolean; google: boolean };

export function socialProviders(): SocialProviders {
  return {
    aisa: aisaLoginEnabled(process.env),
    google: googleLoginEnabled(process.env),
  };
}
