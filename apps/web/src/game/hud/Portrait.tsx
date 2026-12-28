import type { Role } from "@night-shift/shared";
import type { CSSProperties } from "react";
import nightShift from "../../assets/hud/night-shift.webp";
import student1 from "../../assets/hud/student-1.webp";
import student2 from "../../assets/hud/student-2.webp";
import student3 from "../../assets/hud/student-3.webp";
import student4 from "../../assets/hud/student-4.webp";
import student5 from "../../assets/hud/student-5.webp";

const STUDENTS = [student1, student2, student3, student4, student5] as const;

/** Hands a picture over to `.ink` in the styles. */
export const ink = (picture: string) => ({ "--ink": `url("${picture}")` }) as CSSProperties;

interface PortraitProps {
  role: Role;
  /** The number of their face. Everybody in a room has another one. */
  face: number;
  /** How much of their health is gone, from 0 to 1. */
  lost: number;
  /** How well they are connected, from 0 to 3. */
  signal: number;
}

/** Who somebody is, drawn with ink. Blood runs down over it, and covers all of it before they die. The lamps below it are for their connection. */
export function Portrait({ role, face, lost, signal }: PortraitProps) {
  return (
    <span className="portrait">
      <span className="ink" style={ink(role === "ghost" ? nightShift : STUDENTS[face % STUDENTS.length]!)}>
        <span className="ink-blood" data-lost={lost > 0 || undefined} style={{ "--lost": lost } as CSSProperties} />
      </span>
      <span className="signal" data-lit={signal} role="img" aria-label={`สัญญาณ ${signal} จาก 3`}>
        <i />
        <i />
        <i />
      </span>
    </span>
  );
}
