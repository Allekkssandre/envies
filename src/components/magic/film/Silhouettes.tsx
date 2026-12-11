/** Silhouettes du film, en ombres chinoises. Purement décoratives. */

export function KrampusShape({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 620" className={className} aria-hidden="true">
      <path
        fill="currentColor"
        d="M118 92c-30-16-52-52-48-86 10 30 28 50 52 60-6-22-4-40 6-54-2 26 6 46 22 58 4-2 9-3 14-3s10 1 14 3c16-12 24-32 22-58 10 14 12 32 6 54 24-10 42-30 52-60 4 34-18 70-48 86 6 10 9 22 8 34l-6 20c14 10 30 26 44 52l34 70c6 14 4 24-4 30l10 28c2 8-6 10-10 4l-14-24-6 26c-2 8-10 8-10 0l2-30-26-48c4 40 4 90 10 140 8 64 30 110 44 160H54c14-50 36-96 44-160 6-50 6-100 10-140l-26 48 2 30c0 8-8 8-10 0l-6-26-14 24c-4 6-12 4-10-4l10-28c-8-6-10-16-4-30l34-70c14-26 30-42 44-52l-6-20c-1-12 2-24 8-34z"
      />
    </svg>
  );
}

export function ElfShape({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 150" className={className} aria-hidden="true">
      <path
        fill="currentColor"
        d="M40 0c4 10 2 18 16 34 6 6 8 12 4 16-4-4-10-6-16-6 8 4 12 12 12 20 0 6-3 11-8 14l14 22c4 6 2 12-4 12l-8-8 2 40h-10l-2-28-2 28H28l2-40-8 8c-6 0-8-6-4-12l14-22c-5-3-8-8-8-14 0-10 6-18 14-22-6 0-10 2-14 4 2-10 12-14 16-22z"
      />
    </svg>
  );
}

export function SantaShape({ className, flip }: { className?: string; flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 160 220"
      className={className}
      aria-hidden="true"
      style={flip ? { transform: "scaleX(-1)" } : undefined}
    >
      <path
        fill="currentColor"
        d="M70 10c22-6 42 8 50 30 6 2 10 8 8 14-4 6-12 6-16 2l-6-6c-4 2-8 3-12 3 16 6 26 22 26 40 0 8-2 14-6 20 24 10 40 34 44 70l2 37H0l2-37c4-36 20-60 44-70-4-6-6-12-6-20 0-18 10-34 26-40-12-2-20-10-20-22 0-10 10-18 24-21z"
      />
      <circle cx="120" cy="52" r="9" fill="currentColor" opacity="0.9" />
    </svg>
  );
}

export function LanternShape({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 70" className={className} aria-hidden="true">
      <path fill="currentColor" d="M18 0h4v8h-4zM10 10h20l4 8v34l-4 8H10l-4-8V18z" />
      <ellipse cx="20" cy="36" rx="9" ry="14" fill="#ffd27a" />
    </svg>
  );
}

/** Masque de Krampus, coupé en deux moitiés qui se séparent quand il tombe. */
export function Mask({ side }: { side: "left" | "right" }) {
  const id = `mg-mask-${side}`;
  return (
    <svg viewBox="0 0 240 300" className="mg-film-mask-half" data-side={side} aria-hidden="true">
      <defs>
        <clipPath id={id}>
          {side === "left" ? (
            <path d="M0 0H122L112 60L128 110L108 160L124 210L114 300H0Z" />
          ) : (
            <path d="M122 0H240V300H114L124 210L108 160L128 110L112 60Z" />
          )}
        </clipPath>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a1a12" />
          <stop offset="1" stopColor="#0c0806" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${id})`}>
        <path
          fill={`url(#${id}-g)`}
          stroke="#b8862f"
          strokeWidth="2"
          d="M34 40C10 10 4-6 2 0c-4 30 6 60 30 80C24 120 26 170 50 214c20 38 46 70 70 80 24-10 50-42 70-80 24-44 26-94 18-134 24-20 34-50 30-80-2-6-8 10-32 40-22-16-50-24-86-24S56 24 34 40z"
        />
        <path
          fill="#000"
          d="M62 120c16-14 36-14 46 6-16 10-34 10-46-6zM178 120c-16-14-36-14-46 6 16 10 34 10 46-6z"
        />
        <path
          fill="#e8c170"
          opacity="0.85"
          d="M84 122a5 5 0 1 0 10 0 5 5 0 1 0-10 0zM146 122a5 5 0 1 0 10 0 5 5 0 1 0-10 0z"
        />
        <path fill="none" stroke="#b8862f" strokeWidth="2" d="M90 220c20 12 40 12 60 0" />
      </g>
    </svg>
  );
}
