// Powiadomienia (toasty) i okno potwierdzenia w stylu aplikacji – zamiast alert() / confirm().
// Moduł nie zależy od Reacta, więc można go używać także poza komponentami (np. w kliencie API).
// Wyświetla je komponent <NotificationHost />, renderowany raz w App.

import i18n from "../i18n";

const FLASH_KEY = "flash-notification";
const DURATION = { success: 4000, info: 4500, warning: 6000, error: 7000 };

let state = { toasts: [], confirm: null };
let nextId = 1;
const listeners = new Set();

function setState(changes) {
  state = { ...state, ...changes };
  listeners.forEach((listener) => listener());
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSnapshot() {
  return state;
}

export function dismiss(id) {
  setState({ toasts: state.toasts.filter((toast) => toast.id !== id) });
}

function show(type, message) {
  if (!message) return;
  const id = nextId++;
  setState({ toasts: [...state.toasts, { id, type, message: String(message) }] });
  setTimeout(() => dismiss(id), DURATION[type]);
}

export const notify = {
  success: (message) => show("success", message),
  info: (message) => show("info", message),
  warning: (message) => show("warning", message),
  error: (message) => show("error", message),

  // Komunikat, który ma przetrwać pełne przeładowanie strony (np. przekierowanie po wygaśnięciu sesji).
  flash: (type, message) => sessionStorage.setItem(FLASH_KEY, JSON.stringify({ type, message })),
};

// Pokazuje komunikat zapisany przez notify.flash() przed przeładowaniem strony.
export function showPendingFlash() {
  const raw = sessionStorage.getItem(FLASH_KEY);
  if (!raw) return;
  sessionStorage.removeItem(FLASH_KEY);
  try {
    const { type, message } = JSON.parse(raw);
    show(type in DURATION ? type : "info", message);
  } catch {
    // uszkodzony wpis – pomijamy
  }
}

/**
 * Okno potwierdzenia. Zwraca Promise<boolean>.
 *
 * @param message       treść pytania
 * @param title         nagłówek (domyślnie "Czy na pewno?")
 * @param confirmLabel  tekst przycisku potwierdzenia (domyślnie "Potwierdź")
 * @param danger        czerwony przycisk – dla operacji usuwania
 */
export function confirmDialog({ message, title, confirmLabel, danger = false }) {
  // Poprzednie, nierozstrzygnięte pytanie traktujemy jako anulowane.
  state.confirm?.resolve(false);
  return new Promise((resolve) => {
    setState({
      confirm: {
        message,
        title,
        confirmLabel,
        danger,
        resolve: (result) => {
          setState({ confirm: null });
          resolve(result);
        },
      },
    });
  });
}

// Potwierdzenie usunięcia: czerwony przycisk "Usuń".
export const confirmDelete = (message) =>
  confirmDialog({ message, danger: true, confirmLabel: i18n.t("common:delete") });
