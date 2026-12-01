export const THEMES = [
  {
    id: "nimbo-dark",
    label: "Nimbo Dark",
    description: "Preto fosco e roxo",
    swatch: ["#131118", "#211e2b", "#7c3aed", "#a78bfa"],
  },
  {
    id: "midnight",
    label: "Midnight",
    description: "Azul-marinho e tons frios",
    swatch: ["#0b1120", "#152036", "#3b82f6", "#7dd3fc"],
  },
  {
    id: "crimson",
    label: "Crimson",
    description: "Preto e vermelho escuro",
    swatch: ["#120d0e", "#221819", "#b91c1c", "#f87171"],
  },
  {
    id: "nimbo-light",
    label: "Nimbo Light",
    description: "Claro, com roxo",
    swatch: ["#fbfafd", "#ece9f3", "#6d28d9", "#1c1826"],
  },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const DEFAULT_THEME: ThemeId = "nimbo-dark";
export const THEME_STORAGE_KEY = "nimbo:theme";

export function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some((t) => t.id === value);
}

/** Aplica o tema no documento e guarda em cache local (evita flash no próximo carregamento). */
export function applyTheme(theme: ThemeId) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Armazenamento indisponível (modo privado): o tema ainda vem do servidor.
  }
}

/** Script inline executado antes da pintura para aplicar o tema em cache. */
export const themeBootScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(${JSON.stringify(THEMES.map((t) => t.id))}.indexOf(t)>-1){document.documentElement.dataset.theme=t}}catch(e){}})();`;
