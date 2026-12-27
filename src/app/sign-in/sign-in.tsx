"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { FigPhoto } from "@/components/fig";
import { FigPattern } from "@/components/fig-pattern";
import { saveName, sendCode, signIn } from "@/lib/auth/actions";
import { forgetDevice } from "@/lib/auth/device";
import { CODE_EVERY_MS } from "@/lib/auth/rules";

type Step = "email" | "code" | "name";

/** Into the app with a full load, not a link or a redirect: the phone's own copy of things has to become this person's first (lib/auth/device). */
export function Enter({ next }: { next: string }) {
  useEffect(() => window.location.replace(next), [next]);
  return null;
}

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

  useEffect(forgetDevice, []);
  useEffect(() => field.current?.focus(), [step]);
  useEffect(() => {
    if (!sends) return;
    const t = setTimeout(() => setCanResend(true), CODE_EVERY_MS);
    return () => clearTimeout(t);
  }, [sends]);

  const go = (to: Step) => {
    setStep(to);
    setValue("");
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
    if (step === "name") return void run(() => saveName(value), enter);
    let named = false;
    void run(
      async () => {
        const result = await signIn(email, value);
        named = !!result.named;
        return result;
      },
      () => (named ? enter() : go("name")),
    );
  };

  const words = {
    email: { title: "Sign in to Figg", hint: "Figg is invite only for now.", label: "Email", button: "Email me a code" },
    code: { title: "Check your email", hint: `If ${email.trim()} is invited, a code is on its way.`, label: "Code", button: "Sign in" },
    name: { title: "What’s your name?", hint: "This is how friends will know you.", label: "Name", button: "Start cooking" },
  }[step];

  return (
    <div className="mx-auto mt-[8vh] max-w-sm rounded-[28px] bg-white p-6 shadow-[0_10px_30px_rgba(93,59,102,0.12)]">
      <FigPattern />
      <div aria-hidden className="relative size-20 overflow-hidden rounded-full">
        <FigPhoto bright />
      </div>
      <h1 className="mt-6 text-[28px] leading-9 font-medium tracking-[-0.02em]">{words.title}</h1>
      <p className="mt-1 text-[15px] leading-5 text-secondary [overflow-wrap:anywhere]">{words.hint}</p>

      <form onSubmit={submit} noValidate className="mt-6">
        <label htmlFor="sign-in-field" className="label">{words.label}</label>
        <input
          key={step}
          ref={field}
          id="sign-in-field"
          className="field"
          aria-invalid={!!error}
          aria-describedby={error ? "sign-in-error" : undefined}
          value={step === "email" ? email : value}
          onChange={(e) => {
            setError(null);
            (step === "email" ? setEmail : setValue)(e.target.value);
          }}
          {...(step === "email"
            ? { type: "email", autoComplete: "email", inputMode: "email", autoCapitalize: "none", placeholder: "name@example.com" }
            : step === "code"
              ? { type: "text", autoComplete: "one-time-code", inputMode: "numeric", maxLength: 12 }
              : { type: "text", autoComplete: "given-name", maxLength: 40 })}
        />
        {error && <p id="sign-in-error" role="alert" className="mt-2 text-[13px] leading-5 text-warn">{error}</p>}
        <button type="submit" disabled={busy} className="btn btn-primary mt-4 w-full">{words.button}</button>
      </form>

      {step === "code" && (
        <div className="mt-3 flex justify-between text-[15px] leading-5 font-medium">
          <button type="button" onClick={() => go("email")} className="min-h-11">Use another email</button>
          <button type="button" onClick={send} disabled={!canResend || busy} className="min-h-11 disabled:text-secondary">
            {canResend ? "Send a new code" : "New code in a minute"}
          </button>
        </div>
      )}
    </div>
  );
}
