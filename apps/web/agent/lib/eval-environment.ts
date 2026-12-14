export function localMemberEvalsEnabled(env: NodeJS.ProcessEnv) {
  return env.WAKA_MEMBER_EVALS === "1" && !env.VERCEL && !env.VERCEL_ENV && !env.VERCEL_TARGET_ENV
    && env.NODE_ENV !== "production";
}
