import { Trash2 } from "lucide-react";
import Modal from "./Modal.jsx";
import { Spinner } from "./FormControls.jsx";

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  children,
  confirmLabel = "Delete",
  loading = false,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm:max-w-md"
      disableClose={loading}
      footer={
        <>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={loading}
            autoFocus
          >
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={loading}>
            {loading ? <Spinner size={15} /> : <Trash2 size={15} />}
            {loading ? "Deleting..." : confirmLabel}
          </button>
        </>
      }
    >
      <div className="leading-relaxed text-slate-600">{children}</div>
    </Modal>
  );
}
