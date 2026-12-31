"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { PeekingFig } from "@/components/peeking-fig";
import { saveName, sendCode, signIn } from "@/lib/auth/actions";
import { forgetDevice } from "@/lib/auth/device";
import { CODE_EVERY_MS, greetedName } from "@/lib/auth/rules";

type Step = "email" | "code" | "name";

/** Someone new is shown round first, unless they came for something in particular. */
const firstStop = (next: string) => (next === "/" ? "/welcome" : next);
/** They're giving their name for the first time. Saving it makes the page show <Enter> by itself, which has to know to show them round. */
let isNew = false;

/** Into the app with a full load, not a link or a redirect: the phone's own copy of things has to become this person's first (lib/auth/device). */
export function Enter({ next }: { next: string }) {
  useEffect(() => window.location.replace(isNew ? firstStop(next) : next), [next]);
  return null;
}

const noChanges = () => () => {};

/** Email, then the code that was sent to it, then a name the first time. */
export function SignIn({ next, start }: { next: string; start: Step }) {
  const [step, setStep] = useState<Step>(start);
  const [email, setEmail] = useState("");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [canResend, setCanResend] = useState(false);
  const [sends, setSends] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  // Ellie, Dec 30: a friend is greeted by name ("Hi Ben, Welcome to Figg!", Dec 31). Only from the invite's own link: bringing a name up once an
  // email is typed would tell anyone who's invited.
  const hi = useSyncExternalStore(noChanges, () => greetedName(window.location.hash), () => null);

  useEffect(forgetDevice, []);
  useEffect(() => field.current?.focus(), [step]);
  useEffect(() => {
    if (!sends) return;
    const t = setTimeout(() => setCanResend(true), CODE_EVERY_MS);
    return () => clearTimeout(t);
  }, [sends]);

  const go = (to: Step, filledIn = "") => {
    setStep(to);
    setValue(filledIn);
    setError(null);
  };
  // Same as <Enter>, which the page also shows by itself once there's someone with a name.
  const enter = () => window.location.replace(next);

  const run = async (work: () => Promise<{ error?: string }>, then: () => void) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const { error: problem } = await work().catch(() => ({ error: "That didn’t go through. Check your connection and try again." }));
    // Stays busy once the app is loading, so nothing can be tapped twice.
    if (problem) setError(problem);
    else then();
    setBusy(false);
  };

  const send = () =>
    run(
      () => sendCode(email),
      () => {
        setCanResend(false);
        setSends((n) => n + 1);
        go("code");
      },
    );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (step === "email") return void send();
    if (step === "name") {
      isNew = true;
      return void run(() => saveName(value), () => window.location.replace(firstStop(next)));
    }
    let named = false;
    let invitedAs = "";
    void run(
      async () => {
        const result = await signIn(email, value);
        named = !!result.named;
        invitedAs = result.name ?? "";
        return result;
      },
      () => (named ? enter() : go("name", invitedAs)),
    );
  };

  const words = {
    email: { title: hi ? `Hi ${hi},\nWelcome to Figg!` : "Sign in to Figg", hint: hi ? "Sign in with the email you were invited with." : "Figg is invite only for now.", label: "Email", button: "Email me a code" },
    code: { title: "Check your email", hint: `If ${email.trim()} is invited, a code is on its way.`, label: "Code", button: "Sign in" },
    name: { title: "What’s your name?", hint: "This is how friends will know you.", label: "Name", button: "Next" },
  }[step];

  return (
    <div className="mx-auto max-w-sm pt-[6svh]">
      <div className="fixed inset-0 -z-10 overflow-hidden bg-[#fbf5ea]">
        {/* Smaller beside the code, which has more under it: the words stay clear of the fig on a short phone. */}
        <PeekingFig size={step === "code" ? "min(110vw, 50svh, 40rem)" : "min(150vw, 75svh, 40rem)"} />
      </div>
      <h1 className="text-[28px] leading-9 font-medium tracking-[-0.02em] whitespace-pre-line [overflow-wrap:anywhere]">{words.title}</h1>
      <p className="mt-1 text-[15px] leading-5 text-fig [overflow-wrap:anywhere]">{words.hint}</p>

      <form onSubmit={submit} noValidate className="mt-6">
        <input
          key={step}
          ref={field}
          aria-label={words.label}
          className="field bg-white!"
          aria-invalid={!!error}
          aria-describedby={error ? "sign-in-error" : undefined}
          value={step === "email" ? email : value}
          onChange={(e) => {
            setError(null);
            (step === "email" ? setEmail : setValue)(e.target.value);
          }}
          {...(step === "email"
            ? { type: "email", autoComplete: "email", inputMode: "email", autoCapitalize: "none", placeholder: "Your email" }
            : step === "code"
              ? { type: "text", autoComplete: "one-time-code", inputMode: "numeric", maxLength: 12, placeholder: "Code from the email" }
              : { type: "text", autoComplete: "given-name", maxLength: 40, placeholder: "Your name" })}
        />
        {error && <p id="sign-in-error" role="alert" className="mt-2 text-[13px] leading-5 text-warn">{error}</p>}
        <button type="submit" disabled={busy} className="btn btn-primary mt-4 w-full">{words.button}</button>
      </form>

      {step === "code" && (
        <div className="mt-3 flex justify-between text-[15px] leading-5 font-medium">
          <button type="button" onClick={() => go("email")} className="min-h-11">Use another email</button>
          <button type="button" onClick={send} disabled={!canResend || busy} className="min-h-11 disabled:text-fig">
            {canResend ? "Send a new code" : "New code in a minute"}
          </button>
        </div>
      )}
    </div>
  );
}
