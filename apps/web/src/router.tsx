import { ClientOnly, createRouter, Link } from "@tanstack/react-router";
import { Notice } from "./components/Notice";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    defaultNotFoundComponent: NotFound,
    // Mostly a file of the game that did not come, also because there is a newer version since this page was opened. Both are fine after a reload.
    defaultErrorComponent: () => <ClientOnly><Notice text="โหลดเกมไม่สำเร็จ เน็ตอาจสะดุด ลองใหม่อีกครั้ง" retry /></ClientOnly>,
  });
}

function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="text-3xl font-bold">ไม่พบหน้านี้</h1>
      <Link to="/" className="text-emerald-400 underline">
        กลับหน้าแรก
      </Link>
    </main>
  );
}
