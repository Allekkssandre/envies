"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Le film de la révélation, en plein écran, lancé par le joueur (le son exige un geste). */
export function FilmPlayer({ src, onClose }: { src: string; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const start = () => {
    setStarted(true);
    void video.current?.play();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Le film de la révélation"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/95 p-3 sm:p-8"
    >
      <button
        type="button"
        onClick={onClose}
        className="mg-btn-ghost absolute top-3 right-3 z-10 min-h-11 sm:top-5 sm:right-5"
      >
        <X aria-hidden="true" size={18} strokeWidth={1.7} />
        Passer le film
      </button>
      <div className="relative w-full max-w-[1120px]">
        <video
          ref={video}
          src={src}
          controls={started}
          playsInline
          preload="metadata"
          onEnded={onClose}
          className="aspect-video w-full rounded-[14px] bg-black"
        />
        {started ? null : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 rounded-[14px] bg-black/70 text-center">
            <p className="mg-kicker m-0">Le dernier chapitre</p>
            <button type="button" className="mg-btn min-h-11" onClick={start}>
              Lancer le film
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
