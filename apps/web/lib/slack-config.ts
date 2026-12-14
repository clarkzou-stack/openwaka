export function readSlackSettings(env: NodeJS.ProcessEnv = process.env) {
  const clientId = env.SLACK_CLIENT_ID?.trim();
  const clientSecret = env.SLACK_CLIENT_SECRET?.trim();
  const signingSecret = env.SLACK_SIGNING_SECRET?.trim();
  return clientId && clientSecret && signingSecret ? { clientId, clientSecret, signingSecret } : null;
}
