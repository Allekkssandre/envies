"use client";

import { ArrowRight, CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { PasswordField } from "@/components/ui/PasswordField";
import { BOOK_LIMITS, createBookSchema } from "@/lib/birthdays/schema";
import { createBook } from "@/server/actions/birthdays";

type Errors = { ownerName?: string; email?: string; password?: string; form?: string };

/** Création d'un carnet : prénom, adresse des rappels, mot de passe. Puis le carnet. */
export function CreateBook() {
  const router = useRouter();
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [pending, startTransition] = useTransition();
  const honeypot = useRef<HTMLInputElement>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = createBookSchema.safeParse({ ownerName, email, password });
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof Errors;
        next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    startTransition(async () => {
      const result = await createBook({ ownerName, email, password, website: honeypot.current?.value ?? "" });
      if (result.ok) {
        router.push(`/anniversaires/${result.data.slug}`);
        return;
      }
      const field = result.error.field;
      setErrors(
        field === "ownerName" || field === "email" || field === "password"
          ? { [field]: result.error.message }
          : { form: result.error.message },
      );
    });
  };

  return (
    <form noValidate onSubmit={submit} className="relative flex flex-col gap-5">
      <Field
        id="book-owner"
        label="Votre prénom"
        placeholder="Merin"
        value={ownerName}
        maxLength={BOOK_LIMITS.ownerName}
        autoComplete="given-name"
        onChange={(e) => setOwnerName(e.target.value)}
        error={errors.ownerName}
      />
      <Field
        id="book-email"
        label="Adresse mail des rappels"
        type="email"
        inputMode="email"
        placeholder="vous@exemple.fr"
        value={email}
        maxLength={BOOK_LIMITS.email}
        autoComplete="email"
        onChange={(e) => setEmail(e.target.value)}
        error={errors.email}
        hint="Les rappels arrivent à cette adresse. Vous pourrez la changer."
      />
      <PasswordField
        id="book-password"
        label="Mot de passe du carnet"
        autoComplete="new-password"
        defaultVisible
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.password}
        hint="Il ouvre le carnet sur un autre appareil. Personne d'autre ne voit le carnet."
      />
      <input
        ref={honeypot}
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="absolute -left-[9999px] h-px w-px opacity-0"
      />
      {errors.form ? (
        <p role="alert" className="m-0 flex items-center gap-1.5 text-sm font-semibold text-rust">
          <CircleAlert aria-hidden="true" size={16} />
          {errors.form}
        </p>
      ) : null}
      <Button type="submit" size={52} disabled={pending} iconRight={<ArrowRight aria-hidden="true" />}>
        Créer mon carnet
      </Button>
    </form>
  );
}
