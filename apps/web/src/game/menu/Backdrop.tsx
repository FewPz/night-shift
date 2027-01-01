import { type Role, ROLES } from "@night-shift/shared";
import ghostUpright from "../../assets/menu/ghost-upright.avif";
import ghostWide from "../../assets/menu/ghost-wide.avif";
import survivorUpright from "../../assets/menu/survivor-upright.avif";
import survivorWide from "../../assets/menu/survivor-wide.avif";

const PICTURES: Record<Role, { wide: string; upright: string }> = {
  survivor: { wide: survivorWide, upright: survivorUpright },
  ghost: { wide: ghostWide, upright: ghostUpright },
};

/**
 * The still picture behind the launch page: what the scene looks like in its first moment, taken from the scene itself.
 * It needs no WebGL, so it is also in the HTML that the server sends.
 */
export function Backdrop({ role }: { role: Role }) {
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden bg-[#07090a]">
      {/* The ghost comes over the student, who stays below, so that the page never gets darker in between. */}
      {ROLES.map((name) => (
        <picture key={name}>
          {/* The camera of the scene changes over at the same width, see `shot.ts`. */}
          <source media="(max-aspect-ratio: 4/5)" srcSet={PICTURES[name].upright} />
          <img
            src={PICTURES[name].wide}
            alt=""
            fetchPriority={name === role ? "high" : "low"}
            className={`absolute inset-0 size-full object-cover transition-[opacity,object-position,translate] duration-1000 ${name === "ghost" && role !== "ghost" ? "opacity-0" : ""}`}
          />
        </picture>
      ))}
    </div>
  );
}
