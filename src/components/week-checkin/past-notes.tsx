"use client";

import { EditSheet } from "../recipe-edit-sheets";
import { WEEK_WORDS, type WeekNote } from "@/lib/plan/checkin";

/** Ellie, Dec 27: "we should keep a history of those jic". What she wrote in the weeks before, newest first, to look back at. */
export function PastNotes({ all, onClose }: { all: WeekNote[]; onClose(): void }) {
  return (
    <div className="fixed inset-0 z-50">
      <EditSheet title="Past notes" onClose={onClose}>
        <ul className="divide-y divide-rule">
          {all.map((n) => (
            <li key={n.day} className="py-4">
              <h4 className="text-[13px] leading-5 font-medium text-secondary">
                {new Date(`${n.day}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
              </h4>
              {WEEK_WORDS.filter(([key]) => n[key]).map(([key, label]) => (
                <div key={key} className="mt-2">
                  <p className="text-[13px] leading-5 font-medium text-fig">{label}</p>
                  <p className="text-[15px] leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">{n[key]}</p>
                </div>
              ))}
            </li>
          ))}
        </ul>
      </EditSheet>
    </div>
  );
}
