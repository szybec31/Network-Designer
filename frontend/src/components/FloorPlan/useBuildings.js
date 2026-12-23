import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../api/client";
import { useLiveEvent } from "../../live/ProjectLive";

/**
 * Budynki projektu z piętrami (posortowanymi przez API od najniższej kondygnacji).
 * Odświeża się, gdy ktoś w projekcie zmieni budynki lub piętra ("buildings.changed").
 * Dla modułów, które korzystają z planów: lokalizacje, wybór piętra, wymiary w metrach.
 */
export default function useBuildings(projectId, { onError } = {}) {
  const [buildings, setBuildings] = useState([]);
  const [loaded, setLoaded] = useState(false);
  // obsługa błędu może być nową funkcją przy każdym renderze – nie wywołuje ponownego pobrania
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const reload = useCallback(() => {
    if (!projectId) return Promise.resolve();
    return api
      .get(`/api/projects/${projectId}/buildings/`)
      .then((data) => {
        setBuildings(data);
        setLoaded(true);
      })
      .catch((err) => {
        setLoaded(true);
        onErrorRef.current?.(err);
      });
  }, [projectId]);

  useEffect(() => {
    reload();
  }, [reload]);
  useLiveEvent("buildings.changed", reload);

  return { buildings, setBuildings, loaded, reload };
}
