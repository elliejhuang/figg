"use client";

import { EditSheet } from "../recipe-edit-sheets";
import { WEEK_WORDS, type WeekWords } from "@/lib/plan/checkin";

/** Ellie, Dec 27: "we should keep a history of those jic". What was in one box in the weeks before, newest first. */
export function PastNotes({ of, all, onClose }: { of: keyof WeekWords; all: { day: string; words: string }[]; onClose(): void }) {
  return (
    <div className="fixed inset-0 z-50">
      <EditSheet title={WEEK_WORDS.find(([key]) => key === of)![1]} onClose={onClose}>
        <ul className="divide-y divide-rule">
          {all.map((n) => (
            <li key={n.day} className="py-4">
              <h4 className="text-[13px] leading-5 font-medium text-secondary">
                {new Date(`${n.day}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
              </h4>
              <p className="mt-1 text-[15px] leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">{n.words}</p>
            </li>
          ))}
        </ul>
      </EditSheet>
    </div>
  );
}
