import { useId } from "react";

// Pictures for the stencils above the boxes, drawn within 47 units around (100, 64).

/** The trunk stands open, and a hand reaches into it. */
export function TrunkIcon() {
  const id = useId();
  const hand =
    "M91 18H109V36H91ZM88.5 38.4H111.5V45H88.5ZM90 47.4H110C113.8 50.6 115.8 55 115.8 60V72.5H109.4V62H107.4V72.5H101V62H99V72.5H92.6V62H90.6V72.5H84.2V64L81.4 67.6A3.3 3.3 0 0 1 76.2 63.6L84.2 53C85.6 51 87.4 49 90 47.4Z";
  return (
    <>
      <mask id={id} maskUnits="userSpaceOnUse" x="50" y="10" width="100" height="100">
        <rect x="50" y="10" width="100" height="100" fill="#fff" />
        <path d={hand} stroke="#000" strokeWidth="6" />
      </mask>
      <path mask={`url(#${id})`} fillRule="evenodd" d="M69 34H131L137 72H63ZM74.4 40L70.2 66.4H129.8L125.6 40Z" />
      <path d={hand} />
      <path d="M61 75H139V81.4H61ZM63 84H137V92A5 5 0 0 1 132 97H68A5 5 0 0 1 63 92Z" />
    </>
  );
}

/** A USB drive, and the plug of a LAN cable. */
export function PlugsIcon() {
  return (
    <>
      <g transform="rotate(-19 80 58)" fillRule="evenodd">
        <path d="M70 21H89V37.6H70ZM73.4 25V30.4H77.8V25ZM81.2 25V30.4H85.6V25Z" />
        <path d="M66.5 40H92.5V77A7 7 0 0 1 85.5 84H73.5A7 7 0 0 1 66.5 77ZM71.5 45.4V48.4H87.5V45.4ZM79.5 72.6A3 3 0 1 0 79.5 78.6A3 3 0 1 0 79.5 72.6Z" />
      </g>
      <g transform="rotate(11 118 50)">
        <path fillRule="evenodd" d="M102.5 25H106.4V35H108.8V25H111.6V35H114V25H116.8V35H119.2V25H122V35H124.4V25H127.2V35H129.6V25H133V59H102.5ZM109.6 40.4V59H112.2V43H123V59H125.6V40.4Z" />
        <path d="M107.6 61.4H128L125.4 72.4H110.2Z" />
      </g>
      <path d="M113.6 75.5C112 86 107 91.4 97 91.4H71" fill="none" stroke="#ece6d2" strokeWidth="6.6" />
    </>
  );
}
