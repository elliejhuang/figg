import type { ReactNode } from "react";
import { Camera, Link2, Loader2, Type, type LucideIcon } from "lucide-react";
import { clsx } from "clsx";
import { GLAZE } from "./plate";

/** The ways to bring a recipe in, in the meal cards' colors with the icon on a little plate (Ellie, Dec 30: the old buttons "feel old"). */
const WAYS: Record<AddWay, { label: string; Icon: LucideIcon; color: string }> = {
  photo: { label: "Scan a photo", Icon: Camera, color: "bg-honey" },
  link: { label: "Paste a link", Icon: Link2, color: "bg-blush" },
  text: { label: "Paste text", Icon: Type, color: "bg-lilac" },
};
export type AddWay = "photo" | "link" | "text";

/** For whatever carries it: a button, a link, or a label for a file input. */
export const addWayClass = (way: AddWay, className?: string) =>
  clsx("flex min-h-14 cursor-pointer items-center gap-2.5 rounded-btn px-3 text-left text-[15px] leading-5 font-medium text-ink hover:brightness-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink", WAYS[way].color, className);

/** What's in it. `children` stands in for its name, as while a photo is being read. */
export function AddWayFace({ way, busy = false, children }: { way: AddWay; busy?: boolean; children?: ReactNode }) {
  const { label, Icon } = WAYS[way];
  return (
    <>
      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full text-fig" style={{ backgroundColor: GLAZE }}>
        {busy ? <Loader2 size={18} strokeWidth={2} className="animate-spin" /> : <Icon size={18} strokeWidth={2} />}
      </span>
      {children ?? label}
    </>
  );
}
