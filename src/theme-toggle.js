const STORAGE_KEY = "theme";
const THEME_EVENT = "studymate-theme-change";

/**
 * Resolve the initial theme from localStorage, defaulting to "dark".
 */
export function getInitialTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") {
      return saved;
    }
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return "dark";
}

/**
 * Apply the given theme ("dark" | "light") to the document root and persist it.
 */
export function applyTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);

  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore storage access errors.
  }

  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: next }));
  return next;
}

/**
 * Toggle between "dark" and "light" themes.
 */
export function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme");
  const next = current === "light" ? "dark" : "light";
  return applyTheme(next);
}

/**
 * Subscribe to theme changes across mounted toggle buttons.
 */
export function subscribeThemeChange(listener) {
  const handler = (event) => listener(event.detail);
  window.addEventListener(THEME_EVENT, handler);
  return () => window.removeEventListener(THEME_EVENT, handler);
}

export function initThemeToggle() {
  const initial = getInitialTheme();
  document.documentElement.setAttribute("data-theme", initial);
  return initial;
}
