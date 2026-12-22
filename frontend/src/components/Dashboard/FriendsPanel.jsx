import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import { useLiveEvent } from "../../live/ProjectLive";
import { confirmDialog, notify } from "../../ui/notify";

// status online zmienia się bez zdarzeń (ping co 30 s) – odświeżamy go co jakiś czas
const ONLINE_REFRESH_MS = 30_000;

const Avatar = ({ name }) => <span className="avatar">{name.charAt(0).toUpperCase()}</span>;

// Znajomi: zaproszenia (otrzymane i wysłane), lista znajomych ze statusem online, usuwanie.
// Zaproszenia i odpowiedzi docierają na żywo (zdarzenie "friends.changed").
const FriendsPanel = () => {
  const { t } = useTranslation();
  const notifyError = useApiNotify();
  const [username, setUsername] = useState("");
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [friends, setFriends] = useState([]);

  const refresh = useCallback(async () => {
    try {
      const [requests, accepted] = await Promise.all([api.get("/api/friends/requests/"), api.get("/api/friends/")]);
      setIncoming(requests.incoming);
      setOutgoing(requests.outgoing);
      setFriends(accepted);
    } catch {
      // odświeżanie w tle – błąd nie przerywa pracy (np. chwilowy brak sieci)
    }
  }, []);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, ONLINE_REFRESH_MS);
    return () => clearInterval(interval);
  }, [refresh]);
  useLiveEvent("friends.changed", refresh);

  const run = async (action, successMessage) => {
    try {
      const result = await action();
      if (successMessage) notify.success(typeof successMessage === "function" ? successMessage(result) : successMessage);
      await refresh();
      return true;
    } catch (err) {
      notifyError(err);
      return false;
    }
  };

  const sendInvite = async (e) => {
    e.preventDefault();
    const sent = await run(
      () => api.post("/api/friends/requests/", { username: username.trim() }),
      (result) => (result.status === "accepted" ? t("dashboard:now_friends") : t("dashboard:invite_sent"))
    );
    if (sent) setUsername("");
  };

  const respond = (requestId, action) => run(() => api.post(`/api/friends/requests/${requestId}/`, { action }));
  const cancelInvite = (requestId) => run(() => api.delete(`/api/friends/requests/${requestId}/`));

  const removeFriend = async (friend) => {
    const confirmed = await confirmDialog({
      title: t("dashboard:remove_friend"),
      message: t("dashboard:remove_friend_confirm", { user: friend.username }),
      confirmLabel: t("dashboard:remove_friend"),
      danger: true,
    });
    if (confirmed) run(() => api.delete(`/api/friends/${friend.user_id}/`));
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

      {incoming.length > 0 && (
        <>
          <h4 className="section-label">{t("dashboard:inv")}</h4>
          <ul className="friend-list">
            {incoming.map((request) => (
              <li key={request.id} className="friend-row request">
                <Avatar name={request.username} />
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
            <li key={friend.user_id} className="friend-row">
              <Avatar name={friend.username} />
              <span className="friend-name">{friend.username}</span>
              <span className={`status-dot ${friend.is_online ? "online" : ""}`}>
                {friend.is_online ? "online" : "offline"}
              </span>
              <button
                className="btn-sm btn-icon btn-ghost friend-remove"
                onClick={() => removeFriend(friend)}
                title={t("dashboard:remove_friend")}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-state">{t("dashboard:info")}</p>
      )}

      {outgoing.length > 0 && (
        <>
          <h4 className="section-label">{t("dashboard:sent")}</h4>
          <ul className="friend-list">
            {outgoing.map((request) => (
              <li key={request.id} className="friend-row pending">
                <Avatar name={request.username} />
                <span className="friend-name">{request.username}</span>
                <span className="muted friend-note">{t("dashboard:waiting")}</span>
                <button className="btn-sm btn-ghost" onClick={() => cancelInvite(request.id)}>
                  {t("dashboard:cancel_invite")}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
};

export default FriendsPanel;
