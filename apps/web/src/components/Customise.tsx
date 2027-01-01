import { useState } from "react";
import { ROLE_TEXT } from "../lib/role-text";
import { usePlayer } from "../lib/use-player";
import { NameDialog } from "./FormDialog";
import { ROLE_KEYS } from "./MatchMenu";
import { useTonight } from "./Night";
import { Phrases } from "./Phrases";
import { Sheet } from "./Sheet";
import { LookTicks, PerkTicks } from "./Ticks";

/** The sheet on which somebody writes down who they are tonight. Every tick counts at once, for the next room as well. */
export function Customise() {
  const { role, look, perk, choose } = useTonight();
  const { player, loadError, saveName } = usePlayer();
  const [naming, setNaming] = useState(false);

  return (
    <Sheet title="ใบรายงานตัวเข้าเวร">
      <p className="signed" data-role={role}>
        ชื่อ <b>{player?.name}</b>
        <button type="button" disabled={player === undefined} onClick={() => setNaming(true)}>
          {player === null ? "ตั้งชื่อ" : "เปลี่ยนชื่อ"}
        </button>
      </p>
      {loadError && (
        <p role="alert" className="form-error">
          <Phrases text={loadError} />
        </p>
      )}

      {role === "survivor" ? (
        <>
          <LookTicks chosen={look} onChoose={(look) => choose({ look })} />
          <PerkTicks chosen={perk} onChoose={(perk) => choose({ perk })} />
        </>
      ) : (
        <>
          <h2>{ROLE_TEXT.ghost}ทำอะไรได้บ้าง</h2>
          <dl className="duties">
            {ROLE_KEYS.ghost.map(([key, does]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{does}</dd>
              </div>
            ))}
          </dl>
        </>
      )}

      {naming && (
        <NameDialog
          initialValue={player?.name}
          onCancel={() => setNaming(false)}
          onSubmit={async (name) => {
            await saveName(name);
            setNaming(false);
          }}
        />
      )}
    </Sheet>
  );
}
