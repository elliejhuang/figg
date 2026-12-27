import { FigBody } from "./fig";
import { LEAF } from "./plate";

const TILE = 168;
const LEAF_SHAPE = "M0-14C8-7 8 5 0 13C-8 5-8-7 0-14Z";

/** Each drawing with its place, turn and size (Ellie, Dec 27: "beige background with some faint figs"). */
const FIGS = [[40, 42, -14, 0.52], [124, 126, 16, 0.52]] as const;
const LEAVES = [[122, 40, 38], [42, 128, -48]] as const;

/** Faint figs and leaves on beige, behind the whole page. Words need a solid card on top of it. */
export function FigPattern() {
  return (
    <svg aria-hidden data-fig-pattern className="fixed inset-0 -z-10 size-full">
      <defs>
        <pattern id="figs" width={TILE} height={TILE} patternUnits="userSpaceOnUse">
          {FIGS.map(([x, y, turn, size]) => (
            <g key={x} opacity="0.26" transform={`translate(${x} ${y}) rotate(${turn}) scale(${size}) translate(-50 -50)`}>
              <FigBody />
            </g>
          ))}
          {LEAVES.map(([x, y, turn]) => (
            <g key={x} opacity="0.32" transform={`translate(${x} ${y}) rotate(${turn})`}>
              <path d={LEAF_SHAPE} fill={LEAF} />
              <path d="M0-7V19" stroke={LEAF} strokeWidth="1.8" strokeLinecap="round" />
            </g>
          ))}
          {[[84, 84], [4, 88], [84, 4]].map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r="2.6" fill="#d8495c" opacity="0.22" />)}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="#f8efdf" />
      <rect width="100%" height="100%" fill="url(#figs)" />
    </svg>
  );
}
