import { useEffect } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { api } from "../../api/client";
import { isAuthenticated } from "../../api/auth";
import { live } from "../../live/connection";

const PING_INTERVAL_MS = 30_000; // backend uznaje użytkownika za online przez 60 s od pingu

// Strony wymagające zalogowania. Dodatkowo cyklicznie wysyła ping (status online)
// i utrzymuje połączenie WebSocket.
export const RequireAuth = () => {
  const loggedIn = isAuthenticated();

  useEffect(() => {
    if (!loggedIn) return undefined;
    const ping = () => api.post("/api/users/me/ping/").catch(() => {});
    const interval = setInterval(ping, PING_INTERVAL_MS);
    live.start(); // WebSocket: współpraca na żywo, powiadomienia
    return () => {
      clearInterval(interval);
      live.stop();
    };
  }, [loggedIn]);

  return loggedIn ? <Outlet /> : <Navigate to="/login" replace />;
};

// Strony tylko dla niezalogowanych (logowanie, rejestracja) – zalogowany trafia na dashboard.
export const GuestOnly = () => (isAuthenticated() ? <Navigate to="/dashboard" replace /> : <Outlet />);
