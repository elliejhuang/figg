/** Ellie, Dec 30: "the corner rounding in plan next week is a little bit too much". Boxes on the page are 16px; what sits inside one is 12px. */
export const soft = "w-full resize-none [field-sizing:content] rounded-2xl bg-white px-5 py-4 text-[15px] leading-6 text-ink placeholder:text-secondary focus:outline-2 focus:outline-ink";
/** Where Claude's reply goes, on Plan next week and on the purple sheet. They look the same (Ellie, Dec 28). */
export const replyBox = `${soft} block max-h-[186px] min-h-[186px] font-mono !text-[13px] leading-5`;
export const REPLY_HINT = "Paste Claude's whole reply here";
/** What a field in About me is called. Darker and heavier than what's filled in under it, as on the iPhone's own grouped lists. */
export const fieldTitle = "text-[15px] leading-5 font-medium text-ink";
/** A white card on the purple page. */
export const sheet = "rounded-2xl bg-white p-5";
