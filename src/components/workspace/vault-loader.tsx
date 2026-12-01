"use client";

import dynamic from "next/dynamic";
import { LogoMark } from "@/components/brand/logo";

function Splash() {
  return (
    <div
      className="flex h-dvh items-center justify-center bg-background"
      aria-busy="true"
      aria-label="Carregando o vault"
    >
      <LogoMark className="size-10 animate-pulse" />
    </div>
  );
}

// O app depende de APIs do navegador (IndexedDB, localStorage, CodeMirror): sem SSR.
const VaultApp = dynamic(() => import("./vault-app").then((m) => m.VaultApp), {
  ssr: false,
  loading: Splash,
});

export function VaultLoader() {
  return <VaultApp />;
}
