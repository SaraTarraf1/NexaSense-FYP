import { useEffect, useId, useRef } from "react";
import "./ActionDialog.css";

export default function ActionDialog({
  title, description, confirmLabel, dismissLabel = "Cancel", tone = "primary",
  fieldLabel, busy = false, error, onDismiss, onConfirm,
}) {
  const dialog = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const element = dialog.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    element.showModal();
    element.querySelector("[data-initial-focus]").focus();
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  function submit(event) {
    event.preventDefault();
    if (busy) return;
    const reason = fieldLabel ? new FormData(event.currentTarget).get("reason").trim() : undefined;
    onConfirm(reason);
  }

  return (
    <dialog
      ref={dialog}
      className={`action-dialog action-dialog--${tone}`}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onDismiss();
      }}
    >
      <form onSubmit={submit}>
        <div className="action-dialog-content">
          <h2 id={titleId}>{title}</h2>
          <p id={descriptionId}>{description}</p>
          {fieldLabel && (
            <label className="action-dialog-field">
              {fieldLabel}
              <textarea name="reason" rows={3} maxLength={1000} disabled={busy} data-initial-focus />
            </label>
          )}
          {error && <p className="action-dialog-error" role="alert">{error}</p>}
        </div>
        <div className="action-dialog-footer">
          <button
            type="button"
            className="action-dialog-dismiss"
            data-initial-focus={fieldLabel ? undefined : ""}
            disabled={busy}
            onClick={onDismiss}
          >
            {dismissLabel}
          </button>
          <button type="submit" className="action-dialog-confirm" disabled={busy}>{confirmLabel}</button>
        </div>
      </form>
    </dialog>
  );
}
