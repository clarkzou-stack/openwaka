import { emailSenderFromEnv, escapeHtml, hasResendKey, type EmailMessage, type EmailSender } from "../email";
import type { Locale } from "../locale";
import { isPlaceholderEmail } from "./placeholder-email";

type DeletionCodeEmailInput = {
  email: string;
  code: string;
  minutes: number;
  locale: Locale;
  scope: "account" | "org";
  orgName?: string;
};

type Deps = {
  sender: EmailSender | null;
  log: (line: string) => void;
};

/**
 * Send a 6-digit deletion confirmation code by email, or log it outside production when Resend is unconfigured.
 * Keep email addresses and codes out of production logs.
 */
export async function sendDeletionCodeEmail(
  input: DeletionCodeEmailInput,
  deps?: Partial<Deps>,
): Promise<"sent" | "logged" | "skipped" | "failed"> {
  if (isPlaceholderEmail(input.email)) return "skipped";
  const sender = deps && "sender" in deps ? (deps.sender ?? null) : await emailSenderFromEnv();
  const log = deps?.log ?? ((line: string) => console.info(line));
  if (!sender) {
    if (process.env.NODE_ENV !== "production" && !hasResendKey()) {
      log(`[dev] deletion code (${input.scope}) for ${input.email}: ${input.code}`);
      return "logged";
    }
    log("deletion code email skipped reason=email_not_configured");
    return "skipped";
  }
  try {
    await sender(deletionCodeEmail(input));
    log("deletion code email sent");
    return "sent";
  } catch (error) {
    log(`deletion code email failed reason=${error instanceof Error ? error.message : "unknown"}`);
    return "failed";
  }
}

/** Write the deletion verification email in the requested locale with the code first in the subject. */
function deletionCodeEmail(input: DeletionCodeEmailInput): EmailMessage {
  const zh = input.locale === "zh";
  const pt = input.locale === "pt-BR";
  const isOrg = input.scope === "org";
  const teamName = input.orgName?.trim() || "";

  const subject = zh
    ? `${input.code} 是你的 Waka ${isOrg ? "删除团队" : "删除账号"}验证码`
    : pt
      ? `${input.code} é seu código para excluir ${isOrg ? "a equipe" : "sua conta"} na Waka`
      : `${input.code} is your Waka ${isOrg ? "team deletion" : "account deletion"} code`;

  const actionText = zh
    ? (isOrg ? `永久删除团队「${teamName}」` : "永久删除你的 Waka 账号")
    : pt
      ? (isOrg ? `excluir permanentemente a equipe "${teamName}"` : "excluir permanentemente sua conta Waka")
      : (isOrg ? `permanently delete the team "${teamName}"` : "permanently delete your Waka account");

  const intro = zh
    ? `你正在请求${actionText}。请在 ${input.minutes} 分钟内输入以下验证码完成确认：`
    : pt
      ? `Você solicitou ${actionText}. Digite o código abaixo em até ${input.minutes} minutos para confirmar:`
      : `You requested to ${actionText}. Enter the code below within ${input.minutes} minutes to confirm:`;

  const ignore = zh
    ? "如果不是你本人操作，请忽略这封邮件，你的数据不会被删除。"
    : pt
      ? "Se você não solicitou isso, ignore este e-mail — seus dados não serão excluídos."
      : "If you did not request this, ignore this email — your data will not be deleted.";

  const text = [
    zh
      ? `你正在请求${actionText}。验证码是 ${input.code}，${input.minutes} 分钟内有效。`
      : pt
        ? `Você solicitou ${actionText}. Seu código é ${input.code} e expira em ${input.minutes} minutos.`
        : `You requested to ${actionText}. Your code is ${input.code} and expires in ${input.minutes} minutes.`,
    ignore,
  ].join("\n");

  const h = escapeHtml;
  const html = [
    `<p>${h(intro)}</p>`,
    `<p style="font-size:28px;font-weight:600;letter-spacing:6px">${h(input.code)}</p>`,
    `<p>${h(ignore)}</p>`,
  ].join("\n");

  return { to: input.email, subject, text, html };
}
