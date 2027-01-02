"use client";

/**
 * Feedback r8: the recipe sheet is always editable, "make it so it's always editable" instead of an Edit button.
 * Everything looks like plain text until it's tapped, and saves when it's left.
 */
import { type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown, Minus, Plus, X } from "lucide-react";
import { clsx } from "clsx";
import type { Ingredient } from "@/db/schema";
import { shortenAmount, splitAmount } from "@/lib/parse-ingredient";
import { forServings, portion, share, unportion } from "@/lib/portion";
import { choiceSlots } from "@/lib/slots";
import { DatedNote } from "./last-note";
import type { LastNote, VariantLine } from "@/lib/plan/types";
import { foodKey, shortName } from "@/lib/plan/variant";
import { Fold } from "./week-checkin/fold";

/** Text that turns into a field where it stands. `onSave` runs only when it changed; a refused value (false) puts the old one back. */
export function InlineText({ label, value, onSave, className, placeholder, twoLines, pill, lines }: { label: string; value: string; onSave(next: string): void | false; className?: string; placeholder?: string; /** Longer than two lines, it ends in "…" until it's tapped. */ twoLines?: boolean; /** A filled pill, for a short value that wouldn't otherwise look like a field. */ pill?: boolean; /** Return starts a new line instead of saving. */ lines?: boolean }) {
  const [text, setText] = useState(value);
  const [from, setFrom] = useState(value);
  const el = useRef<HTMLTextAreaElement>(null);
  if (from !== value) {
    setFrom(value);
    setText(value);
  }
  useLayoutEffect(() => {
    const e = el.current;
    if (!e) return;
    const fit = () => {
      e.style.height = "0";
      e.style.height = `${e.scrollHeight}px`;
    };
    fit();
    // Wraps differently once the width settles or changes.
    let w = e.offsetWidth;
    const ro = new ResizeObserver(() => {
      if (e.offsetWidth === w) return;
      w = e.offsetWidth;
      fit();
    });
    ro.observe(e);
    return () => ro.disconnect();
  }, [text]);
  const field = (
    <textarea
      ref={el}
      rows={1}
      aria-label={label}
      placeholder={placeholder}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (lines || e.key !== "Enter" || e.nativeEvent.isComposing) return;
        e.preventDefault();
        e.currentTarget.blur();
      }}
      onBlur={() => {
        const next = text.trim();
        if (next === value.trim()) setText(value);
        else if (onSave(next) === false) setText(value);
      }}
      className={clsx(
        "peer block resize-none overflow-hidden border-0 [overflow-wrap:anywhere] placeholder:text-fig focus:outline-none",
        pill ? "rounded-lg bg-white/60 px-2 py-1 focus:bg-white" : "rounded-[4px] bg-transparent p-0 focus:bg-white/55 focus:shadow-[0_0_0_6px_rgba(255,255,255,0.55)]",
        twoLines && "max-h-[2lh] not-focus:!text-transparent focus:max-h-none",
        className,
      )}
    />
  );
  if (!twoLines) return field;
  return (
    <span className="relative block">
      {field}
      <span aria-hidden className={clsx("pointer-events-none absolute inset-0 line-clamp-2 [overflow-wrap:anywhere] peer-focus:hidden", className)}>
        {text}
      </span>
    </span>
  );
}

/** The blank last line: type, press return, and it joins the list. */
function AddLine({ label, placeholder = label, onAdd }: { label: string; placeholder?: string; onAdd(line: string): void }) {
  const [text, setText] = useState("");
  const add = () => {
    const line = text.trim();
    setText("");
    if (line) onAdd(line);
  };
  return (
    <span className="flex min-w-0 flex-1 items-center gap-1.5">
      <Plus aria-hidden size={16} strokeWidth={1.75} className="shrink-0 text-fig" />
      <input
        aria-label={label}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && add()}
        onBlur={add}
        className="h-11 min-w-0 flex-1 rounded-[4px] border-0 bg-transparent p-0 text-[15px] leading-5 text-ink placeholder:text-fig focus:outline-none"
      />
    </span>
  );
}

