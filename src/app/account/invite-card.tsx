import { FIG_COLOR } from "@/lib/app-icon";
import { FigBody } from "@/components/fig";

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
    <svg aria-hidden viewBox="0 0 157 104" className={className}>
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

/** Opens the invite sheet. */
export function InviteCard({ onInvite }: { onInvite(): void }) {
  return (
    <section aria-labelledby="invite-card" className="mt-6 rounded-[28px] bg-[#3a2142] p-5 text-white">
      <div className="flex min-h-26 items-start justify-between gap-3">
        <h2 id="invite-card" className="text-[20px] leading-7 font-medium">Invite a friend</h2>
        <HuggingFigs className="-mt-1 -mr-2 w-40 shrink-0" />
      </div>
      <button type="button" aria-label="Invite a friend" onClick={onInvite} className="btn mt-3 w-full border-transparent! bg-rose! text-ink">Invite</button>
    </section>
  );
}
