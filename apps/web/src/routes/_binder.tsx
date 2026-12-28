import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { Backdrop } from "../game/menu/Backdrop";

export const Route = createFileRoute("/_binder")({ component: Binder });

/** The files of the night shift, in front of the still picture of the launch page. */
function Binder() {
  return (
    <main className="binder">
      <div className="binder-desk">
        <Backdrop role="survivor" />
      </div>
      <nav aria-label="แฟ้ม" className="binder-tabs">
        <Link to="/">กลับหน้าแรก</Link>
        <Link to="/profile">ประวัติของคุณ</Link>
        <Link to="/leaderboard">ตารางอันดับ</Link>
      </nav>
      <Outlet />
    </main>
  );
}
