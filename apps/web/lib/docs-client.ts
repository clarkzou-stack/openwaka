import type { Locale } from "@/lib/locale";

export class DocsRequestError extends Error {
  constructor(readonly status: number, code: string) { super(code); }
}
export async function docsRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store", headers: { "content-type": "application/json", ...init?.headers } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new DocsRequestError(response.status, body.error ?? "doc_unavailable");
  return body as T;
}
export function docsErrorText(error: unknown, locale: Locale, operation: "read" | "write" = "write") {
  const zh = locale === "zh";
  const pt = locale === "pt-BR";
  if (error instanceof DocsRequestError) {
    if (error.status === 409) return zh ? "文档已有新版本。请关闭弹窗，查看最新版本后再恢复。" : pt ? "Já existe uma versão mais recente. Feche esta janela e confira a versão mais recente antes de restaurar." : "A newer version exists. Close this dialog and view the latest version before restoring.";
    if ([401, 403, 404].includes(error.status)) return zh ? "文档不存在或权限已变更，请确认登录账号及团队。" : pt ? "O documento está indisponível ou o acesso mudou. Verifique sua conta e equipe." : "The doc is unavailable or access changed. Check your account and team.";
    if (error.status === 400) return zh ? "内容不符合要求，请检查后重试。" : pt ? "Verifique os dados informados e tente novamente." : "Check the entered values and try again.";
    if (error.status === 410) return zh ? "此版本文件暂时不可用，请重试或选择其他版本。" : pt ? "O arquivo desta versão está indisponível. Tente novamente ou escolha outra versão." : "This version's file is unavailable. Retry or choose another version.";
    return zh ? "服务暂时不可用，请稍后重试。" : pt ? "Serviço indisponível. Tente novamente." : "Service unavailable. Please retry.";
  }
  if (operation === "read") return zh ? "无法检查文档更新，请检查连接后重试。" : pt ? "Não foi possível verificar atualizações do documento. Confira sua conexão e tente novamente." : "Could not check for document updates. Check your connection and retry.";
  return zh ? "网络连接失败，操作结果未确认。请检查连接后重试。" : pt ? "Falha na conexão; o resultado não foi confirmado. Confira sua conexão e tente novamente." : "Connection failed; the result is unconfirmed. Check your connection and retry.";
}
export type DocRow = { id: string; title: string; createdByUserId: string | null; creatorName: string | null; visibility: "team" | "public"; createdAt: string; canManage: boolean; version: { number: number; createdAt: string } | null };
