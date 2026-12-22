import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import { api } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import { useLiveEvent, useProjectLive } from "../../live/ProjectLive";
import { confirmDialog, notify } from "../../ui/notify";
import "./ShareProject.css";

const ROLES = ["viewer", "editor"];

// Członkowie projektu: właściciel udostępnia projekt znajomym z rolą (odczyt / edycja),
// zmienia role i odbiera dostęp. Zmiany działają od razu u członków (WebSocket).
const ShareProject = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const notifyError = useApiNotify();
  const { others } = useProjectLive();
  const [members, setMembers] = useState(null);
  const [friends, setFriends] = useState([]);
  const [newRoles, setNewRoles] = useState({});

  const membersUrl = `/api/projects/${id}/members/`;

  const refresh = useCallback(() => {
    Promise.all([api.get(membersUrl), api.get("/api/friends/")])
      .then(([memberData, friendData]) => {
        setMembers(memberData);
        setFriends(friendData);
      })
      .catch(notifyError);
  }, [membersUrl, notifyError]);

  useEffect(() => {
    refresh();
  }, [refresh]);
  useLiveEvent(["members.changed", "friends.changed"], refresh);

  const present = useMemo(() => new Set(others.map((user) => user.id)), [others]);
  const memberIds = new Set((members?.members ?? []).map((member) => member.user_id));
  const candidates = friends.filter((friend) => !memberIds.has(friend.user_id));

  const share = async (friend) => {
    try {
      await api.post(membersUrl, { username: friend.username, role: newRoles[friend.user_id] ?? "viewer" });
      notify.success(t("share:shared", { user: friend.username }));
      refresh();
    } catch (err) {
      notifyError(err);
    }
  };

  const changeRole = async (member, role) => {
    try {
      await api.patch(`${membersUrl}${member.user_id}/`, { role });
      refresh();
    } catch (err) {
      notifyError(err);
    }
  };

  const remove = async (member) => {
    const confirmed = await confirmDialog({
      title: t("share:remove"),
      message: t("share:remove_confirm", { user: member.username }),
      confirmLabel: t("share:remove"),
      danger: true,
    });
    if (!confirmed) return;
    try {
      await api.delete(`${membersUrl}${member.user_id}/`);
      refresh();
    } catch (err) {
      notifyError(err);
    }
  };

  const renderStatus = (userId, online) =>
    present.has(userId) ? (
      <span className="status-dot online">{t("share:in_project")}</span>
    ) : (
      <span className={`status-dot ${online ? "online" : ""}`}>{online ? "online" : "offline"}</span>
    );

  return (
    <PageLayout backTo={`/project/${id}`} info={["share:info_p1", "share:info_p2"]}>
      <main className="main-content share-page">
        <section className="card">
          <div className="card-header">
            <h2>{t("share:members_title")}</h2>
          </div>

          {members && (
            <ul className="member-list">
              <li className="member-row">
                <span className="avatar">{members.owner.username.charAt(0).toUpperCase()}</span>
                <span className="member-name">{members.owner.username}</span>
                <span className="badge accent">{t("live:role_owner")}</span>
              </li>

              {members.members.map((member) => (
                <li key={member.user_id} className="member-row">
                  <span className="avatar">{member.username.charAt(0).toUpperCase()}</span>
                  <span className="member-name">{member.username}</span>
                  {renderStatus(member.user_id, member.is_online)}
                  <select
                    value={member.role}
                    aria-label={t("share:role")}
                    onChange={(e) => changeRole(member, e.target.value)}
                  >
                    {ROLES.map((role) => (
                      <option key={role} value={role}>
                        {t(`live:role_${role}`)}
                      </option>
                    ))}
                  </select>
                  <button className="btn-ghost btn-sm btn-icon" title={t("share:remove")} onClick={() => remove(member)}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          {members?.members.length === 0 && <p className="empty-state">{t("share:no_members")}</p>}
        </section>

        <section className="card">
          <div className="card-header">
            <h2>{t("share:add_title")}</h2>
          </div>
          <p className="muted share-hint">{t("share:roles_hint")}</p>

          {candidates.length > 0 ? (
            <ul className="member-list">
              {candidates.map((friend) => (
                <li key={friend.user_id} className="member-row">
                  <span className="avatar">{friend.username.charAt(0).toUpperCase()}</span>
                  <span className="member-name">{friend.username}</span>
                  <select
                    value={newRoles[friend.user_id] ?? "viewer"}
                    aria-label={t("share:role")}
                    onChange={(e) => setNewRoles((prev) => ({ ...prev, [friend.user_id]: e.target.value }))}
                  >
                    {ROLES.map((role) => (
                      <option key={role} value={role}>
                        {t(`live:role_${role}`)}
                      </option>
                    ))}
                  </select>
                  <button className="btn-primary btn-sm" onClick={() => share(friend)}>
                    {t("share:share_btn")}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty-state">
              {friends.length === 0 ? t("share:no_friends") : t("share:all_shared")}{" "}
              <Link to="/dashboard">{t("share:go_dashboard")}</Link>
            </p>
          )}
        </section>
      </main>
    </PageLayout>
  );
};

export default ShareProject;