/** One field for both; the example says so. */
export const ADD_INGREDIENT = "Add ingredient, like 2 tbsp olive oil";

const amountCls = "w-[84px] shrink-0 text-[15px] leading-5 text-fig tabular-nums";

export type IngredientEdits = {
  choose(option: Ingredient): void;
  change(row: Ingredient, line: string): void;
  remove(row: Ingredient): void;
  add(line: string): void;
  addSwap(row: Ingredient, line: string): void;
  /** A side becomes part of the recipe. */
  include(row: Ingredient): void;
};

/** Rows and edits for what's on screen, which can be a share of the recipe. What's saved is always for everything it makes. */
function sharing(rows: Ingredient[], variants: VariantLine[], edits: IngredientEdits, by: number) {
  const own = new Map(rows.map((r) => [r.id, r]));
  const of = (r: Ingredient) => own.get(r.id) ?? r;
  return {
    rows: rows.map((r) => ({ ...r, raw: portion(r.raw, by) })),
    variants: variants.map((v) => ({ ...v, changes: v.changes.map((c) => ({ ...c, ...("line" in c && { line: portion(c.line, by) }), ...("out" in c && { out: portion(c.out, by) }) })) as VariantLine["changes"] })),
    edits: {
      choose: (r) => edits.choose(of(r)),
      change: (r, line) => edits.change(of(r), unportion(line, of(r).raw, by)),
      remove: (r) => edits.remove(of(r)),
      add: (line) => edits.add(portion(line, 1 / by)),
      addSwap: (r, line) => edits.addSwap(of(r), portion(line, 1 / by)),
      include: (r) => edits.include(of(r)),
    } satisfies IngredientEdits,
  };
}

export function SheetIngredients({ rows: saved, servings, onServings, edits: save, variants: planned, onSplit }: { /** What it was planned with on some days. */ variants: VariantLine[]; onSplit: Split; rows: Ingredient[]; servings: number; onServings(n: number): void; edits: IngredientEdits }) {
  const { rows, variants, edits } = sharing(saved, planned, save, share(servings));
  // A plain ingredient that isn't part of the recipe is a side.
  const all = choiceSlots(rows);
  const slots = all.filter((s) => s.options.length > 1 || s.options[0].selected);
  // Each swap goes under the ingredient it stands in for. One whose ingredient has been taken off since still needs a place.
  const placed = new Map<string, Under[]>();
  const homeless: VariantLine[] = [];
  for (const v of variants) {
    for (const c of v.changes) {
      if (c.kind === "add") continue;
      const slot = slots.find((s) => s.options.some((o) => o.raw === c.out)) ?? slots.find((s) => s.options.some((o) => foodKey(o.raw) === foodKey(c.out)));
      if (slot) placed.set(slot.name, [...(placed.get(slot.name) ?? []), { variant: v, food: c.kind === "swap" ? c.line : null }]);
      else if (!homeless.includes(v)) homeless.push(v);
    }
  }
  const sides = variants.filter((v) => v.changes.some((c) => c.kind === "add") && !homeless.includes(v));
  const onDays = new Set(sides.flatMap((v) => v.changes.flatMap((c) => (c.kind === "add" ? [foodKey(c.line)] : []))));
  const kept = all.filter((s) => s.options.length === 1 && !s.options[0].selected && !onDays.has(foodKey(s.options[0].raw))).map((s) => s.options[0]);
  return (
    <>
      {slots.length > 0 && <p data-servings aria-live="polite" className="pt-1 text-[13px] leading-5 text-fig">{forServings(servings)}</p>}
      <ul>
        {slots.map(({ name, options }) =>
          // By its name, so removing the first option doesn't close the ones being edited.
          options.length > 1 ? <Choice key={`choice ${name}`} options={options} edits={edits} under={placed.get(name)} onSplit={onSplit} /> : <Line key={options[0].id} row={options[0]} edits={edits} under={placed.get(name)} onSplit={onSplit} />,
        )}
      </ul>
      {/* Ellie, Dec 26: at the left edge, under the amounts, with an example, so it's clear the amount goes in here too. */}
      <div className="flex">
        <AddLine label="Add an ingredient" placeholder={ADD_INGREDIENT} onAdd={edits.add} />
      </div>
      <Extras title="Sides" lines={sides} kept={kept} edits={edits} onSplit={onSplit} />
      <Extras title="Swaps" lines={homeless} onSplit={onSplit} />
      <Servings value={servings} onChange={onServings} />
    </>
  );
}

