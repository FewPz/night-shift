import { createFileRoute, useLocation, useNavigate } from "@tanstack/react-router";
import penFont from "../assets/ui/Mali-Regular.woff2?url";
import signFont from "../assets/ui/Sarabun-Bold.woff2?url";
import title from "../assets/ui/title.svg?url";
import { Menu } from "../components/Menu";

const preload = (href: string, as: "font" | "image") =>
  ({ rel: "preload", href, as, crossOrigin: "anonymous" }) as const;

export const Route = createFileRoute("/")({
  // The browser would only find these after it has read the styles.
  head: () => ({ links: [preload(title, "image"), preload(signFont, "font"), preload(penFont, "font")] }),
  component: MenuPage,
});

function MenuPage() {
  const navigate = useNavigate();
  const isLate = useLocation({ select: ({ state }) => state.isLate });
  return (
    <Menu
      note={isLate ? "หมดเวลาก่อนที่คุณจะกดพร้อม" : undefined}
      enterRoom={(code, isQuick) => navigate({ to: "/play/$roomId", params: { roomId: code }, state: { tries: isQuick ? 0 : undefined } })}
    />
  );
}
