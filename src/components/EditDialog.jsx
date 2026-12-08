import { useEffect, useId, useRef } from 'react';
import ErrorMessage from './ErrorMessage';

export default function EditDialog({ title, busy, error, onClose, returnFocus, children }) {
  const dialog = useRef(null);
  const changed = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    const opener = returnFocus || document.activeElement;
    const fallback = element.closest('section')?.querySelector('input[type="search"]');
    element.showModal();
    element
      .querySelector('input:not([disabled]), select:not([disabled]), textarea:not([disabled])')
      ?.focus();
    function warnOnUnload(event) {
      if (!changed.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', warnOnUnload);
    return () => {
      window.removeEventListener('beforeunload', warnOnUnload);
      element.close();
      if (opener instanceof HTMLElement && opener.isConnected && !opener.matches(':disabled'))
        opener.focus();
      else fallback?.focus();
    };
  }, [returnFocus]);

  function requestClose() {
    if (busy || (changed.current && !window.confirm('Discard unsaved changes?'))) return;
    onClose();
  }

  return (
    <dialog
      ref={dialog}
      className="panel edit-dialog"
      aria-labelledby={titleId}
      onChangeCapture={() => {
        changed.current = true;
      }}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
    >
      <div className="section-heading">
        <h3 id={titleId}>{title}</h3>
        <button type="button" className="secondary" disabled={busy} onClick={requestClose}>
          Close
        </button>
      </div>
      <ErrorMessage>{error}</ErrorMessage>
      <fieldset className="edit-fields" disabled={busy}>
        {children(requestClose)}
      </fieldset>
    </dialog>
  );
}
