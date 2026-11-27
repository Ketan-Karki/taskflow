import { X } from "lucide-react";
import { useCallback, useEffect, useId, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";

import { Button } from "./ui";

export interface ModalHandle {
  /** Plays the exit animation, then calls onClose. */
  close: () => void;
}

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  size?: "md" | "sm";
  handle?: Ref<ModalHandle>;
}

const EXIT_MS = 150;

export function Modal({ title, onClose, children, size = "md", handle }: ModalProps) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      closeRef.current();
      return;
    }
    setClosing(true);
    window.setTimeout(() => closeRef.current(), EXIT_MS);
  }, []);
  useImperativeHandle(handle, () => ({ close: requestClose }), [requestClose]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>("input, textarea, select, button:not([data-close])");
    first?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && requestClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus();
    };
  }, [requestClose]);

  return createPortal(
    <div
      className="modal-backdrop"
      data-closing={closing || undefined}
      onMouseDown={(e) => e.target === e.currentTarget && requestClose()}
    >
      <div ref={ref} className={`modal ${size === "sm" ? "modal-sm" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="modal-head">
          <h2 id={titleId} className="title3">
            {title}
          </h2>
          <button className="icon-btn" onClick={requestClose} aria-label="Close" data-close>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
  loading,
}: {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  loading?: boolean;
}) {
  const modal = useRef<ModalHandle>(null);
  return (
    <Modal title={title} onClose={onClose} size="sm" handle={modal}>
      <p className="secondary" style={{ margin: 0 }}>
        {message}
      </p>
      <div className="modal-actions">
        <Button variant="secondary" onClick={() => modal.current?.close()}>
          Cancel
        </Button>
        <Button variant="destructive" onClick={onConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
