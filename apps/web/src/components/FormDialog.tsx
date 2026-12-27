import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { errorText } from "../lib/error-text";

interface FormDialogProps {
  title: string;
  label: string;
  submitText: string;
  initialValue?: string;
  maxLength?: number;
  className?: string;
  /** Throw to keep the dialog open and show the error. */
  onSubmit: (value: string) => Promise<void>;
  /** Omit when the player cannot continue without answering. */
  onCancel?: () => void;
}

/** A modal that asks for one line of text. */
export function FormDialog({
  title,
  label,
  submitText,
  initialValue = "",
  maxLength,
  className = "",
  onSubmit,
  onCancel,
}: FormDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const id = useId();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("value") ?? "").trim();
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit(value);
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        event.preventDefault();
        onCancel?.();
      }}
      className="m-auto w-[min(24rem,calc(100vw-2rem))] border border-sky-300/20 bg-[#070b10] p-6 text-neutral-100 backdrop:bg-black/70"
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <h2 id={`${id}-title`} className="text-2xl font-semibold">
          {title}
        </h2>
        <label className="flex flex-col gap-2 text-sm text-neutral-400">
          {label}
          <input
            name="value"
            required
            autoFocus
            autoComplete="off"
            defaultValue={initialValue}
            maxLength={maxLength}
            aria-invalid={error !== undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className={`border-b-2 border-neutral-600 bg-transparent py-2 text-xl text-neutral-50 outline-none focus:border-sky-400 ${className}`}
          />
        </label>
        {error && (
          <p id={`${id}-error`} role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}
        <div className="mt-2 flex justify-end gap-3">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-neutral-400 hover:text-neutral-100"
            >
              ยกเลิก
            </button>
          )}
          <button
            type="submit"
            disabled={busy}
            className="bg-sky-500 px-5 py-2 font-semibold text-black hover:bg-sky-400 disabled:opacity-50"
          >
            {submitText}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function NameDialog(props: Pick<FormDialogProps, "initialValue" | "onSubmit" | "onCancel">) {
  return (
    <FormDialog title="ตั้งชื่อผู้เล่น" label="ชื่อที่เพื่อนจะเห็น (ไม่เกิน 16 ตัวอักษร)" submitText="ตกลง" {...props} />
  );
}