/** Feedback r9: "make it more obvious that you can type in an amount": a pill to tap, and it says so when it's empty.
 *  "Amount" for one row: shown short ("2 tbsp"), kept as written unless it's changed. */
function Amount({ row, onLine }: { row: Ingredient; onLine(line: string): void }) {
  const { amount, rest } = splitAmount(row.raw);
  return (
    // The pill is 28px tall; the label around it takes a tap over the row's whole height.
    <label className="-my-2 block shrink-0 py-2">
      <InlineText label="Amount" value={shortenAmount(amount)} onSave={(a) => onLine(`${a} ${amount ? rest : row.raw}`.trim())} placeholder="Amount" pill className={amountCls} />
    </label>
  );
}

type Split = { busy: boolean; run(v: VariantLine): void };
/** One planned change to an ingredient: the food that took its place, or null when it was left out. */
type Under = { variant: VariantLine; food: string | null };

const shortDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const whenOf = (v: VariantLine) => `${v.made ? "Made" : "Planned"} ${shortDay(v.date)}`;

/** Ellie, Dec 30: "Swap should go under the item it's swapping out". */
function UnderNote({ under, chosen }: { under: Under[] | undefined; chosen: string }) {
  const foods = [...new Set((under ?? []).filter((u) => !u.food || foodKey(u.food) !== foodKey(chosen)).map((u) => (u.food ? shortName(u.food) : "none")))];
  return foods.length ? <span data-swap-note className="block text-[13px] leading-5 text-fig [overflow-wrap:anywhere]">or {foods.join(", ")}</span> : null;
}

