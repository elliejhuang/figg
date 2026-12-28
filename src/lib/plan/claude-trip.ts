/**
 * The trip to Claude and back: she copied the week for Claude, left Figg, and is expected back with a reply to paste.
 * Kept on the phone, because iOS can close Figg while she's in Claude and open it again on Plan.
 */
export const TRIP_KEY = "recipe-box:claude-trip@1";
/** Opens a new chat in the Claude app when it's installed, and the website when it isn't. No text in the address: the message is on the clipboard. */
export const CLAUDE_URL = "https://claude.ai/new";
/** The first line of what's copied for Claude, so it can be told from Claude's reply. */
export const COPY_TITLE = "My week check-in from Figg";
/** After this it's an old errand, and opening Figg shouldn't bring up a sheet about it. The box on Plan next week still works. */
const LASTS_MS = 3 * 60 * 60 * 1000;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
/** This phone's storage. Just asking for it throws where it's blocked, and then there's simply no trip. */
export function tripStore(): Store {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  }
}
type Trip = { copiedAt: number; left: boolean };

function read(store: Store, now: number): Trip | null {
  try {
    const t = JSON.parse(store.getItem(TRIP_KEY) ?? "null") as Trip | null;
    return typeof t?.copiedAt === "number" && now - t.copiedAt < LASTS_MS ? { copiedAt: t.copiedAt, left: t.left === true } : null;
  } catch {
    return null;
  }
}
function write(store: Store, trip: Trip) {
  try {
    store.setItem(TRIP_KEY, JSON.stringify(trip));
  } catch {}
}

/** Copied for Claude. Copying again starts over. */
export const startTrip = (store: Store, now: number) => write(store, { copiedAt: now, left: false });

/** Figg went out of sight. Only counts after a copy. */
export function leaveOnTrip(store: Store, now: number) {
  const trip = read(store, now);
  if (trip && !trip.left) write(store, { ...trip, left: true });
}

/** She closed the sheet, maybe because Claude is still writing. It asks again only once she has been away again. */
export function stayOnTrip(store: Store, now: number) {
  const trip = read(store, now);
  if (trip) write(store, { ...trip, left: false });
}

/** Whether she has copied, left, and hasn't pasted a reply or closed the sheet since. */
export const backFromTrip = (store: Store, now: number) => read(store, now)?.left === true;

export function endTrip(store: Store) {
  try {
    store.removeItem(TRIP_KEY);
  } catch {}
}
