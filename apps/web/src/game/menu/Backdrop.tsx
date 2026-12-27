import type { Role } from "@night-shift/shared";

/** The still picture behind the launch page. It needs no WebGL, so it is also in the HTML that the server sends. */
export function Backdrop({ role }: { role: Role }) {
  return <div aria-hidden data-role={role} className="absolute inset-0 bg-[#07090a]" />;
}
