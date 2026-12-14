// Register Google and show its sign-in button only when both client ID and secret are set.

type GoogleEnv = {
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  [key: string]: string | undefined;
};

function filled(value: string | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

export function googleLoginEnabled(env: GoogleEnv): boolean {
  return filled(env.GOOGLE_CLIENT_ID) && filled(env.GOOGLE_CLIENT_SECRET);
}
