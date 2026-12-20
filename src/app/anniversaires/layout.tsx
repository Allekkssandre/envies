import type { Metadata } from "next";
import type { ReactNode } from "react";

// Les anniversaires ont leur propre nom : on n'y écrit pas « Envies », le nom des listes d'envies.
export const metadata: Metadata = {
  title: { default: "Anniversaires", template: "%s · Anniversaires" },
  applicationName: "Anniversaires",
  appleWebApp: { title: "Anniversaires" },
  openGraph: { siteName: "Anniversaires" },
};

export default function BirthdaysLayout({ children }: { children: ReactNode }) {
  return children;
}
