import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, errorMessage } from "../api/client";
import { notify } from "../ui/notify";

// Kody błędów, po których nie ma sensu zostawać na stronie projektu.
const LEAVE_PAGE_CODES = ["project_not_found", "project_forbidden"];

/**
 * Zwraca funkcję obsługi błędu API:
 * - wygasła sesja jest już obsłużona przez klienta API -> zwraca null,
 * - brak projektu / brak dostępu -> komunikat i powrót na dashboard -> zwraca null,
 * - pozostałe -> zwraca przetłumaczony komunikat do wyświetlenia przez komponent.
 */
export function useApiError() {
  const navigate = useNavigate();

  return useCallback(
    (err) => {
      if (!(err instanceof ApiError)) {
        console.error(err);
        return errorMessage(err);
      }
      if (err.code === "session_expired") return null;

      const message = errorMessage(err);
      if (LEAVE_PAGE_CODES.includes(err.code)) {
        notify.error(message);
        navigate("/dashboard");
        return null;
      }
      return message;
    },
    [navigate]
  );
}

// Wariant pokazujący komunikat jako powiadomienie (toast).
export function useApiNotify() {
  const handleError = useApiError();
  return useCallback(
    (err) => {
      const message = handleError(err);
      notify.error(message);
    },
    [handleError]
  );
}
