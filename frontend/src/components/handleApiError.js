// src/utils/handleApiError.js
export async function handleApiError(res, navigate) {
  if (res.status === 401) {
    alert("Sesja wygasła. Zaloguj się ponownie.");
    localStorage.removeItem("access");
    navigate("/login");
    return true; // błąd obsłużony
  }

  if (res.status === 403) {
    alert("Brak dostępu (403).");
    navigate("/dashboard");
    return true;
  }

  if (res.status === 404) {
    alert("Nie masz dostępu do tego zasobu lub zasób nie istnieje (404).");
    navigate("/dashboard");
    return true;
  }

  return false; // nieobsłużony — komponent sam może reagować
}
