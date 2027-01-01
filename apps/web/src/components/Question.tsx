import { type ReactNode, useId, useState } from "react";
import { errorText } from "../lib/error-text";
import { showDialog } from "./FormDialog";
import { Phrases } from "./Phrases";

interface QuestionProps {
  title: string;
  yes: string;
  no: string;
  /** Something is lost with a yes, so its stamp is red. */
  isGrave?: boolean;
  /** Throw to keep the question open and show the error. */
  onYes: () => Promise<void>;
  onNo: () => void;
  children: ReactNode;
}

/** A question on paper that has to be answered before anything else. The no comes first, and has the focus at the beginning. */
export function Question({ title, yes, no, isGrave, onYes, onNo, children }: QuestionProps) {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const id = useId();

  async function agree() {
    setBusy(true);
    setError(undefined);
    try {
      await onYes();
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={showDialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onNo();
      }}
      className="form paper question"
    >
      <h2 id={`${id}-title`} className="form-title">
        {title}
      </h2>
      <div id={`${id}-text`} className="question-text">
        {children}
      </div>
      {error && (
        <p role="alert" className="form-error">
          <Phrases text={error} />
        </p>
      )}
      <div className="form-actions">
        <button type="button" disabled={busy} onClick={onNo} className="form-cancel">
          {no}
        </button>
        <button type="button" disabled={busy} onClick={agree} className={`stamp ${isGrave ? "stamp-grave" : ""}`}>
          <span className="stamp-ink">{yes}</span>
        </button>
      </div>
    </dialog>
  );
}
