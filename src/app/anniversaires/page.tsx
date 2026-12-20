import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BirthdayShell } from "@/components/birthdays/BirthdayShell";
import { CreateBook } from "@/components/birthdays/CreateBook";
import { SplitTitle } from "@/components/ui/SplitTitle";
import { booksOnDevice } from "@/server/birthdays/session";

export const metadata: Metadata = {
  title: { absolute: "Anniversaires" },
  description: "Un carnet des anniversaires de vos proches, avec des rappels par mail.",
};

const STEPS = [
  "Vous créez votre carnet avec votre prénom, votre adresse mail et un mot de passe.",
  "Vous ajoutez un anniversaire en une ligne : un prénom et une date.",
  "Le 1er de chaque mois, un mail vous donne les anniversaires du mois.",
  "Un rappel arrive aussi 14 jours avant, 7 jours avant, la veille et le jour même.",
];

export default function BirthdaysHomePage() {
  return (
    <BirthdayShell>
      <div className="relative flex flex-col gap-3">
        <SplitTitle as="h1" title="Anniversaires" className="text-[44px] sm:text-[60px]" />
        <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
          {STEPS.map((step, i) => (
            <li key={step} className="flex gap-3 text-[15px] leading-normal text-ink-soft">
              <span className="font-display-72 text-lg leading-none text-ochre-deep">{i + 1}</span>
              {step}
            </li>
          ))}
        </ol>
      </div>
      <Suspense fallback={null}>
        <MyBooks />
      </Suspense>
      <CreateBook />
    </BirthdayShell>
  );
}

/** Carnets déjà ouverts sur cet appareil : on y revient sans mot de passe. */
async function MyBooks() {
  const books = await booksOnDevice();
  if (!books.length) return null;
  return (
    <nav aria-label="Vos carnets sur cet appareil" className="relative flex flex-col gap-2">
      <p className="m-0 text-xs caps text-muted">Vos carnets sur cet appareil</p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {books.map((b) => (
          <li key={b.slug}>
            <Link
              href={`/anniversaires/${b.slug}`}
              className="flex min-h-14 items-center justify-between gap-3 rounded-field border border-ink/12 bg-white/55 px-5 text-ink no-underline transition-colors duration-180 hover:bg-white/80"
            >
              <span className="font-display-72 text-[21px]">Le carnet de {b.ownerName}</span>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
