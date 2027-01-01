import { type ChangeEvent, type CSSProperties, type FormEvent, useId, useState } from "react";
import { errorText } from "../lib/error-text";
import { Phrases } from "./Phrases";

interface FormDialogProps {
  title: string;
  label: string;
  submitText: string;
  initialValue?: string;
  /** Asks for a code of this many letters, with a box for each. */
  boxes?: number;
  /** Throw to keep the dialog open and show the error. */
  onSubmit: (value: string) => Promise<void>;
  /** Omit when the player cannot continue without answering. */
  onCancel?: () => void;
}

/** Closing it before it leaves the page gives the focus back to the button that opened it. */
export function showDialog(dialog: HTMLDialogElement) {
  dialog.showModal();
  return () => dialog.close();
}

/** A form on paper that asks for one line of text, filled in with a pen. */
export function FormDialog({
  title,
  label,
  submitText,
  initialValue = "",
  boxes,
  onSubmit,
  onCancel,
}: FormDialogProps) {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const id = useId();

  function write({ target }: ChangeEvent<HTMLInputElement>) {
    // A copied code may come with spaces or dashes, which have no box.
    setValue(boxes ? target.value.replace(/[\s-]/g, "").toUpperCase().slice(0, boxes) : target.value);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit(value.trim());
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  }

  const input = (
    <input
      value={value}
      onChange={write}
      required
      autoFocus
      autoComplete="off"
      autoCapitalize={boxes ? "characters" : undefined}
      spellCheck={false}
      aria-invalid={error !== undefined}
      aria-describedby={error ? `${id}-error` : undefined}
      className={boxes ? "form-code" : "form-line"}
    />
  );

  return (
    <dialog
      ref={showDialog}
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        event.preventDefault();
        onCancel?.();
      }}
      className="form paper"
    >
      <form onSubmit={submit}>
        <h2 id={`${id}-title`} className="form-title">
          {title}
        </h2>
        <label className="form-label">
          <Phrases text={label} />
          {boxes ? (
            <span className="form-boxes" style={{ "--boxes": boxes } as CSSProperties}>
              {Array.from({ length: boxes }, (_, i) => (
                <span key={i} aria-hidden data-next={i === value.length || undefined} className="form-box">
                  {value[i]}
                </span>
              ))}
              {input}
            </span>
          ) : (
            input
          )}
        </label>
        {error && (
          <p id={`${id}-error`} role="alert" className="form-error">
            <Phrases text={error} />
          </p>
        )}
        <div className="form-actions">
          {onCancel && (
            <button type="button" onClick={onCancel} className="form-cancel">
              ยกเลิก
            </button>
          )}
          <button type="submit" disabled={busy} className="stamp">
            <span className="stamp-ink">{submitText}</span>
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function NameDialog(props: Pick<FormDialogProps, "initialValue" | "onSubmit" | "onCancel">) {
  return (
    <FormDialog title="ตั้งชื่อผู้เล่น" label={"ชื่อที่เพื่อนจะเห็น (ไม่เกิน\u00a016\u00a0ตัวอักษร)"} submitText="ตกลง" {...props} />
  );
}
