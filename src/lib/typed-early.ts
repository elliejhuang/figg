/**
 * A page can be seen and typed in before React wakes it up, and React then puts the box's first value back. It may do that
 * more than once, so what was typed is noted as it happens, on the box itself, for the page to read when it wakes. The
 * box's value alone won't do: browsers also fill boxes back in after Back, and that isn't anyone typing.
 */
type Noted = HTMLTextAreaElement & { typedEarly?: string };

export const NAME_BOX = "profile-name";

/** Runs in the page's head start, before anything can be typed (layout.tsx). */
export const noteTyping = `document.addEventListener("input",function(e){var t=e.target;if(t.id==="${NAME_BOX}")t.typedEarly=t.value},true)`;

export const typedEarly = (box: HTMLTextAreaElement | null) => (box as Noted | null)?.typedEarly;
