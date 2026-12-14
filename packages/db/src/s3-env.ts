/** Select one store connection as a unit. Neon's AWS_REGION alone does not identify a workspace bucket. */
export function readS3IntegrationEnv(env: Readonly<Record<string, string | undefined>>) {
  const prefixed = env.WAKA_S3_BUCKET_NAME?.trim() || env.WAKA_AWS_REGION?.trim() || env.WAKA_AWS_ROLE_ARN?.trim();
  const prefix = prefixed || !env.S3_BUCKET_NAME?.trim() ? "WAKA_" : "";
  return {
    WAKA_S3_BUCKET_NAME: env[`${prefix}S3_BUCKET_NAME`]?.trim() || undefined,
    WAKA_AWS_REGION: env[`${prefix}AWS_REGION`]?.trim() || undefined,
    WAKA_AWS_ROLE_ARN: env[`${prefix}AWS_ROLE_ARN`]?.trim() || undefined,
  };
}
