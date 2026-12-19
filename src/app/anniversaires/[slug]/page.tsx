import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BirthdayShell } from "@/components/birthdays/BirthdayShell";
import { BookBoard } from "@/components/birthdays/BookBoard";
import { BookUnlock } from "@/components/birthdays/BookUnlock";
import { parisToday, ymdToIso } from "@/lib/birthdays/dates";
import { getBookBySlug, loadBookView } from "@/server/birthdays/db";
import { hasBookAccess } from "@/server/birthdays/session";

export const metadata: Metadata = {
  title: { absolute: "Carnet d'anniversaires" },
  robots: { index: false, follow: false },
};

export default function BookPage({ params }: PageProps<"/anniversaires/[slug]">) {
  return (
    <BirthdayShell wide>
      <Suspense fallback={<div className="relative h-80" aria-hidden="true" />}>
        <Book params={params} />
      </Suspense>
    </BirthdayShell>
  );
}

async function Book({ params }: Pick<PageProps<"/anniversaires/[slug]">, "params">) {
  const { slug } = await params;
  const book = await getBookBySlug(slug);
  if (!book) notFound();
  if (!(await hasBookAccess(book.id))) return <BookUnlock bookId={book.id} ownerName={book.owner_name} />;
  const view = await loadBookView(book);
  // Le jour de Paris vient du serveur : le navigateur affiche les mêmes comptes à rebours.
  return <BookBoard view={view} todayIso={ymdToIso(parisToday())} />;
}
