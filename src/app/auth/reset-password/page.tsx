import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Nova senha" };

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Defina uma nova senha"
      subtitle="Escolha uma senha que você não usa em outro lugar."
    >
      <ResetPasswordForm />
    </AuthShell>
  );
}
