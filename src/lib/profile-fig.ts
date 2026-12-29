import { FIG_COLOR } from "./app-icon";

/** What each part of her own fig can be. The first of each is the app icon's, so a fig nobody has touched is Figg. */
export const FIG_PARTS = {
  skin: { purple: FIG_COLOR.skin, blue: "#3f5a86", green: "#6f8f5a", honey: "#cf9233", berry: "#a8405f", brown: "#7a4e3e" },
  inside: { red: FIG_COLOR.flesh, pink: "#f08fa3", orange: "#e98350", yellow: "#efbd4b", lilac: "#a287c0", green: "#9dba7c" },
  background: { rose: FIG_COLOR.ground, honey: "#fbeac2", sage: "#dde8d0", sky: "#cfe2f1", lilac: "#e8d8ee", peach: "#fbd3b6" },
} as const;
/** Seeds are a paler version of the inside they sit in. */
const SEED: Record<keyof (typeof FIG_PARTS)["inside"], string> = { red: FIG_COLOR.seed, pink: "#fbc6cf", orange: "#f8b48d", yellow: "#fbe3a3", lilac: "#cfbde2", green: "#cfe0b6" };

export type FigPart = keyof typeof FIG_PARTS;
export type PageColor = keyof (typeof FIG_PARTS)["background"];
/** `page` is the colour behind her profile, or null while it matches the fig's own background. */
export type ProfileFig = { [P in FigPart]: keyof (typeof FIG_PARTS)[P] } & { page: PageColor | null };

export const FIGG: ProfileFig = { skin: "purple", inside: "red", background: "rose", page: null };

/** The fig as saved on this device. Anything it doesn't know goes back to Figg's own. */
export function readFig(saved: string | null): ProfileFig {
  let o: Record<string, unknown> = {};
  try {
    o = (JSON.parse(saved ?? "") as Record<string, unknown> | null) ?? {};
  } catch {}
  const known = <P extends FigPart>(part: P) => (typeof o[part] === "string" && Object.hasOwn(FIG_PARTS[part], o[part]) ? o[part] : FIGG[part]) as ProfileFig[P];
  const page = typeof o.page === "string" && Object.hasOwn(FIG_PARTS.background, o.page) ? (o.page as PageColor) : null;
  return { skin: known("skin"), inside: known("inside"), background: known("background"), page };
}

export const figColors = (fig: ProfileFig) => ({
  ...FIG_COLOR,
  skin: FIG_PARTS.skin[fig.skin],
  flesh: FIG_PARTS.inside[fig.inside],
  seed: SEED[fig.inside],
  ground: FIG_PARTS.background[fig.background],
});

export const pageColor = (fig: ProfileFig) => FIG_PARTS.background[fig.page ?? fig.background];
