CREATE TABLE "slack_auto_join_block" (
	"organization_id" text,
	"email" text,
	"revoked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "slack_auto_join_block_pkey" PRIMARY KEY("organization_id","email"),
	CONSTRAINT "slack_auto_join_block_email_lower" CHECK ("email" = lower("email"))
);
--> statement-breakpoint
ALTER TABLE "slack_auto_join_block" ADD CONSTRAINT "slack_auto_join_block_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;