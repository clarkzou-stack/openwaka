ALTER TABLE "organization" ADD COLUMN "starterCreditsEligible" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "starterCreditsGrantedAt" timestamp with time zone;--> statement-breakpoint
UPDATE "user" AS u
SET "starterCreditsGrantedAt" = grants.first_grant
FROM (
  SELECT m."userId", MIN(g."createdAt") AS first_grant
  FROM member AS m
  JOIN credit_grant AS g ON g."organizationId" = m."organizationId"
  WHERE m.role IN ('owner', 'admin') AND g.source = 'starter'
  GROUP BY m."userId"
) AS grants
WHERE u.id = grants."userId";
