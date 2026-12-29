/**
 * Some things live on the phone, not in the database: the check-in draft, the fig and its plate, the voice log, the Health
 * link. When someone else signs in on the same phone, theirs are put away under their id and the new person's come back.
 * This runs as the page starts, before anything reads them. Until accounts, everything on a phone was person 1's.
 */
export function swapDevice(person: string, store: Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">): boolean {
  const last = store.getItem("figg:person") || "1";
  if (last === person) return false;
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) keys.push(store.key(i)!);
  const move = (from: string, to: string) => {
    const value = store.getItem(from)!;
    // Removed first: a full phone has no room for two copies.
    store.removeItem(from);
    store.setItem(to, value);
  };
  const theirs = `figg:kept:${person}:`;
  for (const k of keys) if (k.startsWith("recipe-box:")) move(k, `figg:kept:${last}:${k}`);
  for (const k of keys) if (k.startsWith(theirs)) move(k, k.slice(theirs.length));
  store.setItem("figg:person", person);
  return true;
}

const FORGET = "figg:forget";
/** Set as an account is being deleted; unset if that fails. The sign-in page then clears what was theirs on the phone, once nothing is left open that could save it again. */
export function forgetOnLeave(on: boolean) {
  try {
    if (on) localStorage.setItem(FORGET, "1");
    else localStorage.removeItem(FORGET);
  } catch {}
}
export function forgetDevice() {
  try {
    if (!localStorage.getItem(FORGET)) return;
    for (const k of Object.keys(localStorage)) if (k.startsWith("recipe-box:")) localStorage.removeItem(k);
    localStorage.removeItem(FORGET);
  } catch {}
}
