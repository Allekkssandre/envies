"use client";

import { ArrowUpRight, Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { SplitTitle } from "@/components/ui/SplitTitle";
import {
  ageLabel,
  countdownLabel,
  formatBirthday,
  formatWeekday,
  isoToYmd,
  monthName,
  monthShort,
  sortUpcoming,
  type Upcoming,
  type Ymd,
} from "@/lib/birthdays/dates";
import type { ParsedBirthday } from "@/lib/birthdays/parse";
import type { BirthdayRow, BookView } from "@/lib/birthdays/types";
import { cn } from "@/lib/cn";
import { addBirthday, deleteBirthday, restoreBirthday, updateBirthday } from "@/server/actions/birthdays";
import { AddBirthday } from "./AddBirthday";
import { BirthdayEditor, type BirthdayDraft } from "./BirthdayEditor";
import { BirthdaySection } from "./BirthdayShell";
import { BookSettings } from "./BookSettings";

const NETWORK = "Connexion perdue. Réessayez.";
type Entry = Upcoming<BirthdayRow>;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Groupes par mois, du mois en cours au même mois l'an prochain. */
function byMonth(entries: Entry[], today: Ymd) {
  const groups: { key: string; label: string; entries: Entry[] }[] = [];
  for (const e of entries) {
    const key = `${e.next.y}-${e.next.m}`;
    let group = groups.at(-1);
    if (!group || group.key !== key) {
      const label = capitalize(monthName(e.next.m)) + (e.next.y !== today.y ? ` ${e.next.y}` : "");
      group = { key, label, entries: [] };
      groups.push(group);
    }
    group.entries.push(e);
  }
  return groups;
}

function Countdown({ inDays }: { inDays: number }) {
  if (inDays > 30) return null;
  return (
    <span
      className={cn(
        "inline-flex h-7 shrink-0 items-center rounded-full px-3 text-[13px] font-semibold whitespace-nowrap",
        inDays === 0
          ? "bg-ochre-deep text-linen"
          : inDays <= 14
            ? "bg-ochre/14 text-ochre-deep"
            : "bg-ink/6 text-ink-soft",
      )}
    >
      {countdownLabel(inDays)}
    </span>
  );
}

/** Le prochain anniversaire, mis en avant en haut du carnet. */
function NextUp({ entries }: { entries: Entry[] }) {
  const first = entries[0];
  if (!first) return null;
  const same = entries.filter((e) => e.inDays === first.inDays);
  const names = same.map((e) => e.name);
  const label = names.length > 1 ? `${names.slice(0, -1).join(", ")} et ${names.at(-1)}` : first.name;
  return (
    <section
      aria-label="Prochain anniversaire"
      className="relative isolate flex flex-col gap-2 overflow-hidden rounded-[24px] border border-white/60 tex-ciel px-6 py-6 shadow-photo sm:px-8 sm:py-7"
    >
      <span aria-hidden="true" className="absolute inset-0 -z-10 grain-overlay opacity-50" />
      <p className="m-0 text-xs caps text-ink-soft">Prochain anniversaire</p>
      <p className="m-0 font-display text-[40px] leading-[0.95] tracking-[-0.02em] sm:text-[56px]">{label}</p>
      <p className="m-0 text-[15px] text-ink-soft">
        <b className="font-semibold text-ink">{countdownLabel(first.inDays)}</b> · {formatWeekday(first.next)}
        {same.length === 1 && first.age !== null ? ` · ${ageLabel(first.age)}` : ""}
      </p>
      {same.length === 1 && first.list ? (
        <a
          href={`/l/${first.list.slug}`}
          className="relative mt-1 inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] font-semibold text-ink"
        >
          Voir sa liste d&apos;envies
          <ArrowUpRight aria-hidden="true" size={16} />
        </a>
      ) : null}
    </section>
  );
}

function Row({ entry, onOpen }: { entry: Entry; onOpen: (b: BirthdayRow) => void }) {
  const today = entry.inDays === 0;
  const meta = [
    entry.age !== null
      ? `${ageLabel(entry.age)} le ${formatBirthday(entry, false)}`
      : formatBirthday(entry, false),
  ];
  return (
    <li className="relative flex items-center gap-4 py-3.5">
      <span
        aria-hidden="true"
        className={cn(
          "flex size-14 shrink-0 flex-col items-center justify-center rounded-field border",
          today ? "border-ochre/40 bg-ochre/14" : "border-ink/10 bg-white/55",
        )}
      >
        <span className="font-display-72 text-[24px] leading-none">{entry.next.d}</span>
        <span className="mt-0.5 text-[10px] caps text-muted">{monthShort(entry.next.m)}</span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <button
          type="button"
          onClick={() => onOpen(entry)}
          aria-label={`Modifier l'anniversaire de ${entry.name}`}
          className="min-w-0 truncate text-left font-display-72 text-[21px] leading-tight text-ink after:absolute after:inset-0 after:rounded-field after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ink"
        >
          {entry.name}
        </button>
        <span className="truncate text-[14px] text-muted">{meta.join(" · ")}</span>
        {entry.note ? (
          <span className="truncate font-note text-[15px] text-ink-soft">{entry.note}</span>
        ) : null}
        {entry.list ? (
          <a
            href={`/l/${entry.list.slug}`}
            className="relative z-10 inline-flex min-h-8 items-center gap-1 self-start text-[13px] font-semibold text-ink"
          >
            Sa liste d&apos;envies
            <ArrowUpRight aria-hidden="true" size={14} />
          </a>
        ) : null}
      </div>
      <Countdown inDays={entry.inDays} />
      <Pencil
        aria-hidden="true"
        size={16}
        strokeWidth={1.7}
        className="hidden shrink-0 text-muted sm:block"
      />
    </li>
  );
}

/** Le carnet : ajout en une ligne, prochain anniversaire, liste par mois, rappels. */
export function BookBoard({ view, todayIso }: { view: BookView; todayIso: string }) {
  const router = useRouter();
  const today = useMemo(() => isoToYmd(todayIso) ?? { y: 2026, m: 1, d: 1 }, [todayIso]);
  const [rows, setRows] = useState(view.birthdays);
  const [editing, setEditing] = useState<BirthdayRow | null>(null);
  const [pending, startTransition] = useTransition();
  const entries = useMemo(() => sortUpcoming(rows, today), [rows, today]);
  const groups = useMemo(() => byMonth(entries, today), [entries, today]);

  /** Exécute une action. Verrouillé : on recharge, la page demande le mot de passe. */
  const run = async <T,>(
    action: () => Promise<{ ok: true; data: T } | { ok: false; error: { code: string; message: string } }>,
  ): Promise<{ data: T } | { error: string }> => {
    try {
      const result = await action();
      if (result.ok) return { data: result.data };
      if (result.error.code === "EDIT_LOCKED") router.refresh();
      return { error: result.error.message };
    } catch {
      return { error: NETWORK };
    }
  };

  const add = (value: ParsedBirthday) =>
    new Promise<string | null>((resolve) =>
      startTransition(async () => {
        const r = await run(() => addBirthday({ bookId: view.id, fields: value }));
        if ("error" in r) return resolve(r.error);
        setRows((cur) => [...cur, r.data]);
        toast(`Anniversaire de ${r.data.name} ajouté.`, { duration: 3000 });
        resolve(null);
      }),
    );

  const save = (draft: BirthdayDraft) =>
    new Promise<string | null>((resolve) =>
      startTransition(async () => {
        if (!editing) return resolve(null);
        const r = await run(() =>
          updateBirthday({
            bookId: view.id,
            id: editing.id,
            fields: { name: draft.name, day: draft.day, month: draft.month, year: draft.year },
            note: draft.note,
            listId: draft.listId,
          }),
        );
        if ("error" in r) return resolve(r.error);
        setRows((cur) => cur.map((b) => (b.id === r.data.id ? r.data : b)));
        setEditing(null);
        toast("Enregistré.", { duration: 3000 });
        resolve(null);
      }),
    );

  const remove = (birthday: BirthdayRow) => {
    setEditing(null);
    setRows((cur) => cur.filter((b) => b.id !== birthday.id));
    startTransition(async () => {
      const r = await run(() => deleteBirthday({ bookId: view.id, id: birthday.id }));
      if ("error" in r) {
        setRows((cur) => [...cur, birthday]);
        toast(r.error, { duration: 5000 });
        return;
      }
      toast(`Anniversaire de ${birthday.name} supprimé.`, {
        duration: 8000,
        action: {
          label: "Annuler",
          onClick: () => {
            setRows((cur) => [...cur, birthday]);
            void run(() => restoreBirthday({ bookId: view.id, id: birthday.id })).then((back) => {
              if ("error" in back) {
                setRows((cur) => cur.filter((b) => b.id !== birthday.id));
                toast(back.error, { duration: 5000 });
              }
            });
          },
        },
      });
    });
  };

  return (
    <div className="relative flex flex-col gap-9">
      <header className="flex flex-col gap-2">
        <p className="m-0 text-xs caps text-muted">Le carnet de {view.ownerName}</p>
        <SplitTitle
          as="h1"
          title="Mes anniversaires"
          restColor="text-ochre-deep"
          className="text-[44px] sm:text-[64px]"
          tracking="list"
        />
      </header>

      <AddBirthday today={today} pending={pending} onAdd={add} />

      {entries.length ? (
        <>
          <NextUp entries={entries} />
          <div className="flex flex-col gap-7" aria-label="Tous les anniversaires">
            {groups.map((g) => (
              <section key={g.key} aria-label={g.label} className="flex flex-col">
                <h2 className="m-0 border-b border-ink/12 pb-2 font-display-72 text-[24px] leading-tight font-normal text-ink sm:text-[28px]">
                  {g.label}
                </h2>
                <ul className="m-0 list-none divide-y divide-ink/8 p-0">
                  {g.entries.map((e) => (
                    <Row key={e.id} entry={e} onOpen={setEditing} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      ) : (
        <BirthdaySection title="Le carnet est vide">
          <p className="m-0 text-[15px] leading-normal text-ink-soft">
            Écrivez un prénom et une date dans le champ, puis appuyez sur Entrée. Exemples : « Marine 12 mars
            », « Thomas 03/07/1988 », « 1er avril Tonton Paul ».
          </p>
        </BirthdaySection>
      )}

      <BookSettings view={view} />

      <BirthdayEditor
        birthday={editing}
        lists={view.lists}
        pending={pending}
        onClose={() => setEditing(null)}
        onSave={save}
        onDelete={remove}
      />
    </div>
  );
}
