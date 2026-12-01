import type { Metadata } from "next";
import { Providers } from "@/components/providers";
import { VaultLoader } from "@/components/workspace/vault-loader";

export const metadata: Metadata = { title: "Vault" };

/**
 * O vault é uma aplicação client-side: os dados vêm direto do Supabase com o JWT do usuário
 * (protegidos por RLS). A rota é protegida pelo proxy.ts.
 */
export default function VaultPage() {
  return (
    <Providers>
      <VaultLoader />
    </Providers>
  );
}
