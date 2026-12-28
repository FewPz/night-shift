import { type CSSProperties, useEffect, useState } from "react";
import { speakers } from "../game/sound/speakers";
import { type Group, loadVolume, USUAL_VOLUME } from "../lib/storage";

/** A sign with two slots: how loud everything is that happens, and how loud the music is. */
export function Volumes() {
  return (
    <div className="lit sign volumes">
      <Volume group="effects" name="เสียง" />
      <Volume group="music" name="เพลง" />
    </div>
  );
}

function Volume({ group, name }: { group: Group; name: string }) {
  const [percent, setPercent] = useState(100 * USUAL_VOLUME);
  // Storage is not available while the server renders the page.
  useEffect(() => setPercent(Math.round(100 * loadVolume(group))), [group]);
  return (
    <label>
      {name}
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={percent}
        style={{ "--full": `${percent}%` } as CSSProperties}
        onChange={({ target }) => {
          setPercent(target.valueAsNumber);
          speakers.setVolume(group, target.valueAsNumber / 100);
        }}
      />
    </label>
  );
}
