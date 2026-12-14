import { whatsappCurrentNumber } from "./whatsapp";

export type WhatsappSettings = {
  phoneNumberId: string;
  displayNumber: string;
  accessToken: string;
  appSecret: string;
  verifyToken: string;
  scheduledTemplate?: string;
};

/** WhatsApp is available only when the deployment supplies the full Cloud API configuration. */
export function readWhatsappSettings(env: NodeJS.ProcessEnv = process.env): WhatsappSettings | null {
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const displayNumber = whatsappCurrentNumber(env);
  const accessToken = env.WHATSAPP_ACCESS_TOKEN?.trim();
  const appSecret = env.WHATSAPP_APP_SECRET?.trim();
  const verifyToken = env.WHATSAPP_VERIFY_TOKEN?.trim();
  if (!phoneNumberId || !displayNumber || !accessToken || !appSecret || !verifyToken) return null;
  const scheduledTemplate = env.WHATSAPP_SCHEDULED_TEMPLATE?.trim();
  return { phoneNumberId, displayNumber, accessToken, appSecret, verifyToken, ...(scheduledTemplate && { scheduledTemplate }) };
}
