CREATE TABLE "starter_credit_claim" (
	"identity_hash" text PRIMARY KEY
);
--> statement-breakpoint
ALTER TABLE "credit_grant" ADD COLUMN "unpaid_grace" boolean DEFAULT false NOT NULL;