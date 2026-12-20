"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { ChevronDown, CircleAlert, Trash2, X } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Field, FieldShell, fieldBoxClasses, TextArea } from "@/components/ui/Field";
import { IconButton } from "@/components/ui/IconButton";
import { daysInMonth, monthName } from "@/lib/birthdays/dates";
import { NAME_MAX } from "@/lib/birthdays/parse";
import { BOOK_LIMITS } from "@/lib/birthdays/schema";
import type { BirthdayRow, ListOption } from "@/lib/birthdays/types";

export type BirthdayDraft = {
  name: string;
  day: number;
  month: number;
  year: number | null;
  note: string;
  listId: string | null;
};

function Select({
  label,
  value,
  onChange,
  children,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  hint?: string;
}) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint}>
      <span className={fieldBoxClasses(false, false, "relative pr-9 pl-3.5 sm:pr-11 sm:pl-[18px]")}>
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-full min-w-0 flex-1 appearance-none border-0 bg-transparent text-base text-ink outline-none focus-visible:outline-none"
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden="true"
          size={16}
          className="pointer-events-none absolute right-3 text-muted sm:right-4"
        />
      </span>
    </FieldShell>
  );
}

type EditorProps = {
  lists: ListOption[];
  pending: boolean;
  /** Renvoie un message d'erreur, ou `null` si c'est enregistré. */
  onSave: (draft: BirthdayDraft) => Promise<string | null>;
  onDelete: (birthday: BirthdayRow) => void;
};

/** Fiche d'un anniversaire : prénom, date, note, liste d'envies liée. Suppression annulable. */
export function BirthdayEditor({
  birthday,
  onClose,
  ...rest
}: EditorProps & { birthday: BirthdayRow | null; onClose: () => void }) {
  return (
    <Dialog.Root open={birthday !== null} onOpenChange={(open) => (open ? null : onClose())}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(24_20_10/0.5)] backdrop-blur-[6px]" />
        <Dialog.Content className="fixed inset-x-3 bottom-3 z-50 flex max-h-[calc(100dvh-24px)] flex-col overflow-y-auto rounded-[28px] bg-paper text-ink shadow-modal outline-none sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[540px] sm:-translate-x-1/2 sm:-translate-y-1/2">
          {/* La clé remet le brouillon à zéro quand une autre fiche s'ouvre. */}
          {birthday ? <EditorForm key={birthday.id} birthday={birthday} {...rest} /> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function EditorForm({ birthday, lists, pending, onSave, onDelete }: EditorProps & { birthday: BirthdayRow }) {
  const [draft, setDraft] = useState<BirthdayDraft>(() => ({
    name: birthday.name,
    day: birthday.day,
    month: birthday.month,
    year: birthday.year,
    note: birthday.note ?? "",
    // Une liste supprimée ou devenue privée n'est plus proposée.
    listId: lists.some((l) => l.id === birthday.listId) ? birthday.listId : null,
  }));
  const [yearText, setYearText] = useState(birthday.year === null ? "" : String(birthday.year));
  const [error, setError] = useState<string | null>(null);

  const set = (patch: Partial<BirthdayDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const year = yearText.trim() === "" ? null : Number(yearText);
    if (year !== null && (!Number.isInteger(year) || year < 1900)) {
      setError("Écrivez l'année sur 4 chiffres, ou laissez vide.");
      return;
    }
    const failure = await onSave({ ...draft, year });
    if (failure) setError(failure);
  };

  // Jours du mois choisi (29 février possible sans année).
  const maxDay = daysInMonth(draft.year ?? 2000, draft.month);

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5 p-6 sm:p-9">
      <div className="flex items-start justify-between gap-3">
        <Dialog.Title className="m-0 font-display-72 text-[30px] leading-tight font-normal">
          {birthday.name}
        </Dialog.Title>
        <Dialog.Close asChild>
          <IconButton aria-label="Fermer" variant="ghost" size={44} className="-mt-1 -mr-2">
            <X aria-hidden="true" />
          </IconButton>
        </Dialog.Close>
      </div>
      <Dialog.Description className="sr-only">
        Modifier le prénom, la date, la note ou la liste d&apos;envies.
      </Dialog.Description>
      <Field
        label="Prénom"
        value={draft.name}
        maxLength={NAME_MAX}
        autoComplete="off"
        onChange={(e) => set({ name: e.target.value })}
      />
      <div className="grid grid-cols-[0.8fr_1.5fr_1.1fr] gap-2.5 sm:gap-3">
        <Select
          label="Jour"
          value={String(Math.min(draft.day, maxDay))}
          onChange={(v) => set({ day: Number(v) })}
        >
          {Array.from({ length: maxDay }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </Select>
        <Select label="Mois" value={String(draft.month)} onChange={(v) => set({ month: Number(v) })}>
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              {monthName(i + 1)}
            </option>
          ))}
        </Select>
        <Field
          label="Année"
          className="px-3.5 sm:px-[18px]"
          inputMode="numeric"
          placeholder="AAAA"
          maxLength={4}
          value={yearText}
          onChange={(e) => {
            setYearText(e.target.value.replace(/\D/g, ""));
            setError(null);
          }}
        />
      </div>
      <TextArea
        label="Note (facultatif)"
        rows={2}
        maxLength={BOOK_LIMITS.note}
        placeholder="Une idée de cadeau, un goût, une taille"
        value={draft.note}
        onChange={(e) => set({ note: e.target.value })}
      />
      <Select
        label="Sa liste d'envies (facultatif)"
        value={draft.listId ?? ""}
        onChange={(v) => set({ listId: v || null })}
        hint="Le lien de la liste arrive avec les rappels."
      >
        <option value="">Aucune</option>
        {lists.map((l) => (
          <option key={l.id} value={l.id}>
            {l.ownerName} · {l.title}
          </option>
        ))}
      </Select>
      {error ? (
        <p role="alert" className="m-0 flex items-center gap-1.5 text-sm font-semibold text-rust">
          <CircleAlert aria-hidden="true" size={16} />
          {error}
        </p>
      ) : null}
      <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="rust-outline"
          size={46}
          icon={<Trash2 aria-hidden="true" />}
          onClick={() => onDelete(birthday)}
        >
          Supprimer
        </Button>
        <Button type="submit" size={46} disabled={pending || !draft.name.trim()}>
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
