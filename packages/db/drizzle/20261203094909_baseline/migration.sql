-- Column order matches existing databases for the retained fields.
-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "user" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "timeZone" TEXT,
    "locale" TEXT,
    "stripeCustomerId" TEXT,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,
    "activeOrganizationId" TEXT,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "logo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metadata" TEXT,
    "inviteToken" TEXT,
    "replyLanguage" TEXT,
    "wakaName" TEXT,
    "stripeCustomerId" TEXT,
    "autoTopUpAmountMicros" BIGINT,
    "autoTopUpThresholdMicros" BIGINT,
    "autoTopUpMonthlyLimitMicros" BIGINT,

    CONSTRAINT "organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_grant" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "amountMicros" BIGINT NOT NULL,
    "remainingMicros" BIGINT NOT NULL,
    "expiresAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "stripeInvoiceId" TEXT,

    CONSTRAINT "credit_grant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription" (
    "id" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "referenceId" TEXT NOT NULL,
    "stripeCustomerId" TEXT,
    "stripeSubscriptionId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'incomplete',
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "trialStart" TIMESTAMP(3),
    "trialEnd" TIMESTAMP(3),
    "cancelAtPeriodEnd" BOOLEAN DEFAULT false,
    "cancelAt" TIMESTAMP(3),
    "canceledAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "seats" INTEGER,
    "billingInterval" TEXT,
    "stripeScheduleId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "inviterId" TEXT NOT NULL,

    CONSTRAINT "invitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_binding" (
    "memberId" TEXT NOT NULL,
    "waUserId" TEXT,
    "codeHash" TEXT,
    "codeExpiresAt" TIMESTAMP(3),
    "boundAt" TIMESTAMP(3),
    "teamNumber" TEXT,

    CONSTRAINT "whatsapp_binding_pkey" PRIMARY KEY ("memberId")
);

-- CreateTable
CREATE TABLE "telegram_binding" (
    "memberId" TEXT NOT NULL,
    "telegramUserId" TEXT,
    "codeHash" TEXT,
    "codeExpiresAt" TIMESTAMP(3),
    "boundAt" TIMESTAMP(3),

    CONSTRAINT "telegram_binding_pkey" PRIMARY KEY ("memberId")
);

-- CreateTable
CREATE TABLE "reminder" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdByUserId" TEXT,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "nextRunAt" TIMESTAMP(3),
    "scheduleVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "chatId" TEXT,
    "dayOfMonth" INTEGER,
    "everyMinutes" INTEGER,
    "instruction" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "localStart" TIMESTAMP(0),
    "minuteOfDay" INTEGER,
    "timeZone" TEXT NOT NULL,
    "weekdays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "visibility" TEXT NOT NULL,
    "executionMode" TEXT NOT NULL DEFAULT 'turn',

    CONSTRAINT "reminder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reminder_occurrence" (
    "id" TEXT NOT NULL,
    "reminderId" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "messageId" TEXT,
    "error" TEXT,
    "claimGeneration" INTEGER NOT NULL DEFAULT 0,
    "executedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "trigger" TEXT NOT NULL DEFAULT 'schedule',
    "triggeredByUserId" TEXT,

    CONSTRAINT "reminder_occurrence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "connection" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "accountLabel" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "connectedByUserId" TEXT,
    "connectedAccountId" TEXT,
    "connectionRequestId" TEXT,
    "remoteProjectId" TEXT,
    "providerConfigId" TEXT,
    "startAttemptId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ownerMemberId" TEXT,
    "remoteUserId" TEXT NOT NULL,

    CONSTRAINT "connection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mcp_server" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "headersCiphertext" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "oauthCiphertext" TEXT,

    CONSTRAINT "mcp_server_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "connector_revocation" (
    "id" TEXT NOT NULL,
    "remoteProjectId" TEXT NOT NULL,
    "providerConfigId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "connectedAccountId" TEXT,
    "connectionRequestId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "connector_revocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "chatType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "threadRootId" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "chat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "seq" BIGSERIAL NOT NULL,
    "role" TEXT NOT NULL,
    "parts" JSONB NOT NULL,
    "status" TEXT,
    "error" TEXT,
    "turnId" TEXT NOT NULL,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "model" TEXT,
    "inputTokens" INTEGER,
    "cachedInputTokens" INTEGER,
    "outputTokens" INTEGER,
    "costMicrosUsd" INTEGER,

    CONSTRAINT "message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doc" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdByUserId" TEXT,
    "title" TEXT NOT NULL,
    "visibility" TEXT NOT NULL DEFAULT 'team',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "doc_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doc_version" (
    "id" TEXT NOT NULL,
    "docId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sourceSha256" TEXT NOT NULL,

    CONSTRAINT "doc_version_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_stripeCustomerId_key" ON "user"("stripeCustomerId");

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE INDEX "session_userId_idx" ON "session"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "session_token_key" ON "session"("token");

-- CreateIndex
CREATE INDEX "account_userId_idx" ON "account"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "account_providerId_accountId_key" ON "account"("providerId", "accountId");

-- CreateIndex
CREATE INDEX "verification_identifier_idx" ON "verification"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "organization_inviteToken_key" ON "organization"("inviteToken");

-- CreateIndex
CREATE UNIQUE INDEX "organization_stripeCustomerId_key" ON "organization"("stripeCustomerId");

-- CreateIndex
CREATE UNIQUE INDEX "organization_slug_key" ON "organization"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "credit_grant_stripeInvoiceId_key" ON "credit_grant"("stripeInvoiceId");

-- CreateIndex
CREATE INDEX "credit_grant_organizationId_idx" ON "credit_grant"("organizationId");

-- CreateIndex
CREATE INDEX "subscription_referenceId_idx" ON "subscription"("referenceId");

-- CreateIndex
CREATE INDEX "subscription_stripeSubscriptionId_idx" ON "subscription"("stripeSubscriptionId");

-- CreateIndex
CREATE INDEX "member_organizationId_idx" ON "member"("organizationId");

-- CreateIndex
CREATE INDEX "member_userId_idx" ON "member"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "member_organizationId_userId_key" ON "member"("organizationId", "userId");

-- CreateIndex
CREATE INDEX "invitation_organizationId_idx" ON "invitation"("organizationId");

-- CreateIndex
CREATE INDEX "invitation_email_idx" ON "invitation"("email");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_binding_waUserId_key" ON "whatsapp_binding"("waUserId");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_binding_codeHash_key" ON "whatsapp_binding"("codeHash");

-- CreateIndex
CREATE UNIQUE INDEX "telegram_binding_telegramUserId_key" ON "telegram_binding"("telegramUserId");

-- CreateIndex
CREATE UNIQUE INDEX "telegram_binding_codeHash_key" ON "telegram_binding"("codeHash");

-- CreateIndex
CREATE INDEX "reminder_status_nextRunAt_idx" ON "reminder"("status", "nextRunAt");

-- CreateIndex
CREATE INDEX "reminder_chatId_idx" ON "reminder"("chatId");

-- CreateIndex
CREATE UNIQUE INDEX "reminder_occurrence_messageId_key" ON "reminder_occurrence"("messageId");

-- CreateIndex
CREATE INDEX "reminder_occurrence_status_scheduledAt_idx" ON "reminder_occurrence"("status", "scheduledAt");

-- CreateIndex
CREATE UNIQUE INDEX "reminder_occurrence_reminderId_scheduledAt_key" ON "reminder_occurrence"("reminderId", "scheduledAt");

-- CreateIndex
CREATE UNIQUE INDEX "connection_organizationId_provider_accountLabel_key" ON "connection"("organizationId", "provider", "accountLabel");

-- CreateIndex
CREATE UNIQUE INDEX "mcp_server_organizationId_name_key" ON "mcp_server"("organizationId", "name");

-- CreateIndex
CREATE INDEX "connector_revocation_remoteProjectId_nextAttemptAt_idx" ON "connector_revocation"("remoteProjectId", "nextAttemptAt");

-- CreateIndex
CREATE UNIQUE INDEX "chat_organizationId_platform_channelId_threadRootId_key" ON "chat"("organizationId", "platform", "channelId", "threadRootId");

-- CreateIndex
CREATE UNIQUE INDEX "chat_id_organizationId_key" ON "chat"("id", "organizationId");

-- CreateIndex
CREATE INDEX "message_chatId_seq_idx" ON "message"("chatId", "seq");

-- CreateIndex
CREATE INDEX "message_turnId_seq_idx" ON "message"("turnId", "seq");

-- CreateIndex
CREATE INDEX "message_organizationId_createdAt_idx" ON "message"("organizationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "message_id_chatId_key" ON "message"("id", "chatId");

-- CreateIndex
CREATE INDEX "doc_organizationId_createdAt_id_idx" ON "doc"("organizationId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "doc_createdByUserId_idx" ON "doc"("createdByUserId");

-- CreateIndex
CREATE INDEX "doc_version_createdByUserId_idx" ON "doc_version"("createdByUserId");

-- CreateIndex
CREATE UNIQUE INDEX "doc_version_docId_number_key" ON "doc_version"("docId", "number");

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account" ADD CONSTRAINT "account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_grant" ADD CONSTRAINT "credit_grant_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription" ADD CONSTRAINT "subscription_referenceId_fkey" FOREIGN KEY ("referenceId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member" ADD CONSTRAINT "member_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member" ADD CONSTRAINT "member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_inviterId_fkey" FOREIGN KEY ("inviterId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_binding" ADD CONSTRAINT "whatsapp_binding_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "telegram_binding" ADD CONSTRAINT "telegram_binding_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder" ADD CONSTRAINT "reminder_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder" ADD CONSTRAINT "reminder_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder" ADD CONSTRAINT "reminder_chatId_organizationId_fkey" FOREIGN KEY ("chatId", "organizationId") REFERENCES "chat"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_occurrence" ADD CONSTRAINT "reminder_occurrence_reminderId_fkey" FOREIGN KEY ("reminderId") REFERENCES "reminder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_occurrence" ADD CONSTRAINT "reminder_occurrence_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "message"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_occurrence" ADD CONSTRAINT "reminder_occurrence_triggeredByUserId_fkey" FOREIGN KEY ("triggeredByUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connection" ADD CONSTRAINT "connection_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connection" ADD CONSTRAINT "connection_ownerMemberId_fkey" FOREIGN KEY ("ownerMemberId") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connection" ADD CONSTRAINT "connection_connectedByUserId_fkey" FOREIGN KEY ("connectedByUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mcp_server" ADD CONSTRAINT "mcp_server_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mcp_server" ADD CONSTRAINT "mcp_server_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat" ADD CONSTRAINT "chat_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message" ADD CONSTRAINT "message_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message" ADD CONSTRAINT "message_chatId_organizationId_fkey" FOREIGN KEY ("chatId", "organizationId") REFERENCES "chat"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message" ADD CONSTRAINT "message_turnId_chatId_fkey" FOREIGN KEY ("turnId", "chatId") REFERENCES "message"("id", "chatId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message" ADD CONSTRAINT "message_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doc" ADD CONSTRAINT "doc_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doc" ADD CONSTRAINT "doc_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doc_version" ADD CONSTRAINT "doc_version_docId_fkey" FOREIGN KEY ("docId") REFERENCES "doc"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doc_version" ADD CONSTRAINT "doc_version_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- PostgreSQL objects preserved from the original migration history.

-- Keep the existing index for reminder status lookups.
CREATE INDEX "reminder_organizationId_status_idx" ON "reminder"("organizationId", "status");

-- Reminder schedule, visibility, and execution invariants.
ALTER TABLE "reminder" ADD CONSTRAINT "reminder_status_check"
  CHECK (status IN ('active', 'paused', 'cancelled', 'completed'));
ALTER TABLE "reminder" ADD CONSTRAINT "reminder_schedule_check" CHECK (
  "weekdays" IS NOT NULL AND (
    (kind = 'once' AND "localStart" IS NOT NULL AND "minuteOfDay" IS NULL AND cardinality("weekdays") = 0
      AND "dayOfMonth" IS NULL AND "everyMinutes" IS NULL)
    OR (kind = 'weekly' AND "localStart" IS NULL AND "minuteOfDay" BETWEEN 0 AND 1439
      AND cardinality("weekdays") BETWEEN 1 AND 7 AND "weekdays" <@ ARRAY[1,2,3,4,5,6,7]
      AND "dayOfMonth" IS NULL AND "everyMinutes" IS NULL)
    OR (kind = 'monthly' AND "localStart" IS NULL AND "minuteOfDay" BETWEEN 0 AND 1439 AND cardinality("weekdays") = 0
      AND "dayOfMonth" BETWEEN 1 AND 31 AND "everyMinutes" IS NULL)
    OR (kind = 'interval' AND "localStart" IS NOT NULL AND "minuteOfDay" IS NULL AND cardinality("weekdays") = 0
      AND "dayOfMonth" IS NULL AND "everyMinutes" >= 30)
  )
);
ALTER TABLE "reminder" ADD CONSTRAINT "reminder_visibility_check" CHECK ("visibility" IN ('org', 'personal'));
ALTER TABLE "reminder_occurrence" ADD CONSTRAINT "reminder_occurrence_trigger_check"
  CHECK ("trigger" IN ('schedule', 'manual') AND ("trigger" = 'manual' OR "triggeredByUserId" IS NULL));
ALTER TABLE "reminder" ADD CONSTRAINT "reminder_execution_mode_check"
  CHECK ("executionMode" IN ('turn', 'memory') AND
    ("executionMode" <> 'memory' OR ("chatId" IS NOT NULL AND "visibility" = 'org' AND "createdByUserId" IS NULL)));

CREATE UNIQUE INDEX "reminder_memory_chat_key" ON "reminder" ("chatId") WHERE "executionMode" = 'memory';

-- Message lifecycle, shape, and accounting invariants.
ALTER TABLE "message" ADD CONSTRAINT "message_role_check" CHECK (role IN ('user', 'assistant'));
ALTER TABLE "message" ADD CONSTRAINT "message_status_check"
  CHECK (status IS NULL OR status IN ('running', 'done', 'failed', 'unknown'));
ALTER TABLE "message" ADD CONSTRAINT "message_shape_check" CHECK (
  (role = 'user' AND status IS NULL AND error IS NULL)
  OR (role = 'assistant' AND status IS NOT NULL AND id <> "turnId")
);
CREATE UNIQUE INDEX "message_one_running_segment_per_chat" ON "message" ("chatId") WHERE status = 'running';
ALTER TABLE "message" ADD CONSTRAINT "message_finished_check"
  CHECK ("finishedAt" IS NULL OR (role = 'assistant' AND status IN ('done', 'failed')));
ALTER TABLE "message" ADD CONSTRAINT "message_usage_check" CHECK (
  ("model" IS NULL AND "inputTokens" IS NULL AND "cachedInputTokens" IS NULL AND "outputTokens" IS NULL)
  OR (
    role = 'assistant' AND "model" IS NOT NULL
    AND "inputTokens" >= 0 AND "cachedInputTokens" >= 0 AND "outputTokens" >= 0
  )
);
ALTER TABLE "message" ADD CONSTRAINT "message_cost_check"
  CHECK ("costMicrosUsd" IS NULL OR (role = 'assistant' AND "costMicrosUsd" >= 0));

-- Billing settings and credit grant invariants.
ALTER TABLE "organization"
    ADD CONSTRAINT "organization_auto_top_up_check" CHECK (
        ("autoTopUpAmountMicros" IS NULL AND "autoTopUpThresholdMicros" IS NULL AND "autoTopUpMonthlyLimitMicros" IS NULL)
        OR (
            "autoTopUpAmountMicros" IS NOT NULL AND "autoTopUpThresholdMicros" IS NOT NULL AND "autoTopUpMonthlyLimitMicros" IS NOT NULL
            AND "autoTopUpAmountMicros" > 0 AND "autoTopUpThresholdMicros" >= 0 AND "autoTopUpMonthlyLimitMicros" > 0
        )
    );
ALTER TABLE "credit_grant" ADD CONSTRAINT "credit_grant_source_check" CHECK ("source" IN ('starter', 'manual', 'subscription', 'top_up', 'auto_top_up'));
ALTER TABLE "credit_grant" ADD CONSTRAINT "credit_grant_amount_check" CHECK ("amountMicros" > 0);
ALTER TABLE "credit_grant" ADD CONSTRAINT "credit_grant_remaining_check" CHECK ("remainingMicros" >= 0 AND "remainingMicros" <= "amountMicros");
ALTER TABLE "credit_grant" ADD CONSTRAINT "credit_grant_subscription_check" CHECK (
        "source" <> 'subscription' OR ("stripeInvoiceId" IS NOT NULL AND "expiresAt" IS NOT NULL)
    );
ALTER TABLE "credit_grant" ADD CONSTRAINT "credit_grant_top_up_check" CHECK (
        "source" NOT IN ('top_up', 'auto_top_up') OR ("stripeInvoiceId" IS NOT NULL AND "expiresAt" IS NULL)
    );
CREATE UNIQUE INDEX "credit_grant_one_starter_per_org" ON "credit_grant"("organizationId") WHERE "source" = 'starter';

-- Document version bounds and visibility.
ALTER TABLE "doc" ADD CONSTRAINT "doc_visibility_check" CHECK (visibility IN ('team', 'public'));
ALTER TABLE "doc_version" ADD CONSTRAINT "doc_version_number_check" CHECK (number > 0);
ALTER TABLE "doc_version" ADD CONSTRAINT "doc_version_size_check" CHECK (size > 0 AND size <= 20971520);

-- An MCP server has at most one authentication method.
ALTER TABLE "mcp_server" ADD CONSTRAINT "mcp_server_one_auth_check" CHECK ("headersCiphertext" IS NULL OR "oauthCiphertext" IS NULL);

-- A channel binding holds a pending code, a linked account, or both.
ALTER TABLE "telegram_binding" ADD CONSTRAINT "telegram_binding_state_check" CHECK ("telegramUserId" IS NOT NULL OR "codeHash" IS NOT NULL);
ALTER TABLE "telegram_binding" ADD CONSTRAINT "telegram_binding_code_check" CHECK (("codeHash" IS NULL) = ("codeExpiresAt" IS NULL));
ALTER TABLE "telegram_binding" ADD CONSTRAINT "telegram_binding_linked_check" CHECK (("telegramUserId" IS NULL) = ("boundAt" IS NULL));
ALTER TABLE "whatsapp_binding" ADD CONSTRAINT "whatsapp_binding_state_check"
  CHECK ("waUserId" IS NOT NULL OR "codeHash" IS NOT NULL);
ALTER TABLE "whatsapp_binding" ADD CONSTRAINT "whatsapp_binding_code_check"
  CHECK (("codeHash" IS NULL) = ("codeExpiresAt" IS NULL));
ALTER TABLE "whatsapp_binding" ADD CONSTRAINT "whatsapp_binding_linked_check"
  CHECK (("waUserId" IS NULL) = ("boundAt" IS NULL));

-- Chat SDK state tables and expiration indexes.
CREATE TABLE IF NOT EXISTS chat_state_subscriptions (
  key_prefix text NOT NULL,
  thread_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (key_prefix, thread_id)
);

CREATE TABLE IF NOT EXISTS chat_state_locks (
  key_prefix text NOT NULL,
  thread_id text NOT NULL,
  token text NOT NULL,
  expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (key_prefix, thread_id)
);

CREATE TABLE IF NOT EXISTS chat_state_cache (
  key_prefix text NOT NULL,
  cache_key text NOT NULL,
  value text NOT NULL,
  expires_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (key_prefix, cache_key)
);

CREATE INDEX IF NOT EXISTS chat_state_locks_expires_idx
  ON chat_state_locks (expires_at);

CREATE INDEX IF NOT EXISTS chat_state_cache_expires_idx
  ON chat_state_cache (expires_at);

CREATE TABLE IF NOT EXISTS chat_state_lists (
  key_prefix text NOT NULL,
  list_key text NOT NULL,
  seq bigserial NOT NULL,
  value text NOT NULL,
  expires_at timestamptz,
  PRIMARY KEY (key_prefix, list_key, seq)
);

CREATE INDEX IF NOT EXISTS chat_state_lists_expires_idx
  ON chat_state_lists (expires_at);

CREATE TABLE IF NOT EXISTS chat_state_queues (
  key_prefix text NOT NULL,
  thread_id text NOT NULL,
  seq bigserial NOT NULL,
  value text NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (key_prefix, thread_id, seq)
);

CREATE INDEX IF NOT EXISTS chat_state_queues_expires_idx
  ON chat_state_queues (expires_at);

-- Remove expired history before appending so a new message cannot revive old history.
CREATE OR REPLACE FUNCTION chat_state_lists_drop_expired() RETURNS trigger AS $$
BEGIN
  DELETE FROM chat_state_lists WHERE expires_at IS NOT NULL AND expires_at <= now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER chat_state_lists_drop_expired
  BEFORE INSERT ON chat_state_lists
  FOR EACH ROW EXECUTE FUNCTION chat_state_lists_drop_expired();

-- Purge WhatsApp history on unlink or reassignment, including cascaded deletes.
CREATE OR REPLACE FUNCTION whatsapp_binding_purge_thread_history() RETURNS trigger AS $$
BEGIN
  IF OLD."waUserId" IS NOT NULL AND (TG_OP = 'DELETE' OR NEW."waUserId" IS DISTINCT FROM OLD."waUserId") THEN
    DELETE FROM chat_state_lists
    WHERE key_prefix LIKE 'whatsapp:%'
      AND list_key = 'msg-history:' || key_prefix || ':' || OLD."waUserId";
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER whatsapp_binding_purge_thread_history
  AFTER UPDATE OF "waUserId" OR DELETE ON "whatsapp_binding"
  FOR EACH ROW EXECUTE FUNCTION whatsapp_binding_purge_thread_history();

-- Enforce connection ownership and queue revocation of replaced or removed authorizations.
CREATE OR REPLACE FUNCTION check_connection_owner() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (
    NEW."organizationId" IS DISTINCT FROM OLD."organizationId" OR
    NEW."remoteUserId" IS DISTINCT FROM OLD."remoteUserId"
  ) THEN
    RAISE EXCEPTION 'connection organization and authorization subject are immutable' USING ERRCODE = '23514';
  END IF;
  IF (TG_OP = 'INSERT' OR NEW."ownerMemberId" IS DISTINCT FROM OLD."ownerMemberId")
     AND NEW."ownerMemberId" IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM "member" WHERE "id" = NEW."ownerMemberId" AND "organizationId" = NEW."organizationId"
     ) THEN
    RAISE EXCEPTION 'connection owner must belong to its organization' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION enqueue_connector_revocation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."remoteProjectId" IS NOT NULL AND OLD."providerConfigId" IS NOT NULL AND
    (OLD."connectedAccountId" IS NOT NULL OR OLD."connectionRequestId" IS NOT NULL) THEN
    IF TG_OP = 'DELETE' OR
       (OLD."connectedAccountId" IS NOT NULL AND OLD."connectedAccountId" IS DISTINCT FROM NEW."connectedAccountId") OR
       (OLD."connectedAccountId" IS NULL AND OLD."connectionRequestId" IS DISTINCT FROM NEW."connectionRequestId") THEN
      INSERT INTO "connector_revocation" ("id", "remoteProjectId", "providerConfigId", "userId", "connectedAccountId", "connectionRequestId", "createdAt")
      VALUES (gen_random_uuid()::text, OLD."remoteProjectId", OLD."providerConfigId", OLD."remoteUserId", OLD."connectedAccountId", OLD."connectionRequestId", now());
    END IF;
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER connection_owner_check BEFORE INSERT OR UPDATE ON "connection" FOR EACH ROW EXECUTE FUNCTION check_connection_owner();
CREATE TRIGGER connection_revoke AFTER DELETE OR UPDATE ON "connection" FOR EACH ROW EXECUTE FUNCTION enqueue_connector_revocation();

--> statement-breakpoint
-- CreateTable
CREATE TABLE "whatsapp_login" (
    "tokenHash" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "waUserId" TEXT,
    "profileName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_login_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_login_codeHash_key" ON "whatsapp_login"("codeHash");

-- CreateIndex
CREATE INDEX "whatsapp_login_expiresAt_idx" ON "whatsapp_login"("expiresAt");

--> statement-breakpoint
-- CreateTable
CREATE TABLE "slack_connection" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "slackTeamId" TEXT NOT NULL,
    "slackTeamName" TEXT NOT NULL,
    "appId" TEXT NOT NULL,
    "botUserId" TEXT NOT NULL,
    "botTokenSealed" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "slack_connection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "slack_connection_organizationId_key" ON "slack_connection"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "slack_connection_slackTeamId_key" ON "slack_connection"("slackTeamId");

-- AddForeignKey
ALTER TABLE "slack_connection" ADD CONSTRAINT "slack_connection_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "slack_connection" ADD CONSTRAINT "slack_connection_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

--> statement-breakpoint
-- AlterTable
ALTER TABLE "organization" ADD COLUMN "timeZone" TEXT;

-- Backfill existing teams from the time zone of their earliest admin (the creator); NULL when that admin has none.
UPDATE "organization" AS o
SET "timeZone" = owner."timeZone"
FROM (
    SELECT DISTINCT ON (m."organizationId") m."organizationId", u."timeZone"
    FROM "member" AS m
    JOIN "user" AS u ON u."id" = m."userId"
    WHERE m."role" = 'admin'
    ORDER BY m."organizationId", m."createdAt" ASC, m."id" ASC
) AS owner
WHERE owner."organizationId" = o."id" AND owner."timeZone" IS NOT NULL;
