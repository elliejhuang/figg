import { useState, type FormEvent } from "react";
import { Share, X } from "lucide-react";
import { FIG_COLOR } from "@/lib/app-icon";
import { FigBody } from "@/components/fig";
import { invite, takeBackInvite } from "@/lib/auth/actions";
import { inviteMessage } from "@/lib/auth/rules";
import { OFFLINE } from "./offline";

export type Invited = { id: number; email: string; name: string | null; joined: boolean };

/** An arm, with a dark edge so it shows on the fig it's round. */
const Arm = ({ d }: { d: string }) => (
  <>
    <path d={d} fill="none" stroke="#3a2142" strokeWidth="10.5" strokeLinecap="round" />
    <path d={d} fill="none" stroke="#8a6095" strokeWidth="7" strokeLinecap="round" />
  </>
);

/** Eyes shut, smiling. */
const Happy = () => (
  <g fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round">
    <path d="M33 59Q39 51.500 45 59" />
    <path d="M55 59Q61 51.500 67 59" />
    <path d="M45.500 65.500Q50 70.500 54.500 65.500" strokeWidth="3" />
  </g>
);

/** Two of the app icon's fig, cheek to cheek with an arm round each other (Ellie, Dec 27). */
function HuggingFigs({ className }: { className: string }) {
  return (
    <svg aria-hidden viewBox="0 0 157 97.500" className={className}>
      <g transform="translate(56 6) rotate(-10 50 90)">
        <FigBody />
        <g transform="translate(4 0)"><Happy /></g>
      </g>
      <Arm d="M128 83C113 92 92 92 74 80" />
      <g transform="translate(-1 6) rotate(10 50 90)">
        <FigBody />
        <Happy />
      </g>
      <Arm d="M28 82C44 95 78 96 101 82" />
      <path transform="translate(3.500 -4)" d="M74 14C70 8.500 62.500 11 64 17C65 21.500 70 24.500 74 28C78 24.500 83 21.500 84 17C85.500 11 78 8.500 74 14Z" fill={FIG_COLOR.ground} />
    </svg>
  );
}

/** Lined up with the button under it. */
const box = "-mx-4 block h-11 w-[calc(100%+2rem)] border-0 bg-transparent px-4 text-[16px] leading-6 placeholder:text-secondary focus:outline-none";
const round = "flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10 focus-visible:outline-white";

/** Inviting, and who has been, all on the card (Ellie, Dec 27: "should have your friend's email and the invite button already", and the figs "smaller, sitting on top of the invite button"). */
export function InviteCard({ invited, onToast }: { invited: Invited[]; onToast(text: string): void }) {
  const [friend, setFriend] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const share = async (to: Invited) => {
    const text = inviteMessage(window.location.origin, to.email, to.name);
    try {
      if (navigator.share) return await navigator.share({ text });
      await navigator.clipboard.writeText(text);
      onToast("Invite copied");
    } catch (e) {
      // Closing the share sheet isn't a problem to report.
      if ((e as Error).name !== "AbortError") setError("The invite couldn’t be shared from here.");
    }
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const { error: text } = await invite(friend, name).catch(() => OFFLINE);
    setBusy(false);
    if (text) return setError(text);
    setError(null);
    setFriend("");
    setName("");
    onToast("Invited. Send them the message.");
  };

  return (
    <section aria-labelledby="invite-card" className="mt-6 rounded-[28px] bg-[#3a2142] px-5 pt-4 pb-5 text-white">
      <h2 id="invite-card" className="text-[20px] leading-7 font-medium">Invite a friend</h2>
      <form onSubmit={add} noValidate>
        {/* Ellie, Dec 30: "when I invite a friend, it asks me what their name is", for the hello when they sign in. One box
            with a line in it, so the two read as one small thing to fill in (Dec 31: they looked "too thick and too closer together"). */}
        <div className="mt-3 rounded-btn bg-white px-4 text-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-white">
          <input
            aria-label="Their name"
            type="text"
            autoComplete="off"
            maxLength={40}
            placeholder="Their name"
            className={box}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div aria-hidden className="h-px bg-rule" />
          <input
            aria-label="Their email"
            aria-invalid={!!error}
            aria-describedby={error ? "invite-error" : undefined}
            type="email"
            inputMode="email"
            autoCapitalize="none"
            autoComplete="off"
            placeholder="Their email"
            className={box}
            value={friend}
            onChange={(e) => {
              setFriend(e.target.value);
              setError(null);
            }}
          />
        </div>
        {/* Sitting on the button: its top edge is right under them. */}
        <HuggingFigs className="mx-auto mt-3 -mb-px block w-24" />
        <button type="submit" disabled={busy} className="btn w-full border-transparent! bg-rose! text-ink">Invite</button>
      </form>
      {error && <p id="invite-error" role="alert" className="mt-2 text-[13px] leading-5 text-rose">{error}</p>}
      {invited.length > 0 && (
        <ul className="mt-3">
          {invited.map((p) => (
            <li key={p.id} className="flex min-h-14 items-center py-1.5 gap-1 border-b border-white/15 last:border-0">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] leading-5 font-medium">{p.name || p.email}</p>
                {!p.joined && p.name && <p className="truncate text-[13px] leading-[18px] text-white/75">{p.email}</p>}
                <p className="text-[13px] leading-[18px] text-white/75">{p.joined ? "Joined" : "Hasn’t joined yet"}</p>
              </div>
              {!p.joined && (
                <>
                  <button type="button" onClick={() => share(p)} aria-label={`Send the invite to ${p.email}`} className={round}>
                    <Share size={20} strokeWidth={1.75} />
                  </button>
                  <button type="button" onClick={() => takeBackInvite(p.id).catch(() => setError(OFFLINE.error))} aria-label={`Take back the invite to ${p.email}`} className={`${round} -mr-2`}>
                    <X size={20} strokeWidth={1.75} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
