import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { SantaShell } from "@/components/santa/SantaShell";
import { roleForOrganizer } from "@/server/magic/game";
import { getSantaBySlug } from "@/server/santa/db";
import { hasOrganizerAccess } from "@/server/santa/session";

// Page de contrôle temporaire : le rôle d'un seul joueur, pour l'organisation connectée.
// À retirer une fois le doute levé.

export const metadata: Metadata = {
  title: { absolute: "Secret Santa" },
  robots: { index: false, follow: false },
};

export default function RolePage({ params }: PageProps<"/lutins/[slug]/role/[participantId]">) {
  return (
    <SantaShell>
      <Suspense fallback={<div className="relative h-40" aria-hidden="true" />}>
        <Role params={params} />
      </Suspense>
    </SantaShell>
  );
}

async function Role({ params }: Pick<PageProps<"/lutins/[slug]/role/[participantId]">, "params">) {
  const { slug, participantId } = await params;
  if (!z.uuid().safeParse(participantId).success) notFound();
  const santa = await getSantaBySlug(slug);
  // Sans accès à l'organisation, la page n'existe pas.
  if (!santa || !(await hasOrganizerAccess(santa.id))) notFound();
  const found = await roleForOrganizer(santa.id, participantId);
  if (!found) notFound();
  return (
    <section className="flex flex-col gap-3">
      <p className="m-0 text-[13px] tracking-[0.18em] text-ink-soft uppercase">
        Contrôle de l&apos;organisation
      </p>
      <h1 className="m-0 font-display-72 text-[34px] leading-tight">{found.name}</h1>
      <p className="m-0 text-[22px]">
        Rôle : <strong>{found.role === "gr" ? "Krampus" : "Père Noël"}</strong>
        {found.out ? " (déjà démasqué)" : " (encore caché)"}
      </p>
    </section>
  );
}
