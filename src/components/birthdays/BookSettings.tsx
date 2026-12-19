"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Lock, Mail, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { LinkBox } from "@/components/ui/LinkBox";
import { Toggle } from "@/components/ui/Toggle";
import { BOOK_LIMITS } from "@/lib/birthdays/schema";
import type { BookView } from "@/lib/birthdays/types";
import { deleteBook, lockBook, saveReminders, sendTestMail } from "@/server/actions/birthdays";
import { BirthdaySection } from "./BirthdayShell";

const NETWORK = "Connexion perdue. Réessayez.";

/** Les rappels (adresse, marche/arrêt, mail d'essai), le lien secret, le verrou, la suppression. */
export function BookSettings({ view }: { view: BookView }) {
  const router = useRouter();
  const [email, setEmail] = useState(view.email ?? "");
  const [reminders, setReminders] = useState(view.reminders);
  const [saved, setSaved] = useState({ email: view.email ?? "", reminders: view.reminders });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = email.trim() !== saved.email || reminders !== saved.reminders;

  const save = (next: { email: string; reminders: boolean }) =>
    startTransition(async () => {
      try {
        const result = await saveReminders({ bookId: view.id, ...next });
        if (!result.ok) {
          setError(result.error.message);
          return;
        }
        setSaved({ email: next.email.trim(), reminders: next.reminders });
        toast(next.reminders ? "Rappels enregistrés." : "Rappels arrêtés.", { duration: 4000 });
      } catch {
        toast(NETWORK, { duration: 5000 });
      }
    });

  const test = () =>
    startTransition(async () => {
      try {
        const result = await sendTestMail(view.id);
        toast(result.ok ? `Mail d'essai envoyé à ${result.data.email}.` : result.error.message, {
          duration: 5000,
        });
      } catch {
        toast(NETWORK, { duration: 5000 });
      }
    });

  const lock = () =>
    startTransition(async () => {
      await lockBook(view.id);
      router.push("/anniversaires");
    });

  return (
    <>
      <BirthdaySection
        title="Les rappels"
        hint="Le 1er de chaque mois, un mail donne les anniversaires du mois. Un rappel arrive aussi 14 jours avant, 7 jours avant, la veille et le jour même, vers 7 h."
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            save({ email, reminders });
          }}
          className="relative flex flex-col gap-4"
        >
          <Toggle label="Recevoir les rappels par mail" checked={reminders} onCheckedChange={setReminders} />
          <Field
            label="Adresse mail"
            type="email"
            inputMode="email"
            autoComplete="email"
            maxLength={BOOK_LIMITS.email}
            value={email}
            error={error ?? undefined}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
          />
          {!view.mailReady ? (
            <p className="m-0 text-sm text-rust">L&apos;envoi des mails n&apos;est pas configuré.</p>
          ) : null}
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button type="submit" size={46} disabled={pending || !dirty}>
              Enregistrer
            </Button>
            <Button
              variant="outline"
              size={46}
              icon={<Mail aria-hidden="true" />}
              disabled={pending || dirty || !saved.email || !view.mailReady}
              onClick={test}
            >
              Envoyer un mail d&apos;essai
            </Button>
          </div>
        </form>
      </BirthdaySection>

      <BirthdaySection title="L'accès">
        <LinkBox
          variant="secret"
          label="Lien secret du carnet"
          hint="Il ouvre le carnet sans mot de passe, sur n'importe quel appareil. Gardez-le pour vous."
          url={view.secretUrl}
        />
        <div className="relative flex flex-col gap-3 sm:flex-row">
          <Button
            variant="outline"
            size={46}
            icon={<Lock aria-hidden="true" />}
            disabled={pending}
            onClick={lock}
          >
            Verrouiller cet appareil
          </Button>
          <DeleteBook view={view} />
        </div>
      </BirthdaySection>
    </>
  );
}

function DeleteBook({ view }: { view: BookView }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const remove = () =>
    startTransition(async () => {
      try {
        const result = await deleteBook({ bookId: view.id, confirmName: confirm });
        if (!result.ok) {
          setError(result.error.message);
          return;
        }
        toast("Carnet supprimé.", { duration: 4000 });
        router.push("/anniversaires");
      } catch {
        setError(NETWORK);
      }
    });

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setConfirm("");
        setError(null);
      }}
    >
      <Dialog.Trigger asChild>
        <Button variant="rust-outline" size={46} icon={<Trash2 aria-hidden="true" />}>
          Supprimer le carnet
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(24_20_10/0.5)] backdrop-blur-[6px]" />
        <Dialog.Content className="fixed inset-x-3 bottom-3 z-50 flex flex-col gap-4 rounded-[28px] bg-paper p-6 text-ink shadow-modal outline-none sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[480px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:p-9">
          <Dialog.Title className="m-0 font-display-72 text-[28px] leading-tight font-normal">
            Supprimer le carnet ?
          </Dialog.Title>
          <Dialog.Description className="m-0 text-[15px] leading-normal text-ink-soft">
            Tous les anniversaires et les rappels disparaissent. Tapez « {view.ownerName} » pour confirmer.
          </Dialog.Description>
          <Field
            label="Prénom du carnet"
            value={confirm}
            autoComplete="off"
            error={error ?? undefined}
            onChange={(e) => {
              setConfirm(e.target.value);
              setError(null);
            }}
          />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Dialog.Close asChild>
              <Button variant="ghost" size={46}>
                Garder le carnet
              </Button>
            </Dialog.Close>
            <Button
              variant="rust"
              size={46}
              disabled={pending || confirm.trim() !== view.ownerName.trim()}
              onClick={remove}
            >
              Supprimer
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
