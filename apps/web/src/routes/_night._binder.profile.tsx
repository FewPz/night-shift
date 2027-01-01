import { createFileRoute, Link } from "@tanstack/react-router";
import { type ReactNode, useActionState } from "react";
import { AccountEntry } from "../components/Login";
import { END_TEXT, fateOf } from "../components/MatchResults";
import { Phrases } from "../components/Phrases";
import { FailedSheet, PendingSheet, Remark, Sheet } from "../components/Sheet";
import { fetchHistory, fetchProfile } from "../lib/api";
import { errorText } from "../lib/error-text";
import { ROLE_TEXT } from "../lib/role-text";

const TITLE = "แฟ้มประวัติการเข้าเวร";

export const Route = createFileRoute("/_night/_binder/profile")({
  // The browser has the session.
  ssr: false,
  // Whoever comes back after a match or with a name wants to see that at once.
  gcTime: 0,
  head: () => ({ meta: [{ title: "ประวัติของคุณ · เวรดึก" }] }),
  loader: fetchProfile,
  component: ProfilePage,
  pendingComponent: () => (
    <Spread>
      <PendingSheet title={TITLE} />
    </Spread>
  ),
  errorComponent: ({ error }) => (
    <Spread>
      <FailedSheet title={TITLE} error={error} />
    </Spread>
  ),
});

/** Where there is room for it, the binder lies open. The sheet on the right is empty until there is something for it. */
const Spread = ({ children, right = <div className="form sheet paper max-lg:hidden" /> }: { children: ReactNode; right?: ReactNode }) => (
  <div className="spread">
    {children}
    {right}
  </div>
);

function ProfilePage() {
  const profile = Route.useLoaderData();
  if (!profile)
    return (
      <Spread>
        <Sheet title={TITLE}>
          <Remark text="ยังไม่มีแฟ้มของคุณ ตั้งชื่อที่หน้าแรกก่อน" />
          <div className="form-actions">
            <Link to="/" className="stamp">
              <span className="stamp-ink">ไปตั้งชื่อ</span>
            </Link>
          </div>
          <AccountEntry />
        </Sheet>
      </Spread>
    );
  const [player, { matches, score, best, asSurvivor, asGhost }, history] = profile;
  return (
    <Spread right={<History first={history} />}>
      <Sheet title={TITLE}>
        <p className="file-name">
          <small>ชื่อ</small> {player.name}
        </p>
        <Entries of={{ "เข้าเวรมาแล้ว": nights(matches), "คะแนนรวม": score, "คืนที่ดีที่สุด": best }} />
        <h2>ตอนเป็น{ROLE_TEXT.survivor}</h2>
        <Entries
          of={{
            "เข้าเวร": nights(asSurvivor.matches),
            "หนีออกไปได้": asSurvivor.escaped,
            "กำจัดเวรดึกได้": asSurvivor.beatGhost,
            "ตายในหน้าที่": asSurvivor.died,
          }}
        />
        <h2>ตอนเป็น{ROLE_TEXT.ghost}</h2>
        <Entries of={{ "เข้าเวร": nights(asGhost.matches), "คนที่ไม่ได้กลับบ้าน": asGhost.victims }} />
        <AccountEntry />
      </Sheet>
    </Spread>
  );
}

const nights = (count: number) => `${count.toLocaleString("th")} คืน`;

/** Lines of a form that somebody has filled in. */
function Entries({ of }: { of: Record<string, string | number> }) {
  return (
    <dl className="entries">
      {Object.entries(of).map(([what, value]) => (
        <div key={what}>
          <dt>{what}</dt>
          <dd>{value.toLocaleString("th")}</dd>
        </div>
      ))}
    </dl>
  );
}

type Matches = Awaited<ReturnType<typeof fetchHistory>> & {
  /** The first one of those that came last. */
  added?: string;
  error?: string;
};
const day = new Intl.DateTimeFormat("th", { day: "numeric", month: "short", year: "2-digit" });
const time = new Intl.DateTimeFormat("th", { timeStyle: "short" });
const focus = (element: HTMLElement | null) => element?.focus();

function History({ first }: { first: Matches }) {
  const [{ matches, hasMore, added, error }, showOlder, searching] = useActionState(
    async (shown: Matches): Promise<Matches> => {
      try {
        const older = await fetchHistory(shown.matches.at(-1)!.matchId);
        return { ...older, matches: [...shown.matches, ...older.matches], added: older.matches[0]?.matchId };
      } catch (cause) {
        return { ...shown, error: errorText(cause) };
      }
    },
    first,
  );
  return (
    <section aria-labelledby="history" className="form sheet paper">
      <h2 id="history" className="form-title">คืนที่ผ่านมา</h2>
      {matches.length === 0 ? (
        <Remark text="ยังไม่เคยเข้าเวร ประวัติสะอาดมาก" />
      ) : (
        <table aria-labelledby="history" className="filled-in">
          <thead>
            <tr>
              <th scope="col">วันที่</th>
              <th scope="col">ผล</th>
              <th scope="col">คะแนน</th>
            </tr>
          </thead>
          <tbody>
            {matches.map(({ matchId, end, endedAt, role, life, score }) => {
              const cancelled = end === "ghost-left";
              return (
                // The button has moved away or is gone, so whoever pressed it goes on reading here.
                <tr
                  key={matchId}
                  ref={matchId === added ? focus : undefined}
                  tabIndex={matchId === added ? -1 : undefined}
                  data-role={role}
                  data-life={life}
                >
                  <th scope="row" className="whitespace-nowrap">
                    {day.format(endedAt)}
                    <small>
                      {time.format(endedAt)} {ROLE_TEXT[role]}
                    </small>
                  </th>
                  <td>
                    {cancelled ? <span className="stamp-ink">ยกเลิก</span> : fateOf({ role, life }, end)}
                    <small>
                      <Phrases text={END_TEXT[end]} />
                    </small>
                  </td>
                  <td>{cancelled ? <small>ไม่นับ</small> : score.toLocaleString("th")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {error && !searching && (
        <p role="alert" className="form-error">
          <Phrases text={error} />
        </p>
      )}
      {hasMore && (
        <form action={showOlder} className="form-actions">
          <button type="submit" className="stamp">
            <span className="stamp-ink">{searching ? "กำลังค้น…" : "ค้นคืนก่อนหน้านี้"}</span>
          </button>
        </form>
      )}
    </section>
  );
}
