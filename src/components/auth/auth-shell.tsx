import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-full flex-col overflow-hidden bg-background">
      {/* Brilho de fundo sutil, sem imagens */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[-30%] left-1/2 h-[640px] w-[900px] -translate-x-1/2 rounded-full opacity-60 blur-3xl"
        style={{
          background:
            "radial-gradient(closest-side, color-mix(in srgb, var(--primary) 28%, transparent), transparent)",
        }}
      />
      <header className="relative z-10 px-6 pt-6 sm:px-10">
        <Link href="/login" aria-label="Nimbo — início" className="inline-flex">
          <Logo />
        </Link>
      </header>
      <main className="relative z-10 flex flex-1 items-start justify-center px-4 pt-[8vh] pb-16 sm:items-center sm:pt-0">
        <div className="w-full max-w-[400px] animate-slide-up">
          <div className="mb-7 text-center">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
            {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
          </div>
          <div className="rounded-xl border border-border bg-surface/80 p-6 shadow-dialog backdrop-blur-sm sm:p-7">
            {children}
          </div>
          {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
