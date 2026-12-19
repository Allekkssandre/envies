import Link from "next/link";
import type { ReactNode } from "react";
import { Halo } from "@/components/ui/Foliage";
import { cn } from "@/lib/cn";

/** Ciel doré texturé et panneau papier : toutes les pages des anniversaires. */
export function BirthdayShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-clip tex-ciel text-ink sm:items-center sm:px-6 sm:pb-16">
      <span aria-hidden="true" className="absolute inset-0 grain-overlay opacity-40" />
      <Halo tone="ochre" strength={0.22} className="top-[120px] -right-[320px]" />
      <Halo tone="olive" strength={0.14} className="top-[720px] -left-[360px]" />
      <header className="relative flex h-[76px] w-full max-w-[960px] shrink-0 items-center justify-between px-4 sm:h-24 sm:px-0">
        <Link
          href="/anniversaires"
          className="inline-flex min-h-11 items-center font-display-72 text-[26px] text-ink italic no-underline sm:text-[30px]"
        >
          Anniversaires
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-ink-soft no-underline hover:text-ink"
        >
          Envies
        </Link>
      </header>
      <main
        className={cn(
          "relative flex flex-1 flex-col gap-8 rounded-t-sheet bg-paper px-4 pt-7 pb-14 text-ink sm:flex-none sm:rounded-[32px] sm:border sm:border-white/60 sm:bg-paper/95 sm:px-12 sm:pt-11 sm:pb-12 sm:shadow-modal",
          wide ? "sm:w-full sm:max-w-[960px]" : "sm:w-[620px]",
        )}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-50 grain-fine"
        />
        {children}
      </main>
    </div>
  );
}

/** Titre de section d'un panneau. */
export function BirthdaySection({
  title,
  hint,
  children,
  className,
}: {
  title: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("relative flex flex-col gap-4", className)} aria-label={title}>
      <div className="flex flex-col gap-1 border-b border-ink/12 pb-3">
        <h2 className="m-0 font-display-72 text-[26px] leading-tight font-normal sm:text-[30px]">{title}</h2>
        {hint ? <p className="m-0 text-sm leading-normal text-ink-soft">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}