function SplitButton({ variant, onSplit }: { variant: VariantLine; onSplit: Split }) {
  return (
    <button type="button" disabled={onSplit.busy} aria-label={`Make it its own recipe: ${variant.label}`} onClick={() => onSplit.run(variant)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-sm text-left text-[13px] leading-5 text-fig focus-visible:outline-ink disabled:opacity-50">
      <span>{whenOf(variant)}</span>
      <span className="shrink-0 font-medium text-ink underline-offset-4 hover:underline">Make it its own recipe</span>
    </button>
  );
}

function Extras({ title, lines, kept = [], edits, onSplit }: { title: string; lines: VariantLine[]; /** Sides of the recipe itself, from one merged into it. */ kept?: Ingredient[]; edits?: IngredientEdits; onSplit: Split }) {
  if (!lines.length && !kept.length) return null;
  return (
    <section aria-label={title} className="mt-4">
      <h3 className="text-[13px] leading-5 text-fig">{title}</h3>
      <ul>
        {lines.map((v) => (
          <Extra key={v.mealId} lines={v.changes.flatMap((c) => (c.kind === "add" ? [c.line] : []))} label={title === "Swaps" ? v.label : undefined}>
            <SplitButton variant={v} onSplit={onSplit} />
          </Extra>
        ))}
        {edits && kept.map((row) => (
          <Extra key={`kept ${row.id}`} lines={[row.raw]}>
            <span className="flex min-h-11 items-center justify-between gap-3 text-[13px] leading-5">
              <button type="button" aria-label={`Remove ${shortName(row.raw)}`} onClick={() => edits.remove(row)} className="min-h-11 rounded-sm text-fig underline-offset-4 hover:underline focus-visible:outline-ink">Remove</button>
              <button type="button" aria-label={`Add ${shortName(row.raw)} to the recipe`} onClick={() => edits.include(row)} className="min-h-11 rounded-sm font-medium text-ink underline-offset-4 hover:underline focus-visible:outline-ink">Add to the recipe</button>
            </span>
          </Extra>
        ))}
      </ul>
    </section>
  );
}

/** Ellie, Dec 30: "sides should look more clean". A side is a row like the ingredients above it, and the rest opens under it, so the only plus is Add ingredient's. */
function Extra({ lines, label, children }: { lines: string[]; /** Said instead of the lines. */ label?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const one = !label && lines.length === 1 ? splitAmount(lines[0]) : null;
  return (
    <li>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} className="flex min-h-11 w-full items-center gap-2.5 rounded-sm py-2 text-left focus-visible:outline-ink">
        {one?.amount && <span className={clsx(amountCls, "px-2")}>{shortenAmount(one.amount)}</span>}
        <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[15px] leading-5 text-ink">
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{label ?? (one ? one.rest : lines.map(shortName).join(" and "))}</span>
          <ChevronDown aria-hidden size={16} strokeWidth={1.75} className={clsx("shrink-0 text-fig transition-transform duration-300 motion-reduce:transition-none", open && "rotate-180")} />
        </span>
      </button>
      <Fold id={id} open={open}>
        <div className={clsx("pb-2", one?.amount && "pl-[94px]")}>
          {children}
        </div>
      </Fold>
    </li>
  );
}

function Line({ row, edits, under, onSplit }: { row: Ingredient; edits: IngredientEdits; under?: Under[]; onSplit: Split }) {
  const { amount, rest } = splitAmount(row.raw);
  const [active, setActive] = useState(false);
  const id = useId();
  return (
    <li onFocus={() => setActive(true)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setActive(false)}>
      <Row amount={<Amount row={row} onLine={(l) => edits.change(row, l)} />}>
      <div className="min-w-0 flex-1 self-center">
        <InlineText
          label="Ingredient"
          value={amount ? rest : row.raw}
          // Emptied: it comes off the list, with Undo.
          onSave={(name) => (name ? edits.change(row, `${amount} ${name}`.trim()) : edits.remove(row))}
          className="w-full text-[15px] leading-5 text-ink"
        />
        <UnderNote under={under} chosen={row.raw} />
      </div>
      </Row>
      {/* Offered only on the line being edited, so the list stays quiet. */}
      <Fold id={id} open={active}>
        <div className="pl-[94px]">
          {under?.map((u) => <SplitButton key={u.variant.mealId} variant={u.variant} onSplit={onSplit} />)}
          <div className="flex">
            <AddLine label="Add a swap" onAdd={(line) => edits.addSwap(row, line)} />
          </div>
        </div>
      </Fold>
    </li>
  );
}

function Row({ amount, children }: { amount: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-start gap-2.5 py-2">
      {amount}
      {children}
    </div>
  );
}

/**
 * Feedback r8: "the multiple ingredient one is styled so differently". A choice is a plain row like the others with a
 * small arrow; tapped, the options open under it as plain rows with a filled dot on the one in use.
 * Ellie, Jan 1: "the swaps kind of look unintuitive here, like they're kind of misaligned". Several chosen are a row each, with
 * their own amounts in the same column, and every arrow is on the right edge. Ticks say more than one can be picked.
 */
function Choice({ options, edits, under, onSplit }: { options: Ingredient[]; edits: IngredientEdits; under?: Under[]; onSplit: Split }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const id = useId();
  const on = options.filter((o) => o.selected);
  const several = on.length > 1;
  const chosen = on[0] ?? options[0];
  const nameOf = (o: Ingredient) => {
    const p = splitAmount(o.raw);
    return p.amount ? p.rest : o.raw;
  };
  const sameAmount = new Set(options.map((o) => splitAmount(o.raw).amount)).size === 1;
  return (
    <li>
      {(several ? on : [chosen]).map((o, i) => (
        <Row key={o.id} amount={<Amount row={o} onLine={(l) => edits.change(o, l)} />}>
          {i === 0 ? (
            <button
              type="button"
              aria-label={several ? on.map((x) => x.raw).join(" + ") : undefined}
              aria-expanded={open}
              aria-controls={id}
              onClick={() => setOpen((x) => !x)}
              className="-my-2 flex min-h-11 min-w-0 flex-1 items-start gap-1.5 rounded-sm py-3 text-left text-[15px] leading-5 text-ink focus-visible:outline-ink"
            >
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {nameOf(o)}
                <UnderNote under={under} chosen={o.raw} />
              </span>
              <ChevronDown aria-hidden size={16} strokeWidth={1.75} className={clsx("mt-0.5 shrink-0 text-fig transition-transform duration-300 motion-reduce:transition-none", open && "rotate-180")} />
            </button>
          ) : (
            // The button above speaks for all of them; a finger can land on any.
            <span aria-hidden onClick={() => setOpen((x) => !x)} className="-my-2 min-h-11 min-w-0 flex-1 cursor-pointer py-3 text-[15px] leading-5 text-ink [overflow-wrap:anywhere]">{nameOf(o)}</span>
          )}
        </Row>
      ))}
      <Fold id={id} open={open}>
        <div className="pb-2 pl-[94px]">
        {editing ? (
          <ul aria-label="Edit options">
            {options.map((o) => (
              <li key={o.id} className="flex min-h-11 items-center gap-2">
                <InlineText label="Option" value={o.raw} onSave={(line) => (line ? edits.change(o, line) : edits.remove(o))} className="min-w-0 flex-1 text-[15px] leading-5 text-ink" />
                <button type="button" aria-label={`Remove ${nameOf(o)}`} onClick={() => edits.remove(o)} className="flex size-11 shrink-0 items-center justify-center rounded-full text-fig hover:bg-white/60 focus-visible:outline-ink">
                  <X aria-hidden size={16} strokeWidth={1.75} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
        <div role="group" aria-label={several ? "Choose any" : "Choose one"}>
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={o.selected}
              onClick={() => {
                edits.choose(o);
                if (!several) setOpen(false);
              }}
              className="flex min-h-11 w-full items-center gap-3 rounded-sm py-2 text-left text-[15px] leading-5 text-ink focus-visible:outline-ink"
            >
              <span aria-hidden className={clsx("flex size-4 shrink-0 items-center justify-center text-white", several ? "rounded-[5px]" : "rounded-full", o.selected ? "bg-fig" : "shadow-[inset_0_0_0_1.5px_#5d3b66]")}>
                {several && o.selected && <Check size={12} strokeWidth={3} />}
              </span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{sameAmount && !several ? nameOf(o) : o.raw}</span>
            </button>
          ))}
        </div>
        )}
          {under?.map((u) => <SplitButton key={u.variant.mealId} variant={u.variant} onSplit={onSplit} />)}
          <div className="flex items-center">
            <AddLine label="Add a swap" onAdd={(line) => edits.addSwap(chosen, line)} />
            <button type="button" onClick={() => setEditing((e) => !e)} className="min-h-11 shrink-0 rounded-sm pl-2 text-[13px] leading-5 text-fig hover:text-ink focus-visible:outline-ink">
              {editing ? "Done" : "Edit swaps"}
            </button>
          </div>
        </div>
      </Fold>
    </li>
  );
}

function Servings({ value, onChange }: { value: number; onChange(n: number): void }) {
  const step = (by: number, label: string, Icon: typeof Plus, off: boolean) => (
    <button type="button" aria-label={label} disabled={off} onClick={() => onChange(value + by)} className="flex size-11 items-center justify-center rounded-full hover:bg-white/60 focus-visible:outline-ink disabled:opacity-35">
      <Icon aria-hidden size={18} strokeWidth={2} />
    </button>
  );
  return (
    <div role="group" aria-label="Servings" className="mt-5 flex items-center justify-between gap-3 text-ink">
      {/* Ellie, Dec 26: "let's make that more clear. It's like how much did that make?" */}
      <span className="text-[15px] leading-5">This recipe makes</span>
      <span className="flex items-center rounded-btn bg-white/60">
        {step(-1, "Fewer servings", Minus, value <= 1)}
        <span aria-live="polite" className="min-w-[5.5rem] text-center text-[15px] leading-5 font-medium tabular-nums">
          {value === 1 ? "1 serving" : `${value} servings`}
        </span>
        {step(1, "More servings", Plus, value >= 99)}
      </span>
    </div>
  );
}

export const linesOf = (method: string | null) => (method ?? "").split("\n").map((l) => l.trim().replace(/^(\d+[.)]|[-\u2022*])\s+/, "")).filter(Boolean);

