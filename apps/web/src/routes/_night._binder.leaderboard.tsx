import { createFileRoute } from "@tanstack/react-router";
import { FailedSheet, PendingSheet, Remark, Sheet } from "../components/Sheet";
import { fetchLeaderboard } from "../lib/api";

const TITLE = "ทำเนียบเวรดีเด่น";

export const Route = createFileRoute("/_night/_binder/leaderboard")({
  // Only the browser knows who is looking.
  ssr: false,
  // Nobody wants to see an old one first.
  gcTime: 0,
  head: () => ({ meta: [{ title: "ตารางอันดับ · เวรดึก" }] }),
  loader: fetchLeaderboard,
  component: LeaderboardPage,
  pendingComponent: () => <PendingSheet title={TITLE} />,
  errorComponent: ({ error }) => <FailedSheet title={TITLE} error={error} />,
});

function LeaderboardPage() {
  const { top, self } = Route.useLoaderData();
  if (top.length === 0)
    return (
      <Sheet title={TITLE}>
        <Remark text="ยังไม่มีใครเข้าเวรจบสักคืน อันดับ 1 ยังว่างอยู่" />
      </Sheet>
    );
  return (
    <Sheet title={TITLE}>
      <Remark
        text={
          self
            ? `คุณอยู่อันดับ\u00a0${self.rank} คะแนนรวม\u00a0${self.score.toLocaleString("th")}`
            : "คุณยังไม่มีอันดับ เข้าเวรให้จบสักคืนก่อน"
        }
      />
      <table aria-label={TITLE} className="filled-in">
        <thead>
          <tr>
            <th scope="col">อันดับ</th>
            <th scope="col">ชื่อ</th>
            <th scope="col">คะแนนรวม</th>
          </tr>
        </thead>
        <tbody>
          {top.map(({ rank, name, score, isSelf }, i) => (
            <tr key={i} data-self={isSelf || undefined}>
              <td>{rank}</td>
              <th scope="row">
                {name}
                {isSelf && " (คุณ)"}
              </th>
              <td>{score.toLocaleString("th")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Sheet>
  );
}
