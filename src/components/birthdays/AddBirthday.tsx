"use client";

import { Check, CircleAlert, Plus } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import {
  ageAt,
  ageLabel,
  countdownLabel,
  daysBetween,
  formatBirthday,
  nextOccurrence,
  type Ymd,
} from "@/lib/birthdays/dates";
import { parseBirthdayLine, PARSE_HINTS, type ParsedBirthday } from "@/lib/birthdays/parse";
import { cn } from "@/lib/cn";

const EMPTY_HINT = "Un prénom et une date : Marine 12 mars, ou Marine 12/03/1990.";

/** « 37 ans dans 83 jours », « demain ». */
function whenText(value: ParsedBirthday, today: Ymd): string {
  const next = nextOccurrence(value, today);
  const label = countdownLabel(daysBetween(today, next));
  const countdown = label.charAt(0).toLowerCase() + label.slice(1);
  const age = ageAt(value, next);
  return age !== null ? `${ageLabel(age)} ${countdown}` : countdown;
}

/**
 * Ajout en une ligne : le prénom et la date dans le même champ. L'aperçu sous le champ montre
 * ce qui sera enregistré, avant d'appuyer sur Entrée.
 */
export function AddBirthday({
  today,
  pending,
  onAdd,
}: {
  today: Ymd;
  pending: boolean;
  /** Renvoie un message d'erreur, ou `null` si l'anniversaire est ajouté. */
  onAdd: (value: ParsedBirthday) => Promise<string | null>;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [line, setLine] = useState("");
  const [error, setError] = useState<string | null>(null);
  const parsed = line.trim() ? parseBirthdayLine(line, today.y) : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!parsed) {
      setError(PARSE_HINTS.empty);
      return;
    }
    if (!parsed.ok) {
      setError(PARSE_HINTS[parsed.problem]);
      return;
    }
    const failure = await onAdd(parsed.value);
    if (failure) setError(failure);
    else {
      setLine("");
      setError(null);
      input.current?.focus();
    }
  };

  const ready = parsed?.ok ? parsed.value : null;
  return (
    <form onSubmit={submit} noValidate className="relative flex flex-col gap-2">
      <label htmlFor={id} className="text-xs caps text-muted">
        Ajouter un anniversaire
      </label>
      <span
        className={cn(
          "flex h-16 items-center gap-2 rounded-field border bg-field pr-2 pl-5 sm:h-[72px] sm:pl-6",
          "shadow-[inset_0_1px_2px_rgb(43_36_22/0.06)] transition-[border-color,box-shadow] duration-180 ease-out",
          error
            ? "border-rust shadow-[0_0_0_3px_rgb(142_59_34/0.15)]"
            : "border-ink/16 focus-within:border-ink focus-within:shadow-[0_0_0_4px_rgb(167_106_25/0.2)]",
        )}
      >
        <input
          ref={input}
          id={id}
          value={line}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="done"
          placeholder="Marine 12 mars 1990"
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-msg`}
          onChange={(e) => {
            setLine(e.target.value);
            setError(null);
          }}
          className="min-w-0 flex-1 border-0 bg-transparent font-display-72 text-[22px] text-ink outline-none focus-visible:outline-none sm:text-[28px]"
        />
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-ink px-3 text-[15px] font-semibold text-linen shadow-ink transition-colors duration-180 hover:bg-ink-soft disabled:opacity-60 sm:h-12 sm:px-5"
        >
          <Plus aria-hidden="true" size={20} strokeWidth={1.8} />
          <span className="max-sm:sr-only">Ajouter</span>
        </button>
      </span>
      <p
        id={`${id}-msg`}
        aria-live="polite"
        className={cn(
          "m-0 flex min-h-5 items-center gap-1.5 text-[13px] leading-[1.45]",
          error ? "font-semibold text-rust" : ready ? "text-olive-deep" : "text-muted",
        )}
      >
        {error ? (
          <>
            <CircleAlert aria-hidden="true" size={15} strokeWidth={2} className="shrink-0" />
            {error}
          </>
        ) : ready ? (
          <>
            <Check aria-hidden="true" size={15} strokeWidth={2.2} className="shrink-0" />
            <span>
              <b className="font-semibold">{ready.name}</b> · {formatBirthday(ready)} ·{" "}
              {whenText(ready, today)}
            </span>
          </>
        ) : parsed && !parsed.ok && parsed.problem !== "date" ? (
          PARSE_HINTS[parsed.problem]
        ) : (
          EMPTY_HINT
        )}
      </p>
    </form>
  );
}
