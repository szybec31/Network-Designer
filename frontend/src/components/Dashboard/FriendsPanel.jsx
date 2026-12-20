import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import { notify } from "../../ui/notify";

const REFRESH_INTERVAL_MS = 10_000;

// Zaproszenia do znajomych i lista znajomych ze statusem online.
const FriendsPanel = () => {
  const { t } = useTranslation();
  const notifyError = useApiNotify();
  const [username, setUsername] = useState("");
  const [requests, setRequests] = useState([]);
  const [friends, setFriends] = useState([]);

  const refresh = useCallback(async () => {
    try {
      const [pending, accepted] = await Promise.all([
        api.get("/api/friends/requests/"),
        api.get("/api/friends/"),
      ]);
      setRequests(pending);
      setFriends(accepted);
    } catch {
      // odświeżanie w tle – błąd nie przerywa pracy (np. chwilowy brak sieci)
    }
  }, []);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [refresh]);

  const sendInvite = async (e) => {
    e.preventDefault();
    try {
      await api.post("/api/friends/requests/", { username: username.trim() });
      notify.success(t("dashboard:invite_sent"));
      setUsername("");
    } catch (err) {
      notifyError(err);
    }
  };

  const respond = async (requestId, action) => {
    try {
      await api.post(`/api/friends/requests/${requestId}/`, { action });
      await refresh();
    } catch (err) {
      notifyError(err);
    }
  };

  return (
    <aside className="card friends-panel">
      <h2>{t("dashboard:add_fr")}</h2>

      <form className="add-friend" onSubmit={sendInvite}>
        <input
          placeholder={t("dashboard:placeholder")}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <button type="submit" className="btn-primary">{t("dashboard:fr_btn")}</button>
      </form>

      {requests.length > 0 && (
        <>
          <h4 className="section-label">{t("dashboard:inv")}</h4>
          <ul className="friend-list">
            {requests.map((request) => (
              <li key={request.id} className="friend-row request">
                <span className="avatar">{request.username.charAt(0).toUpperCase()}</span>
                <span className="friend-name">{request.username}</span>
                <button className="btn-sm btn-icon" onClick={() => respond(request.id, "accept")} title={t("dashboard:accept")}>✔</button>
                <button className="btn-sm btn-icon btn-danger" onClick={() => respond(request.id, "reject")} title={t("dashboard:reject")}>✖</button>
              </li>
            ))}
          </ul>
        </>
      )}

      <h4 className="section-label">{t("dashboard:fr_list")}</h4>
      {friends.length > 0 ? (
        <ul className="friend-list">
          {friends.map((friend) => (
            <li key={friend.id} className="friend-row">
              <span className="avatar">{friend.username.charAt(0).toUpperCase()}</span>
              <span className="friend-name">{friend.username}</span>
              <span className={`status-dot ${friend.is_online ? "online" : ""}`}>
                {friend.is_online ? "online" : "offline"}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-state">{t("dashboard:info")}</p>
      )}
    </aside>
  );
};

export default FriendsPanel;
