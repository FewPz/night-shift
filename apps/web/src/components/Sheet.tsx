import { type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { errorText } from "../lib/error-text";
import { Phrases } from "./Phrases";

/** The sheet in the binder that a page begins with. */
export function Sheet({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="form sheet paper">
      <h1 className="form-title">{title}</h1>
      {children}
    </section>
  );
}

/** Something written on a sheet that has nothing else on it. */
export const Remark = ({ text }: { text: string }) => (
  <p className="remark">
    <Phrases text={text} />
  </p>
);

/** The sheet while the api still looks for what belongs on it. */
export const PendingSheet = ({ title }: { title: string }) => (
  <Sheet title={title}>
    <div role="status">
      <Remark text="กำลังค้นแฟ้ม…" />
    </div>
  </Sheet>
);

/** The sheet if the api does not answer. */
export function FailedSheet({ title, error }: { title: string } & Pick<ErrorComponentProps, "error">) {
  const router = useRouter();
  return (
    <Sheet title={title}>
      <p role="alert" className="form-error">
        <Phrases text={errorText(error)} />
      </p>
      <div className="form-actions">
        <button type="button" onClick={() => router.invalidate()} className="stamp">
          <span className="stamp-ink">ลองใหม่</span>
        </button>
      </div>
    </Sheet>
  );
}
