import "../styles/account.css";
import { useRouter } from "@tanstack/react-router";
import { createContext, Fragment, type ReactNode, use, useCallback, useEffect, useMemo, useState } from "react";
import { type Account, deleteAccount, fetchAccount, joinGuest, logOut } from "../lib/api";
import { errorText } from "../lib/error-text";
import { loadApart, saveApart } from "../lib/storage";
import { forgetPlayer } from "../lib/use-player";
import { Question } from "./Question";

interface AccountState {
  /** Undefined until the api has answered. Whoever cannot log in because of that plays as a guest. */
  account: Account | undefined;
  /** What became of the last thing that somebody wanted, if it did not work. */
  news: string | undefined;
  busy: boolean;
  logOut: () => void;
  join: () => void;
  /** Throws if it does not work. */
  remove: () => Promise<void>;
}

const AccountContext = createContext<AccountState | undefined>(undefined);

export function useAccount(): AccountState {
  const state = use(AccountContext);
  if (!state) throw new Error("Only the launch page and the binder know about the account");
  return state;
}

/** What to say to somebody whom the company has sent back without being logged in. */
export function failedLogin(): string | undefined {
  const { searchParams } = new URL(window.location.href);
  if (searchParams.get("login") !== "failed") return undefined;
  return errorText({ code: searchParams.get("error") === "access_denied" ? "login-cancelled" : "login-failed" });
}

/** What the page already knows, so that nothing moves when somebody comes back from a room. */
let known: Account | undefined;

/** Everything about the account on the launch page and in the binder. In a room nobody can become somebody else. */
export function Accounts({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [account, setAccount] = useState<Account | undefined>(known);
  const [news, setNews] = useState<string>();
  const [busy, setBusy] = useState(false);
  // Whoever is known here already would be asked for a moment before an effect could tell that they have answered.
  const [apart, setApart] = useState(() => (known ? loadApart() : null));
  /** Counts who this browser has been. The pages begin anew for everybody. */
  const [turn, setTurn] = useState(0);

  const look = useCallback(async () => {
    known = await fetchAccount();
    setAccount(known);
  }, []);
  useEffect(() => {
    setApart(loadApart());
    // The pages say it themselves if the api is away.
    look().catch(() => {});
  }, [look]);

  // The address shall not tell it again when they load the page anew.
  useEffect(() => {
    const failure = failedLogin();
    if (!failure) return;
    setNews(failure);
    void router.navigate({ to: ".", search: {}, replace: true });
  }, [router]);

  const change = useCallback(
    async (action: () => Promise<unknown>) => {
      setBusy(true);
      setNews(undefined);
      try {
        await action();
        forgetPlayer();
        await look();
        await router.invalidate();
        setTurn((turn) => turn + 1);
      } finally {
        setBusy(false);
      }
    },
    [look, router],
  );

  const state = useMemo<AccountState>(() => {
    const say = (error: unknown) => setNews(errorText(error));
    return {
      account,
      news,
      busy,
      logOut: () => void change(logOut).catch(say),
      join: () => void change(joinGuest).catch(say),
      remove: () => change(deleteAccount),
    };
  }, [account, news, busy, change]);

  const guest = account?.guest;
  function stayApart() {
    if (!guest) return;
    saveApart(guest.id);
    setApart(guest.id);
  }

  return (
    <AccountContext value={state}>
      <Fragment key={turn}>{children}</Fragment>
      {guest && guest.id !== apart && (
        <Question title="รวมแฟ้มไหม" yes="รวมแฟ้ม" no="ไม่รวม" onYes={() => change(joinGuest)} onNo={stayApart}>
          <p>
            เครื่องนี้มีแฟ้มของ <b className="written">{guest.name}</b> ที่เล่นไว้ก่อนล็อกอิน {guest.matches.toLocaleString("th")} คืน
          </p>
          <p>ถ้ารวม ทุกคืนจะย้ายไปอยู่ในแฟ้มของบัญชีนี้ และแยกออกทีหลังไม่ได้ คืนที่เข้าเวรด้วยกันทั้งสองชื่อจะเหลือแค่ของบัญชี</p>
        </Question>
      )}
    </AccountContext>
  );
}
