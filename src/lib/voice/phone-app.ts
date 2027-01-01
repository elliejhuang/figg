/** The iPhone app's side (ios/MyTable/bridge.js). Each feature is there only if the installed app has it: the site updates by itself, and the app only when it's installed again. */
export type PhoneFeature = "timer" | "open-mic" | "talk-over" | "headset-mic";
type PhoneApp = {
  features?: PhoneFeature[];
  setTimer(key: string, at: number, title: string): Promise<"alarm" | "notification" | "denied" | "cleared">;
  clearTimer(key: string): void;
  closeMic(): void;
};

/** The app, if it's open in one that can do this. */
export function phoneWith(feature: PhoneFeature): PhoneApp | null {
  if (typeof window === "undefined") return null;
  const app = (window as unknown as { __myTableNative?: PhoneApp }).__myTableNative;
  return app?.features?.includes(feature) ? app : null;
}

const HEADSET_KEY = "recipe-box:headset-mic@1";
/** Whether to listen through her headphones. Off unless she turns it on, since everything in them then sounds like a phone call. */
export function headsetMic(): boolean {
  try {
    return localStorage.getItem(HEADSET_KEY) === "on";
  } catch {
    return false;
  }
}
export function setHeadsetMic(on: boolean) {
  try {
    if (on) localStorage.setItem(HEADSET_KEY, "on");
    else localStorage.removeItem(HEADSET_KEY);
  } catch {
    /* No storage: the phone's own microphone it is. */
  }
}

/* -------------------------------------------------------------------- Timers --- */

const RINGS_KEY = "recipe-box:phone-rings@1";
/** What the app was last told about each meal, so saving her place in the recipe doesn't set the same alarm again. */
const told = new Map<number, number | null>();

const rings = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(RINGS_KEY) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
};
function note(mealId: number, end: number | null) {
  try {
    const all = rings();
    if (end === null) delete all[mealId];
    else all[mealId] = end;
    localStorage.setItem(RINGS_KEY, JSON.stringify(all));
  } catch {
    /* It may ring twice, which beats not at all. */
  }
}

/** Keeps the phone's alarm in step with a meal's timer, so it rings with the phone locked. */
export function syncPhoneTimer(mealId: number, end: number | null, title: string) {
  const app = phoneWith("timer");
  // One that has gone off is left alone: the phone is ringing, or has. Dismissing it here clears both.
  if (!app || (end !== null && end <= Date.now()) || told.get(mealId) === end) return;
  told.set(mealId, end);
  note(mealId, null);
  if (end === null) return app.clearTimer(String(mealId));
  void app.setTimer(String(mealId), end, title).then((how) => {
    // A notification can be muted by the Silent switch, so only an alarm counts as having rung.
    if (how === "alarm" && told.get(mealId) === end) note(mealId, end);
  });
}

/**
 * The phone's alarm has already rung for this timer, so the page shows "Time's up" without ringing again. With Figg on screen
 * the page rings on time and the app takes its alarm back, so only a page that wakes up later than that counts.
 */
export const phoneRang = (mealId: number, end: number) => rings()[mealId] === end && Date.now() - end > 4000;
