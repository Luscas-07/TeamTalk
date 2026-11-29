"use client";
import { Button } from "./Button";
import { Modal } from "./Modal";
import { useT } from "../providers/PreferencesProvider";

/** Confirmação obrigatória antes de operações destrutivas ou sensíveis. */
export function ConfirmDialog({
  open, title, body, confirmLabel, tone = "danger", loading, onConfirm, onCancel,
}: {
  open: boolean;
  title: string;
  body: React.ReactNode;
  confirmLabel: string;
  tone?: "danger" | "primary";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  return (
    <Modal
      open={open}
      onClose={loading ? () => undefined : onCancel}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={loading}>{t.common.cancel}</Button>
          <Button variant={tone === "danger" ? "danger" : "primary"} loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
        </>
      }
    >
      <div className="text-[15px] leading-relaxed text-muted">{body}</div>
    </Modal>
  );
}