export type StepEdits = { change(index: number, text: string): void; remove(index: number): void; add(text: string): void; note(text: string): void };

/** Feedback r8b: each step keeps its own key, so removing one can't hand its field (and the cursor in it) to the next. */
export function SheetSteps({ method, notes, lastNote, edits }: { method: string | null; notes: string | null; lastNote: LastNote | null; edits: StepEdits }) {
  const lines = linesOf(method);
  const [steps, setSteps] = useState(() => lines.map((text, key) => ({ key, text })));
  const [nextKey, setNextKey] = useState(lines.length);
  if (steps.length !== lines.length || steps.some((s, i) => s.text !== lines[i])) {
    // Same count: a rewrite where it stands. Otherwise match what's unchanged from the top and from the bottom.
    let top = 0;
    while (top < steps.length && top < lines.length && steps[top].text === lines[top]) top++;
    let end = 0;
    while (end < Math.min(steps.length, lines.length) - top && steps[steps.length - 1 - end].text === lines[lines.length - 1 - end]) end++;
    let key = nextKey;
    setSteps(
      lines.map((text, i) => {
        if (steps.length === lines.length || i < top) return { key: steps[i].key, text };
        if (i >= lines.length - end) return { key: steps[steps.length - (lines.length - i)].key, text };
        return { key: key++, text };
      }),
    );
    setNextKey(key);
  }
  return (
    <>
      <ol>
        {steps.map((step, i) => (
          <li key={step.key} className="flex gap-3 py-2.5 text-[15px] leading-[22px]">
            <span aria-hidden className="w-4 shrink-0 text-fig tabular-nums">{i + 1}</span>
            <InlineText
              label="Step"
              value={step.text}
              onSave={(next) => {
                if (next) return edits.change(i, next);
                // Dropped here by its key: when the next step says the same thing, the text alone can't tell which one went.
                setSteps((all) => all.filter((s) => s.key !== step.key));
                edits.remove(i);
              }}
              className="min-w-0 flex-1 text-[15px] leading-[22px] text-ink"
            />
          </li>
        ))}
      </ol>
      <div className="flex pl-7">
        <AddLine label="Add a step" onAdd={edits.add} />
      </div>
      {/* Ellie, Dec 26: "let's make a notes area, but hide it under the steps". */}
      <section data-notes aria-label="Notes" className="mt-5">
        <h3 className="mb-1.5 text-[13px] leading-5 text-fig">Notes to yourself</h3>
        <InlineText label="Notes" placeholder="Add a note" value={notes ?? ""} onSave={edits.note} pill lines className="w-full !px-3.5 !py-3 text-[15px] leading-[22px] text-ink" />
        {lastNote && <DatedNote note={lastNote} className="mt-3" />}
      </section>
    </>
  );
}
