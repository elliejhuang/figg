/**
 * A page can be seen and typed in before React wakes it up, and React then puts the box's first value back. It may do that
 * more than once, so what was typed is noted as it happens, on the box itself, for the page to read when it wakes. The
 * box's value alone won't do: browsers also fill boxes back in after Back, and that isn't anyone typing.
 */
type Noted = HTMLTextAreaElement & { typedEarly?: string; awake?: boolean };

export const NAME_BOX = "profile-name";

/** Runs in the page's head start, before anything can be typed (layout.tsx). If the page is left before it wakes, this sends the name. */
export const noteTyping = `addEventListener("input",function(e){var t=e.target;if(t.id==="${NAME_BOX}"&&!t.awake)t.typedEarly=t.value},true);addEventListener("pagehide",function(){var t=document.getElementById("${NAME_BOX}");if(t&&!t.awake&&t.typedEarly!=null)navigator.sendBeacon("/api/name",t.typedEarly)})`;

/** What was typed before the page woke, if anything. From here on the page looks after the box. */
export function takeTypedEarly(box: HTMLTextAreaElement | null) {
  if (!box) return undefined;
  const noted = box as Noted;
  noted.awake = true;
  return noted.typedEarly;
}

/** For a page that's closing, which is too late for anything that needs an answer. A busy browser can still drop it, so it's only a backup. */
export const sendNameOnTheWayOut = (name: string) => navigator.sendBeacon("/api/name", name);
