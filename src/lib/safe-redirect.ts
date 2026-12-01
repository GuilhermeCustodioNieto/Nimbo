/** Aceita apenas caminhos internos ("/x"), bloqueando open redirects ("//evil", "/\evil", URLs absolutas). */
export function safeRedirectPath(value: unknown, fallback = "/vault"): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f]/.test(value)) return fallback;
  return value;
}
