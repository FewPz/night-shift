import { useId } from "react";

// The marks belong to their companies, and nothing about them may be changed. Both are taken from what the companies give out for
// this: the G from "signin-assets.zip" in the branding guidelines of Google Identity, on white only, and the symbol from
// discord.com/branding, in white.

/** The glow of each colour in the G, as an ellipse: its middle, its radii, and how far it is turned. */
const GLOWS = [
  ["#3186FF", 20.0496, 20.2413, 5.39634, 2.83537, 24.4473],
  ["#3186FF", 33.3538, 18.2155, 7.43918, 3.09357, 0],
  ["#FF4641", 25.2744, 16.2195, 7.40854, 2.37805, 0],
  ["#FF5B8B", 29.5427, 12.9268, 7.40854, 2.37805, 0],
  ["#3186FF", 24.4817, 19.878, 8.5061, 3.10976, 0],
  ["#FF4641", 25.1842, 14.0197, 4.53882, 2.37805, -28.6599],
] as const;
const AROUND =
  "conic-gradient(from 90deg, #ff4641 0deg, #ff4641 4.14555deg, #3186ff 39.154deg, #3186ff 72.0044deg, #00a5b7 96.7463deg, #0ebc5f 120.897deg, #0ebc5f 154.722deg, #6cc400 179.136deg, #ffcc00 203.588deg, #ffd314 226.915deg, #ffcc00 251.688deg, #ff6a2b 273.129deg, #fd4641 289.305deg, #ff4641 359.593deg, #ff4641 360deg)";

export function GoogleLogo() {
  const id = useId();
  return (
    <svg viewBox="10 10 20 20" aria-hidden>
      <mask id={`${id}-g`} style={{ maskType: "alpha" }} maskUnits="userSpaceOnUse" x="10" y="10" width="20" height="20">
        <path d="M29.3987 18.1814H19.9849V22.0445H25.3598C25.1286 23.294 24.4294 24.3596 23.3676 25.0712C22.4746 25.6716 21.3266 26.0211 19.9849 26.0211C17.3864 26.0211 15.1823 24.2666 14.3947 21.9004C14.1952 21.2989 14.0853 20.6599 14.0853 19.9983C14.0853 19.3367 14.1952 18.6966 14.3947 18.0962C15.1823 15.7311 17.3864 13.9755 19.9849 13.9755C21.4524 13.9755 22.767 14.4816 23.8039 15.4713L26.6653 12.6057C24.936 10.9908 22.6786 10 19.9849 10C16.0832 10 12.705 12.2414 11.0618 15.5076C10.383 16.8592 10 18.3834 10 19.9994C10 21.6155 10.383 23.1396 11.0618 24.4913C12.705 27.7597 16.0832 30 19.9849 30C22.6797 30 24.9485 29.1137 26.6018 27.5861C28.4887 25.8452 29.5732 23.2702 29.5732 20.2275C29.5732 19.5182 29.5131 18.835 29.3987 18.1825V18.1814Z" />
      </mask>
      <filter id={`${id}-soft`} filterUnits="userSpaceOnUse" x="0" y="0" width="50" height="40" colorInterpolationFilters="sRGB">
        <feGaussianBlur stdDeviation="1" />
      </filter>
      <g mask={`url(#${id}-g)`}>
        <g filter={`url(#${id}-soft)`}>
          <foreignObject x="6.5" y="6.5" width="26.9" height="26.9">
            {/* Its middle is where the G has it, a little beside its own. */}
            <div style={{ height: "100%", background: AROUND.replace("from 90deg", "from 45deg at 49% 49.4%") }} />
          </foreignObject>
        </g>
        {GLOWS.map(([fill, cx, cy, rx, ry, turned], i) => (
          <ellipse key={i} {...{ fill, cx, cy, rx, ry }} transform={`rotate(${turned} ${cx} ${cy})`} filter={`url(#${id}-soft)`} />
        ))}
      </g>
    </svg>
  );
}

export function DiscordLogo() {
  return (
    <svg viewBox="0 0 64 48" aria-hidden fill="#fff">
      <path d="M40.575 0C39.9562 1.09866 39.4006 2.2352 38.8954 3.397C34.0967 2.67719 29.2096 2.67719 24.3982 3.397C23.9057 2.2352 23.3374 1.09866 22.7186 0C18.2104 0.770324 13.8157 2.12155 9.64839 4.02841C1.38951 16.2652 -0.845688 28.1863 0.265599 39.9432C5.10222 43.517 10.5197 46.2447 16.2909 47.9874C17.5916 46.2447 18.7407 44.3883 19.7257 42.4562C17.8568 41.7616 16.0509 40.8903 14.3208 39.88C14.7755 39.5517 15.2175 39.2107 15.6468 38.8824C25.7873 43.6559 37.5316 43.6559 47.6847 38.8824C48.1141 39.236 48.5561 39.577 49.0107 39.88C47.2806 40.9029 45.4748 41.7616 43.5931 42.4688C44.5781 44.4009 45.7273 46.2573 47.028 48C52.7991 46.2573 58.2167 43.5422 63.0533 39.9684C64.3666 26.3299 60.8055 14.5099 53.6452 4.04104C49.4905 2.13418 45.0959 0.782952 40.5876 0.0252565L40.575 0ZM21.1401 32.7072C18.0209 32.7072 15.4321 29.8785 15.4321 26.3804C15.4321 22.8824 17.9199 20.041 21.1275 20.041C24.3351 20.041 26.886 22.895 26.8354 26.3804C26.7849 29.8658 24.3224 32.7072 21.1401 32.7072ZM42.1788 32.7072C39.047 32.7072 36.4834 29.8785 36.4834 26.3804C36.4834 22.8824 38.9712 20.041 42.1788 20.041C45.3864 20.041 47.9246 22.895 47.8741 26.3804C47.8236 29.8658 45.3611 32.7072 42.1788 32.7072Z" />
    </svg>
  );
}
