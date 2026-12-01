import { cn } from "@/lib/utils/cn";

/**
 * Marca do Nimbo: uma nuvem (nimbus) formada por três nós conectados —
 * conhecimento como uma rede leve de ideias.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={cn("size-6", className)}>
      <defs>
        <linearGradient id="nimbo-g" x1="4" y1="6" x2="28" y2="27" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--primary)" />
        </linearGradient>
      </defs>
      <path
        d="M9.5 25.5h13.25a5.75 5.75 0 0 0 .9-11.43A8 8 0 0 0 8.2 13.6 6 6 0 0 0 9.5 25.5Z"
        fill="url(#nimbo-g)"
        fillOpacity="0.16"
        stroke="url(#nimbo-g)"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="m11.5 19.5 4.5-4 5 3.5"
        stroke="url(#nimbo-g)"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="11.5" cy="19.5" r="1.9" fill="var(--accent)" />
      <circle cx="16" cy="15.5" r="1.9" fill="var(--primary)" />
      <circle cx="21" cy="19" r="1.9" fill="var(--accent)" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight text-foreground">Nimbo</span>
    </span>
  );
}
