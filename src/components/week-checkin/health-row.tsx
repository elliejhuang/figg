"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { clsx } from "clsx";
import type { CheckinState } from "@/lib/plan/checkin";
import { HEALTH_KEY, NO_LINK, applyHealth, healthReader, isSynced, reviveLink, type HealthLink, type Synced } from "@/lib/plan/health";
import { Fold } from "./fold";
import { fieldTitle } from "./styles";

const PROBLEM: Record<string, string> = {
  empty: "Nothing found. In the Health app, tap your picture, then Apps, and allow Figg.",
  locked: "Unlock your iPhone and try again.",
};
const FAILED = "Apple Health isn’t available in this install.";

function save(link: HealthLink) {
  try {
    window.localStorage.setItem(HEALTH_KEY, JSON.stringify(link));
  } catch {}
}

/** Weight and activity from Apple Health. Only in the iPhone app; once on, it refreshes each time this page opens. */
export function useHealth(patch: (p: Partial<CheckinState>) => void) {
  const [shown, setShown] = useState(false);
  const [link, setLink] = useState(NO_LINK);
  const [status, setStatus] = useState("");
  // A step ahead of what's drawn, for a read that comes back after a tap.
  const latest = useRef(NO_LINK);
  const started = useRef(false);

  const keep = (next: HealthLink) => {
    latest.current = next;
    setLink(next);
    save(next);
  };

  async function read() {
    const reader = healthReader();
    if (!reader) return;
    setStatus("Reading…");
    const result = await reader().catch(() => ({ error: "failed" }));
    // Turned off while Apple's permission screen was up.
    if (!latest.current.on) return;
    if ("error" in result) return setStatus(PROBLEM[result.error] ?? FAILED);
    const next = applyHealth(result.data, latest.current);
    keep(next.link);
    patch(next.patch);
    setStatus(next.found ? "" : PROBLEM.empty);
  }

  useEffect(() => {
    if (started.current || !healthReader()) return;
    started.current = true;
    try {
      latest.current = reviveLink(window.localStorage.getItem(HEALTH_KEY));
    } catch {}
     
    setLink(latest.current);
    setShown(true);
    if (latest.current.on) void read();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);

  return {
    shown,
    on: link.on,
    status,
    /** Locked, because Health fills it in. */
    synced: (key: Synced) => shown && isSynced(link, key),
    /** Hers for now, with Health ready to take it back. */
    owned: (key: Synced) => shown && link.on && link.own.includes(key),
    toggle() {
      if (link.on) {
        keep(NO_LINK);
        setStatus("");
        return;
      }
      keep({ ...NO_LINK, on: true });
      void read();
    },
    own: (key: Synced) => keep({ ...latest.current, own: [...latest.current.own, key] }),
    giveBack(key: Synced) {
      keep({ ...latest.current, own: latest.current.own.filter((k) => k !== key) });
      void read();
    },
  };
}

export function HealthRow({ health: { shown, on, status, toggle } }: { health: ReturnType<typeof useHealth> }) {
  if (!shown) return null;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Apple Health"
      aria-describedby="health-status"
      onClick={toggle}
      className="flex w-full items-center gap-4 rounded-xl py-3.5 text-left text-ink focus-visible:outline-2 focus-visible:outline-ink"
    >
      <span className="min-w-0 flex-1">
        <span className={clsx(fieldTitle, "flex items-center gap-1.5")}>Apple Health<HealthHeart /></span>
        <span id="health-status" role="status" className="mt-0.5 block text-[13px] leading-5 text-secondary">{status || "Fills in your activity and weight"}</span>
      </span>
      <span aria-hidden className={clsx("flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 motion-reduce:transition-none", on ? "bg-fig" : "bg-ink/15")}>
        <span className={clsx("size-6 rounded-full bg-white transition-transform duration-200 motion-reduce:transition-none", on && "translate-x-5")} />
      </span>
    </button>
  );
}

/** The Health app's own heart: these colours are read off its icon, red at the top and pink at the point. */
function HealthHeart() {
  const id = useId();
  return (
    <svg aria-hidden data-health-heart width={14} height={14} viewBox="0 0 24 24" className="shrink-0">
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ff314d" />
        <stop offset="0.45" stopColor="#ff4470" />
        <stop offset="1" stopColor="#ff75b2" />
      </linearGradient>
      <path fill={`url(#${id})`} d="M12 21.6C5.400 17.200 1.500 13.100 1.500 8.400 1.500 5 4.100 2.600 7.200 2.600c2 0 3.800 1 4.800 2.700 1-1.700 2.800-2.700 4.800-2.700 3.100 0 5.700 2.400 5.700 5.800 0 4.700-3.900 8.800-10.500 13.200Z" />
    </svg>
  );
}

/** A value Health keeps up to date (Ellie, Dec 27: "an extra step so it shows that that's kind of locked"). Tap it, then choose to fill it in yourself. */
export function SyncedRow({ id, label, onOwn, children }: { id: string; label: string; onOwn(): void; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div data-synced={id}>
      <button type="button" aria-expanded={open} aria-controls={`${id}-synced`} onClick={() => setOpen((o) => !o)} className="block w-full rounded-xl py-3.5 text-left text-ink focus-visible:outline-2 focus-visible:outline-ink">
        <span className="flex items-center justify-between gap-4">
          <span className={fieldTitle}>{label}</span>{" "}
          <ChevronDown aria-hidden size={20} strokeWidth={1.75} className={clsx("shrink-0 text-secondary transition-transform duration-300 motion-reduce:transition-none", open && "rotate-180")} />
        </span>
        <span className="mt-1 block text-[15px] leading-6">{children}</span>{" "}
        {/* Under the value it's about, on the same edge as everything else (Ellie, Dec 27: it "looks like it's on a different line from activity"). */}
        <span className="mt-1 flex items-center gap-1.5 text-[13px] leading-5 text-secondary"><HealthHeart />From Apple Health</span>
      </button>
      <Fold id={`${id}-synced`} open={open}>
        <button type="button" onClick={onOwn} className="btn mb-4 w-full">Fill it in myself</button>
      </Fold>
    </div>
  );
}

export function UseHealth({ onClick }: { onClick(): void }) {
  return (
    <button type="button" onClick={onClick} className="-mt-2 mb-1 inline-flex min-h-11 items-center gap-1.5 text-[13px] leading-5 font-medium">
      <HealthHeart />
      Use Apple Health
    </button>
  );
}
