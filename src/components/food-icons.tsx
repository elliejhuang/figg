import type { CSSProperties } from "react";
import { FLESH, GLAZE, LEAF, MAUVE, ROSE, SKIN } from "./plate";
import { FIG_COLOR, FIG_FLESH, FIG_SKIN, SEEDS } from "@/lib/app-icon";
import type { PlanPeriod } from "@/lib/plan/types";

/**
 * Small painted icons in the style of the recipe plates (Ellie, Dec 26: "little Fig style hand-drawn icons to represent,
 * like, breakfast, lunch, snack, dinner, dessert"): flat plate colours inside a fig-skin line, with edges drawn a little
 * uneven on purpose. A few bold shapes each, so they still read small. No eyes; those belong to Figg, who is on Friends.
 */
const YOLK = "#f4b860";
const LEAF_LIGHT = "#b9cc9f";
const PEAR = "#d9d27c";
const COCOA = "#8f5a4c";
const COCOA_LIGHT = "#b47a66";

/** The line round everything. On a picked button, which is the same purple, it turns cream so the shapes still stand out. */
const LINE = "var(--food-line)";
const ink = { stroke: LINE, strokeWidth: 2.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

const BACK_SKIN = "#8a6496";

/** One Figg, side-eye and all. `close` is the size where seeds can be seen; smaller, they turn to specks, so the eyes get bigger instead. */
function Figg({ skin, look, close, at }: { skin: string; look: -1 | 1; close: boolean; at: string }) {
  const [eye, pupil, apart] = close ? [9, 5, 11] : [11, 6.4, 12];
  return (
    <g data-figg transform={at}>
      {close && <path d={FIG_SKIN} fill="#fff" stroke="#fff" strokeWidth="9" strokeLinejoin="round" />}
      <path d={FIG_SKIN} fill={skin} />
      <path d={FIG_FLESH} fill={FIG_COLOR.flesh} />
      {close && SEEDS.map(({ x, y, turn }) => <ellipse key={`${x} ${y}`} cx={x} cy={y} rx="1.6" ry="2.4" fill={FIG_COLOR.seed} transform={`rotate(${turn} ${x} ${y})`} />)}
      {[50 - apart, 50 + apart].map((x) => (
        <g key={x}>
          <circle cx={x} cy="64" r={eye} fill="#fff" />
          <circle cx={x + look * (eye - pupil - 0.4)} cy="64" r={pupil} fill={FIG_COLOR.pupil} />
        </g>
      ))}
    </g>
  );
}

/** Friends: two Figgs with an eye on each other (Ellie, Dec 30: "make it look like the icon Figg"). */
const twoFiggs = (close: boolean) => (
  <>
    <Figg skin={BACK_SKIN} look={-1} close={close} at="translate(17.2 -.8) scale(.35) rotate(6 50 50)" />
    <Figg skin={SKIN} look={1} close={close} at="translate(-6 5.4) scale(.435) rotate(-5 50 50)" />
  </>
);

const ART = {
  /** A fried egg. */
  breakfast: (
    <>
      <path d="M23 6.5C29.5 4.6 35.6 8 37.6 13.4C39.2 17.6 43.8 20.4 43.4 27.2C43 34 37 35.2 32.4 38.6C26.6 42.8 18.4 43.6 13 39.4C8.8 36.2 4.4 32.6 4.8 25.8C5.2 19.8 9.4 18.2 12.2 14C14.8 10 17.6 8 23 6.5Z" fill={GLAZE} {...ink} />
      <path d="M24.6 15.4C30 15.2 33.6 19 33.4 24C33.2 29.2 29.4 32.4 24.4 32.4C19.2 32.4 15.8 28.8 15.8 24C15.8 19.2 19.4 15.6 24.6 15.4Z" fill={YOLK} />
      <path d="M20.2 23C20.6 21 21.8 19.8 23.8 19.4" fill="none" stroke={GLAZE} strokeWidth="2.6" strokeLinecap="round" />
    </>
  ),
  /** A bowl of salad with a tomato (Ellie, Dec 26: "either a salad or, like, pasta", not the sandwich it was). */
  lunch: (
    <>
      <path d="M8.4 25C3.8 20.6 6.2 13.6 12 13.4C12.6 7.4 19.6 4.4 24.2 8.2C29.4 3.8 36.6 7.4 36.4 13.4C42.2 14 44 20.8 39.8 25Z" fill={LEAF} {...ink} />
      <path d="M14.6 21.4C15 18 16.6 15.4 19.2 13.4" fill="none" stroke={LEAF_LIGHT} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M31.4 11.6C35.4 11.6 38 14.4 38 18C38 21.8 35.2 24.4 31.4 24.4C27.6 24.4 24.8 21.8 24.8 18C24.8 14.2 27.6 11.6 31.4 11.6Z" fill={FLESH} {...ink} />
      <path d="M28.6 17.4C28.8 16 29.6 15.2 31 15" fill="none" stroke={GLAZE} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M4.4 24.4C14 25.4 34 25.4 43.6 24.2C43.8 31.6 40.4 37.2 34.4 40.2C33.8 42.6 32.6 43.4 30.4 43.4L17.8 43.6C15.6 43.6 14.4 42.6 13.8 40.4C7.8 37.4 4.4 31.8 4.4 24.4Z" fill={GLAZE} {...ink} />
      <path d="M9.6 31.4C18 33 30 33 38.4 31.2" fill="none" stroke={ROSE} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  /** A pear (Ellie, Dec 26: "snack should be like a pear maybe"). */
  snack: (
    <>
      <path d="M23.4 10.8C28.2 10.6 30.8 13.8 31.2 18.2C31.6 22.4 38.6 25.2 38.6 32.8C38.6 39.8 32.4 43.8 24 43.8C15.6 43.8 9.4 39.6 9.4 32.6C9.4 25 16 22.6 16.6 18.2C17 13.8 19 11 23.4 10.8Z" fill={PEAR} {...ink} />
      <path d="M23.8 11C23.6 8.4 23 6.4 21.6 4.4" fill="none" {...ink} />
      <path d="M25.4 8.2C27.2 3.4 32.6 1.8 38 3.6C36.6 9 30.6 11.6 25.4 8.2Z" fill={LEAF} {...ink} />
      <path d="M14.8 32C14.8 29.4 16 27.6 18 26.4" fill="none" stroke={GLAZE} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  /** A lidded pot, with the plates' scallops round it. */
  dinner: (
    <>
      <path d="M8 25.4C4.6 24.8 2.8 26.4 3 28.8C3.2 31.2 5.2 32.4 8.6 31.8M40 25.4C43.4 24.8 45.2 26.4 45 28.8C44.8 31.2 42.8 32.4 39.4 31.8" fill="none" {...ink} />
      <path d="M7.8 21.4L40.4 21C40.8 27.4 40.6 32.6 39 37C37.8 40.6 35.4 42.2 31.8 42.4C26.6 42.8 21.4 42.8 16.4 42.4C12.6 42.2 10.2 40.4 9.2 37C7.8 32.4 7.6 27.6 7.8 21.4Z" fill={MAUVE} {...ink} />
      <path d="M9.4 22.6H39C39 27 34.4 28.4 31.6 25.8C29.6 29 19.4 29 16.8 25.8C14 28.4 9.4 27 9.4 22.6Z" fill={GLAZE} />
      <path d="M6 21.2C7.4 13.8 14.4 10.6 24.2 10.6C34 10.6 41 13.8 42.2 21C36 22 12.4 22.2 6 21.2Z" fill={FLESH} {...ink} />
      <path d="M24.2 4.6C26.6 4.6 28 5.8 28 7.6C28 9.6 26.6 10.6 24.2 10.6C21.8 10.6 20.4 9.6 20.4 7.6C20.4 5.8 21.8 4.6 24.2 4.6Z" fill={GLAZE} {...ink} />
      <path d="M13.4 17C14.6 15.6 16.4 14.8 18.8 14.4" fill="none" stroke={ROSE} strokeWidth="2.6" strokeLinecap="round" />
    </>
  ),
  /** A bitten chocolate bar in a rose wrapper (Ellie, Dec 26: "some sort of yogurt bowl or chocolate"). */
  dessert: (
    <>
      <path d="M11.4 5.2L31.2 5C31.6 8 33.8 9.8 36.8 9.4C37 12.2 38 13.4 39.6 14L39.4 28L8.6 28.2L8.8 8C8.8 6.2 9.6 5.2 11.4 5.2Z" fill={COCOA} {...ink} />
      <path d="M24 7V26M10.4 16.4H37.6" fill="none" {...ink} strokeWidth="2.4" />
      <path d="M13.4 12V9.8H17M28.4 21.4H32M13.4 21.4H17" fill="none" stroke={COCOA_LIGHT} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6.4 26.2L11.4 23.4L16.2 26.6L21 23.4L25.8 26.6L30.6 23.4L35.6 26.6L41.4 23.8L41.2 40.2C41.2 42.4 40 43.6 37.8 43.6L10 43.8C7.8 43.8 6.6 42.6 6.6 40.4Z" fill={ROSE} {...ink} />
      <path d="M13.4 35.4H34.4" fill="none" stroke={GLAZE} strokeWidth="3.4" strokeLinecap="round" />
    </>
  ),
  /** The app icon's fig, without its eyes. */
  fig: (
    <g transform="translate(2 1.4) scale(0.45)">
      <path d={FIG_SKIN} fill={SKIN} />
      <path d={FIG_FLESH} fill={FLESH} />
      {SEEDS.map(({ x, y, turn }) => (
        <ellipse key={`${x} ${y}`} cx={x} cy={y} rx="2.2" ry="3.4" fill={ROSE} transform={`rotate(${turn} ${x} ${y})`} />
      ))}
    </g>
  ),
  /** Plan: a calendar page, with a yolk for the day. */
  plan: (
    <>
      <path d="M12 8.6L36 8.2C40 8.2 42.4 10.6 42.6 14.4C43 21.4 43 28.6 42.4 35.8C42.2 40 39.8 42.2 35.8 42.4C28 43 20 43 12.2 42.4C8 42.2 5.8 39.8 5.6 35.8C5 28.6 5 21.6 5.4 14.6C5.6 10.8 8 8.6 12 8.6Z" fill={GLAZE} {...ink} />
      <path d="M12 8.6L36 8.2C40 8.2 42.4 10.6 42.6 14.4L42.8 19.4C30 20.2 18 20.2 5.2 19.6L5.4 14.6C5.6 10.8 8 8.6 12 8.6Z" fill={FLESH} {...ink} />
      <path d="M15.4 4.6V11M32.6 4.4V10.8" fill="none" {...ink} />
      <path d="M24.2 25.2C27.8 25.2 30 27.6 30 31C30 34.4 27.6 36.8 24 36.8C20.4 36.8 18 34.4 18 31C18 27.4 20.6 25.2 24.2 25.2Z" fill={YOLK} />
    </>
  ),
  /** Recipes: an open cookbook. */
  recipes: (
    <>
      <path d="M24 12.4C19.4 7.8 12 6.6 4.8 8.2C4 17.6 4 27.2 4.8 36.8C12 35.4 19 36.6 24 41.4C29 36.6 36 35.4 43.2 36.8C44 27.2 44 17.6 43.2 8.2C36 6.6 28.6 7.8 24 12.4Z" fill={GLAZE} {...ink} />
      <path d="M25.4 13C29.6 9.2 35.8 8.2 41.8 9.3C42.4 17.9 42.4 26.6 41.8 35.1C35.6 34.2 29.8 35.4 25.4 38.6Z" fill={ROSE} />
      <path d="M24 12.6V40.6" fill="none" {...ink} />
      <path d="M11 17.4C13.6 17.2 15.8 17.7 18 18.8M11 25C13.6 24.8 15.8 25.3 18 26.4" fill="none" stroke={MAUVE} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  /** Groceries: an apple. */
  groceries: (
    <>
      <path d="M23.8 15.4C28 11.8 34.6 11.6 38.8 15.6C43.4 20 43 28.2 39.6 34.6C36.4 40.8 31.4 44.4 27.6 42.8C25 41.8 22.8 41.8 20.4 42.8C16.4 44.4 11.4 40.6 8.4 34.6C5 28 5 19.8 9.4 15.6C13.4 11.6 19.8 11.8 23.8 15.4Z" fill={FLESH} {...ink} />
      <path d="M24 15C23.6 12 23 9.6 21.4 7" fill="none" {...ink} />
      <path d="M25.6 10.4C27.4 5 32.8 2.8 38.4 4.4C37 10.2 31 13.2 25.6 10.4Z" fill={LEAF} {...ink} />
      <path d="M12.4 26C12.2 22.6 13.6 20.2 16.2 19" fill="none" stroke={GLAZE} strokeWidth="2.8" strokeLinecap="round" />
    </>
  ),
};

export type FoodIconName = PlanPeriod | "fig" | "plan" | "recipes" | "groceries" | "friends";

/** Decoration beside a word that says the same thing, so screen readers skip it. */
export function FoodIcon({ name, size = 22, onFig = false, className }: { name: FoodIconName; size?: number; /** On fig purple. */ onFig?: boolean; className?: string }) {
  return (
    <svg aria-hidden data-food-icon={name} width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} style={{ "--food-line": onFig ? GLAZE : SKIN } as CSSProperties}>
      {name === "friends" ? twoFiggs(size >= 64) : ART[name]}
    </svg>
  );
}
