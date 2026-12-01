import type { useVaultActions } from "@/features/vault/use-vault-actions";

/** Título da nota diária no formato ISO (AAAA-MM-DD), compatível com o plugin Daily Notes do Obsidian. */
export function dailyNoteTitle(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function openDailyNote(actions: ReturnType<typeof useVaultActions>) {
  await actions.openLink(dailyNoteTitle());
}
