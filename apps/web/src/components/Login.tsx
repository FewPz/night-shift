import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useId, useState } from "react";
import { beginLogin, type Provider } from "../lib/api";
import { errorText } from "../lib/error-text";
import { useAccount } from "./Accounts";
import { showDialog } from "./FormDialog";
import { DiscordLogo, GoogleLogo } from "./logos";
import { Phrases } from "./Phrases";
import { Question } from "./Question";

const COMPANIES: Record<Provider, { name: string; Logo: () => React.JSX.Element }> = {
  google: { name: "Google", Logo: GoogleLogo },
  discord: { name: "Discord", Logo: DiscordLogo },
};
const PROMISE = "ประวัติและอันดับจะตามไปทุกเครื่อง ไม่ล็อกอินก็เล่นได้เหมือนเดิม";

/** A plate for every company that can be used. They lead away from the page. */
function LoginPlates({ page }: { page: "home" | "profile" }) {
  const { account } = useAccount();
  const [leavesFor, setLeavesFor] = useState<Provider>();
  const [error, setError] = useState<string>();

  // Whoever goes back from there may find this page as they have left it.
  useEffect(() => {
    const comeBack = ({ persisted }: PageTransitionEvent) => persisted && setLeavesFor(undefined);
    window.addEventListener("pageshow", comeBack);
    return () => window.removeEventListener("pageshow", comeBack);
  }, []);

  async function leave(provider: Provider) {
    setLeavesFor(provider);
    setError(undefined);
    try {
      window.location.assign(await beginLogin(provider, page));
    } catch (cause) {
      setError(errorText(cause));
      setLeavesFor(undefined);
    }
  }

  return (
    <>
      <div className="plates">
        {account?.providers.map((provider) => {
          const { name, Logo } = COMPANIES[provider];
          return (
            <button key={provider} type="button" disabled={leavesFor !== undefined} onClick={() => leave(provider)} data-company={provider} className="plate">
              <span className="plate-logo">
                <Logo />
              </span>
              <span className="plate-text">{leavesFor === provider ? `กำลังไปที่ ${name}…` : `ล็อกอินด้วย ${name}`}</span>
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="form-error">
          <Phrases text={error} />
        </p>
      )}
    </>
  );
}

function PrivacyLink() {
  const away = useLocation({ select: ({ state }) => state.away ?? 0 });
  const isHome = useLocation({ select: ({ pathname }) => pathname === "/" });
  return (
    <Link to="/privacy" state={{ away: isHome || away ? away + 1 : undefined }} className="form-cancel">
      เราเก็บข้อมูลอะไรบ้าง
    </Link>
  );
}

export function LoginDialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  return (
    <dialog
      ref={showDialog}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="form paper"
    >
      <h2 id={id} className="form-title">
        ล็อกอิน
      </h2>
      <p className="form-label">
        <Phrases text={PROMISE} />
      </p>
      <LoginPlates page="home" />
      <div className="form-actions">
        <button type="button" onClick={onClose} className="form-cancel">
          ยกเลิก
        </button>
        <PrivacyLink />
      </div>
    </dialog>
  );
}

/** The last lines in the file of somebody: how they log in, and the way out of it. */
export function AccountEntry() {
  const { account, news, busy, logOut, join, remove } = useAccount();
  const [asks, setAsks] = useState(false);
  if (!account || (account.providers.length === 0 && !account.loggedInWith)) return null;
  const { loggedInWith, guest } = account;
  return (
    <section className="account">
      <h2>บัญชี</h2>
      {loggedInWith ? (
        <>
          <dl className="entries">
            <div>
              <dt>ล็อกอินด้วย</dt>
              <dd>{loggedInWith.map((company) => COMPANIES[company as Provider]?.name ?? company).join(", ")}</dd>
            </div>
            {guest && (
              <div>
                <dt>แฟ้มอื่นในเครื่องนี้</dt>
                <dd>
                  {guest.name}
                  <button type="button" disabled={busy} onClick={join}>
                    รวมแฟ้ม
                  </button>
                </dd>
              </div>
            )}
          </dl>
          <div className="form-actions">
            <button type="button" disabled={busy} onClick={logOut} className="form-cancel">
              ออกจากระบบ
            </button>
            <button type="button" disabled={busy} onClick={() => setAsks(true)} className="form-cancel in-red">
              ลบบัญชี
            </button>
            <PrivacyLink />
          </div>
        </>
      ) : (
        <>
          <p>
            <Phrases text={PROMISE} />
          </p>
          <LoginPlates page="profile" />
          <div className="form-actions">
            <PrivacyLink />
          </div>
        </>
      )}
      {news && (
        <p role="alert" className="form-error">
          <Phrases text={news} />
        </p>
      )}
      {asks && (
        <Question title="ลบบัญชีไหม" yes="ลบบัญชี" no="ไม่ลบ" isGrave onYes={remove} onNo={() => setAsks(false)}>
          <p>ชื่อ ประวัติ คะแนน และอันดับของคุณจะหายไปทันที เอากลับคืนมาไม่ได้</p>
        </Question>
      )}
    </section>
  );
}
