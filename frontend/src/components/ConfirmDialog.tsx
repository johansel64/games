import { AlertCircle } from 'lucide-react';
import { Modal } from './Modal';
import { Spinner } from './Spinner';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancelar',
  loading = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onClose} locked={loading} maxWidth="max-w-md" title={title}>
      <div className="flex items-start gap-3 rounded-2xl bg-cream px-4 py-3.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-coral-soft text-coral-dark">
          <AlertCircle className="size-5" aria-hidden />
        </span>
        <p className="text-[15px] font-semibold leading-relaxed text-ink/80">{message}</p>
      </div>
      <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row">
        <button type="button" onClick={onClose} disabled={loading} className="btn btn-white btn-lg sm:flex-1">
          {cancelLabel}
        </button>
        <button type="button" onClick={onConfirm} disabled={loading} className="btn btn-primary btn-lg sm:flex-1">
          {loading && <Spinner className="size-5" />}
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
