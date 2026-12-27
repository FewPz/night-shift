import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { checkApi, checkGameServer } from "../lib/services";

export const Route = createFileRoute("/")({ component: Home });

type Status = "checking" | "up" | "down";

const STATUS_TEXT: Record<Status, string> = {
  checking: "กำลังตรวจสอบ",
  up: "พร้อมใช้งาน",
  down: "เชื่อมต่อไม่ได้",
};

const STATUS_COLOR: Record<Status, string> = {
  checking: "text-neutral-400",
  up: "text-emerald-400",
  down: "text-red-400",
};

function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-8 p-6">
      <header>
        <h1 className="text-4xl font-bold">เวรดึก</h1>
        <p className="mt-2 text-neutral-400">ระบบกำลังอยู่ระหว่างพัฒนา</p>
      </header>
      <dl className="divide-y divide-neutral-800 border-y border-neutral-800">
        <ServiceRow label="ระบบบัญชีและห้อง" check={checkApi} />
        <ServiceRow label="เซิร์ฟเวอร์เกม" check={checkGameServer} />
      </dl>
    </main>
  );
}

function ServiceRow({ label, check }: { label: string; check: () => Promise<boolean> }) {
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    let active = true;
    check().then(
      (ok) => active && setStatus(ok ? "up" : "down"),
      () => active && setStatus("down"),
    );
    return () => {
      active = false;
    };
  }, [check]);

  return (
    <div className="flex justify-between py-3">
      <dt>{label}</dt>
      <dd className={STATUS_COLOR[status]}>{STATUS_TEXT[status]}</dd>
    </div>
  );
}
