import type { CSSProperties, ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { clsx } from "clsx";
import { FLESH, GLAZE, LEAF, MAUVE, ROSE, SKIN } from "./plate";

const YOLK = "#f4b860";
const ink = { stroke: SKIN, strokeWidth: 2.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

/** Painted like the meals' icons (food-icons.tsx): a few bold shapes in a fig-skin line. */
const ART = {
  /** A camera. */
  photo: (
    <>
      <path d="M10.4 13.6L15.2 13.4C16.4 13.4 17 12.8 17.6 11.6L18.8 9.2C19.4 8 20.2 7.6 21.4 7.6L27 7.6C28.2 7.6 29 8 29.6 9.2L30.8 11.6C31.4 12.8 32 13.4 33.2 13.4L38 13.6C41.4 13.8 43.2 15.6 43.4 19C43.8 24.6 43.8 30 43.2 35.2C42.8 38.6 41 40.2 37.6 40.4C28.6 41 19.4 41 10.4 40.4C7 40.2 5.2 38.4 5 35.2C4.4 30 4.4 24.6 4.8 19C5 15.6 7 13.8 10.4 13.6Z" fill={ROSE} {...ink} />
      <path d="M24.2 18.4C29.4 18.4 33 21.8 33 26.8C33 31.8 29.4 35.4 24.2 35.4C19 35.4 15.4 31.8 15.4 26.8C15.4 21.8 19 18.4 24.2 18.4Z" fill={GLAZE} {...ink} />
      <path d="M24.2 23.4C26.6 23.4 28 24.8 28 26.9C28 29 26.6 30.5 24.2 30.5C21.8 30.5 20.4 29 20.4 26.9C20.4 24.8 21.8 23.4 24.2 23.4Z" fill={MAUVE} />
    </>
  ),
  /** Two links of a chain. */
  link: (
    <g transform="rotate(-38 24 24)">
      <path d="M12.6 15.4L20.4 15.2C25.4 15.2 29 18.8 29 23.9C29 29.2 25.4 32.8 20.4 32.8L12.6 32.6C7.6 32.6 4 29 4 24C4 19 7.6 15.4 12.6 15.4Z" fill="none" stroke={SKIN} strokeWidth="9.4" />
      <path d="M12.6 15.4L20.4 15.2C25.4 15.2 29 18.8 29 23.9C29 29.2 25.4 32.8 20.4 32.8L12.6 32.6C7.6 32.6 4 29 4 24C4 19 7.6 15.4 12.6 15.4Z" fill="none" stroke={FLESH} strokeWidth="4.2" />
      <path d="M27.6 15.4L35.4 15.2C40.4 15.2 44 18.8 44 23.9C44 29.2 40.4 32.8 35.4 32.8L27.6 32.6C22.6 32.6 19 29 19 24C19 19 22.6 15.4 27.6 15.4Z" fill="none" stroke={SKIN} strokeWidth="9.4" />
      <path d="M27.6 15.4L35.4 15.2C40.4 15.2 44 18.8 44 23.9C44 29.2 40.4 32.8 35.4 32.8L27.6 32.6C22.6 32.6 19 29 19 24C19 19 22.6 15.4 27.6 15.4Z" fill="none" stroke={YOLK} strokeWidth="4.2" />
    </g>
  ),
  /** A page of writing with its corner turned. */
  text: (
    <>
      <path d="M13.4 4.8L29.4 4.6L39.6 14.8C40 23 40 31.2 39.4 38.4C39.2 41.6 37.6 43.2 34.4 43.4C27.4 43.8 20.4 43.8 13.6 43.4C10.4 43.2 8.8 41.6 8.6 38.4C8 28.8 8 19.2 8.6 9.6C8.8 6.4 10.2 4.8 13.4 4.8Z" fill={GLAZE} {...ink} />
      <path d="M29.2 4.8C29 8.2 29 11 29.4 14.6C32.8 15 36 15 39.4 14.8Z" fill={LEAF} {...ink} />
      <path d="M15.8 23.2H31.8M15.8 32.2H26.4" fill="none" stroke={FLESH} strokeWidth="3.6" strokeLinecap="round" />
    </>
  ),
  /** A pencil. */
  type: (
    <g transform="rotate(45 24 24)">
      <path d="M18 9.4C18 6 20 4 24 4C28 4 30 6 30 9.4L30 35L24 45.6L18 35Z" fill={YOLK} {...ink} />
      <path d="M18 9.4C18 6 20 4 24 4C28 4 30 6 30 9.4L30 13.4H18Z" fill={FLESH} {...ink} />
      <path d="M18 34.6H30L24 45.6Z" fill={GLAZE} {...ink} />
    </g>
  ),
};

/** The ways to bring a recipe in. One calm color for all of them, with an icon painted like the meals' (Ellie, Dec 31: "the colors and icon look a bit off"). */
const LABEL = { photo: "Scan a photo", link: "Paste a link", text: "Paste text", type: "Type it myself" };
export type AddWay = keyof typeof LABEL;

/** For whatever carries it: a button, a link, or a label for a file input. */
export const addWayClass = (className?: string) =>
  clsx("flex min-h-15 cursor-pointer items-center gap-3 rounded-btn bg-lilac px-3 text-left text-[15px] leading-5 font-medium text-ink hover:brightness-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink", className);

/** What's in it. `children` stands in for its name, as while a photo is being read. */
export function AddWayFace({ way, busy = false, children }: { way: AddWay; busy?: boolean; children?: ReactNode }) {
  return (
    <>
      <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full text-fig" style={{ backgroundColor: GLAZE } as CSSProperties}>
        {busy ? <Loader2 size={20} strokeWidth={2} className="animate-spin" /> : <svg data-add-icon={way} width={26} height={26} viewBox="0 0 48 48" fill="none">{ART[way]}</svg>}
      </span>
      {children ?? LABEL[way]}
    </>
  );
}
