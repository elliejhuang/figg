"use client";

/** What voice mode heard and said on this device, newest first, to read or copy when an answer was wrong. */
import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { clsx } from "clsx";
import { X } from "lucide-react";
import { isNativeApp } from "@/lib/voice/use-voice";
import { headsetMic, phoneWith, setHeadsetMic } from "@/lib/voice/phone-app";
import { readLog, turnText, type Turn } from "@/lib/voice/voice-log";

/** Which app this is matters when something goes wrong: the site updates by itself, and the app only when it's installed again. */
function device(): string {
  if (!isNativeApp()) return "Opened in a browser, not the iPhone app.";
  if (phoneWith("open-mic")) return "iPhone app, with locked-phone timers and a microphone that stays open.";
  const app = (window as unknown as { __myTableNative?: { readHealth?: unknown } }).__myTableNative;
  return app?.readHealth ? "iPhone app, with the Silent mode fix." : "iPhone app from before the Silent mode fix. Install it again from the Mac to get it.";
}

/** Only in an app that can do it. Off at first: with it on, music and replies sound like a phone call too. */
function HeadsetSwitch() {
  const [on, setOn] = useState(headsetMic);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Use the AirPods microphone"
      aria-describedby="headset-says"
      onClick={() => {
        setHeadsetMic(!on);
        setOn(!on);
      }}
      className="mt-5 flex w-full items-center gap-4 rounded-[20px] bg-white px-4 py-3.5 text-left focus-visible:outline-2 focus-visible:outline-ink"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] leading-6 font-medium">Use the AirPods microphone</span>
        <span id="headset-says" className="mt-0.5 block text-[13px] leading-5 text-fig">Hears you from across the kitchen, but music and replies sound like a phone call.</span>
      </span>
      <span aria-hidden className={clsx("flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 motion-reduce:transition-none", on ? "bg-fig" : "bg-ink/15")}>
        <span className={clsx("size-6 rounded-full bg-white transition-transform duration-200 motion-reduce:transition-none", on && "translate-x-5")} />
      </span>
    </button>
  );
}

type Seen = { turns: Turn[]; device: string };
let seen: Seen | null = null;
const read = () => (seen ??= { turns: readLog().reverse(), device: device() });
const subscribe = () => () => {
  seen = null;
};

export function VoiceLog() {
  const router = useRouter();
  const log = useSyncExternalStore(subscribe, read, () => null);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  if (!log) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText([log.device, ...log.turns.map(turnText)].join("\n\n"));
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  };

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-paper text-ink">
      <main className="mx-auto w-full max-w-md px-6 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(12px+env(safe-area-inset-top))]">
        <div className="flex items-start gap-2">
          <h1 className="min-w-0 flex-1 pt-2 text-[20px] font-semibold leading-7 tracking-[-0.01em]">What voice mode heard</h1>
          <button
            type="button"
            aria-label="Close"
            onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
            className="-mr-3 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-black/[0.05]"
          >
            <X size={20} strokeWidth={1.75} />
          </button>
        </div>
        <p className="mt-1 text-[15px] leading-5 text-fig">Kept on this phone only. {log.device}</p>
        {phoneWith("headset-mic") && <HeadsetSwitch />}
        {log.turns.length === 0 ? (
          <p className="mt-6 text-[17px] leading-6 text-fig">Nothing yet. Ask voice mode something first.</p>
        ) : (
          <>
            <button type="button" onClick={copy} className="mt-4 h-11 rounded-btn bg-black/[0.05] px-4 text-[15px] font-medium leading-5">
              {copied === "yes" ? "Copied" : copied === "no" ? "Couldn't copy. Try again" : "Copy the log"}
            </button>
            <ul role="list" className="mt-4 space-y-5">
              {log.turns.map((t, i) => (
                <li key={`${t.at}-${i}`} className="whitespace-pre-line text-[15px] leading-6 [overflow-wrap:anywhere]">
                  {turnText(t)}
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </div>
  );
}
