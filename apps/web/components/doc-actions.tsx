"use client";

import { useState } from "react";
import { Check, Copy, Loader2 } from "lucide-react";

import { useDocsText } from "@/components/docs-ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { docsErrorText, docsRequest } from "@/lib/docs-client";

/** Same solid destructive confirm as removing a member. */
const DESTRUCTIVE_ACTION = "bg-destructive text-destructive-foreground [background-image:none] hover:bg-destructive/90";

/**
 * Copyable chat instruction with the permanent doc ID; editing stays in the owning team's chat. Mounted per opening,
 * like DocManageDialog, so copy feedback starts fresh each time.
 */
export function DocEditInstructionDialog({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  const { locale, tr } = useDocsText();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  const label = tr("Edit with Agent", "让 Waka 修改", "Editar com a Waka");
  const value = locale === "zh"
    ? `请修改文档「${title}」（docId: ${id}）。先读取最新版本到工作区，在本地修改文件，然后基于读取的版本发布。我的修改要求：`
    : locale === "pt-BR"
      ? `Edite “${title}” (docId: ${id}). Leia a versão mais recente no espaço de trabalho, edite o arquivo local e publique com base na versão lida. Minhas alterações: `
    : `Edit “${title}” (docId: ${id}). Read the latest version into the workspace, edit the local file, then publish based on the version read. My requested changes: `;

  async function copy() {
    setError(false);
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setCopied(false);
      setError(true);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader className="pr-8">
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>
            {tr("Copy into this team's Waka chat and add your requested changes.", "复制到该团队的 Waka 聊天中，并补充修改要求。", "Copie para a conversa desta equipe com a Waka e acrescente as alterações desejadas.")}
          </DialogDescription>
        </DialogHeader>
        <Textarea
          aria-label={tr("Edit instruction", "修改指令", "Instrução de edição")}
          readOnly
          rows={5}
          value={value}
          onFocus={(event) => event.target.select()}
          className="resize-none bg-muted/50 text-[13px] leading-relaxed"
        />
        {error ? (
          <p role="alert" className="text-[13px] text-destructive">
            {tr("Copy failed. Select the text and copy manually.", "复制失败，请选中文本手动复制。", "Não foi possível copiar. Selecione o texto e copie manualmente.")}
          </p>
        ) : null}
        <DialogFooter>
          <Button onClick={() => void copy()}>
            {copied ? <Check /> : <Copy />}
            {copied ? tr("Copied", "已复制", "Copiado") : tr("Copy instruction", "复制指令", "Copiar instrução")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Rename (form dialog), restore and delete (confirmations, like removing a member). Mounted per action, so a
 * canceled rename starts from the saved title next time; failures keep the dialog and its input.
 */
export function DocManageDialog({
  doc,
  action,
  onClose,
  onSaved,
}: {
  doc: { id: string; title: string; organizationId: string; visibility?: "team" | "public"; currentVersion?: number; version?: { number: number } | null };
  action: "rename" | "delete" | "restore";
  onClose: () => void;
  onSaved: () => void;
}) {
  const { locale, tr } = useDocsText();
  const [title, setTitle] = useState(doc.title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const version = doc.version?.number;

  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    const base = `/api/orgs/${doc.organizationId}/docs/${doc.id}`;
    try {
      if (action === "restore") {
        await docsRequest(`${base}/restore`, {
          method: "POST",
          body: JSON.stringify({ version, expectedVersion: doc.currentVersion, confirmRestore: true }),
        });
      } else {
        await docsRequest(base, {
          method: action === "delete" ? "DELETE" : "PATCH",
          ...(action === "rename" ? { body: JSON.stringify({ title: title.trim() }) } : {}),
        });
      }
      onSaved();
    } catch (failure) {
      setError(docsErrorText(failure, locale));
    } finally {
      setBusy(false);
    }
  }

  const errorLine = error ? (
    <p role="alert" className="text-[13px] text-destructive">
      {error}
    </p>
  ) : null;

  if (action === "rename") {
    const inputId = `doc-title-${doc.id}`;
    return (
      <Dialog open onOpenChange={(open) => (!open && !busy ? onClose() : undefined)}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader className="pr-8">
            <DialogTitle>{tr("Rename doc", "修改标题", "Renomear documento")}</DialogTitle>
            <DialogDescription>{tr("The link stays the same.", "修改标题不会改变链接。", "O link permanece o mesmo.")}</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (title.trim()) void save();
            }}
          >
            <div className="space-y-2">
              <label htmlFor={inputId} className="text-[13px] font-medium text-foreground">
                {tr("Title", "标题", "Título")}
              </label>
              <Input
                id={inputId}
                autoFocus
                maxLength={200}
                value={title}
                aria-invalid={error ? true : undefined}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            {errorLine}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
                {tr("Cancel", "取消", "Cancelar")}
              </Button>
              <Button type="submit" disabled={busy || !title.trim()}>
                {busy ? <Loader2 className="animate-spin" /> : null}
                {busy ? tr("Saving…", "正在保存…", "Salvando…") : tr("Save", "保存", "Salvar")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    );
  }

  const restore = action === "restore";
  const publicNote = doc.visibility === "public";
  return (
    <AlertDialog open onOpenChange={(open) => (!open && !busy ? onClose() : undefined)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {restore ? tr(`Restore v${version}?`, `恢复 v${version}？`, `Restaurar v${version}?`) : tr(`Delete “${doc.title}”?`, `删除「${doc.title}」？`, `Excluir “${doc.title}”?`)}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {restore
              ? tr(
                  `Restore v${version} as a new version. All history is kept.${publicNote ? " The restored content becomes public immediately." : ""}`,
                  `将 v${version} 恢复为新版本，保留全部历史。${publicNote ? "恢复的内容将立即公开。" : ""}`, `Restaurar v${version} como uma nova versão. Todo o histórico será mantido.${publicNote ? " O conteúdo restaurado se tornará público imediatamente." : ""}`,
                )
              : tr("The link stops working immediately. All versions will be deleted. This cannot be undone.", "链接将立即失效，所有版本都会删除，此操作无法撤销。", "O link deixará de funcionar imediatamente. Todas as versões serão excluídas. Esta ação não pode ser desfeita.")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {errorLine}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{tr("Cancel", "取消", "Cancelar")}</AlertDialogCancel>
          <AlertDialogAction disabled={busy} className={restore ? undefined : DESTRUCTIVE_ACTION} onClick={() => void save()}>
            {busy ? <Loader2 className="animate-spin" /> : null}
            {busy ? tr("Saving…", "正在保存…", "Salvando…") : restore ? tr("Restore", "恢复", "Restaurar") : tr("Delete", "删除", "Excluir")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
