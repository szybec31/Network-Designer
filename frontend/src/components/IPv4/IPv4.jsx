import { useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import LiveNote from "../../live/LiveNote";
import { useLiveDocument } from "../../live/ProjectLive";
import { api, downloadFile } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import "./IPv4.css";
import { notify } from "../../ui/notify";

// Dostępne rozmiary podsieci (liczba hostów użytkowych: 2^n - 2)
const SUBNET_SIZES = [2, 6, 14, 30, 62, 126, 254, 510, 1022];

const Addressing = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const notifyError = useApiNotify();
  const [network, setNetwork] = useState("");
  const [counts, setCounts] = useState(SUBNET_SIZES.map(() => 0));
  const [includeVlans, setIncludeVlans] = useState(false);
  // tabela adresacji liczona jest na serwerze; wynik trafia na żywo do wszystkich osób w projekcie
  const { data: table = [], canEdit, lastChange } = useLiveDocument("ipv4");
  const { data: vlans = [] } = useLiveDocument("vlan");

  const handleCountChange = (index, value) => {
    setCounts((prev) => prev.map((count, i) => (i === index ? Math.max(0, parseInt(value, 10) || 0) : count)));
  };

  const buildSubnets = () => {
    const subnets = SUBNET_SIZES.flatMap((hosts, i) => Array(counts[i]).fill({ hosts, vlan: "" }));
    if (includeVlans) {
      vlans.forEach((vlan) => {
        const hosts = parseInt(vlan.hosts, 10);
        if (!Number.isNaN(hosts)) subnets.push({ hosts, vlan: vlan.work_group || "" });
      });
    }
    return subnets;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const subnets = buildSubnets();
    if (subnets.length === 0) {
      notify.warning(t("ipv4:subnetsRequired"));
      return;
    }

    try {
      await api.post(`/api/projects/${id}/ipv4/`, { network: network.trim(), subnets });
      notify.success(t("ipv4:addressingSuccess"));
    } catch (err) {
      notifyError(err);
    }
  };

  const downloadCSV = () =>
    downloadFile(`/api/projects/${id}/ipv4/export/`, `adresacja_projekt_${id}.csv`).catch(notifyError);

  return (
    <PageLayout backTo={`/project/${id}`} info={["ipv4:info_p1", "ipv4:info_p2"]}>
      <main className={`main-content ipv4-layout ${canEdit ? "" : "read-only"}`}>
        {canEdit && (
          <div className="card ipv4-form-card">
            <form onSubmit={handleSubmit} className="ipv4-form">
              <h2>{t("ipv4:networkAddress")}</h2>
              <input
                type="text"
                className="network-input"
                value={network}
                placeholder="150.48.128.0/18"
                onChange={(e) => setNetwork(e.target.value)}
                required
              />
              <div>
                <label className="check">
                  <input type="checkbox" checked={includeVlans} onChange={(e) => setIncludeVlans(e.target.checked)} />
                  {t("ipv4:includeVlans")}
                </label>
              </div>

              <h3 className="section-label">{t("ipv4:usableAddresses")}</h3>
              <div className="subnet-sizes">
              {SUBNET_SIZES.map((hosts, index) => (
                <div key={hosts} className="subnet-size">
                  <span className="subnet-hosts">{hosts}</span>
                  <span className="muted">×</span>
                  <input
                    type="number"
                    className="number-of-networks"
                    min="0"
                    max="10000"
                    value={counts[index]}
                    onChange={(e) => handleCountChange(index, e.target.value)}
                  />
                </div>
              ))}
              </div>

              <button type="submit" className="btn-primary btn-block">
                {t("ipv4:performAddressing")}
              </button>
            </form>
          </div>
        )}

        <div className="card ipv4-table-card">
          <div className="card-header">
            <h2>{t("ipv4:ipv4Table")}</h2>
            <button onClick={downloadCSV}>⤓ {t("ipv4:downloadCsv")}</button>
          </div>

          {table.length > 0 ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t("ipv4:number")}</th>
                    <th>{t("ipv4:hosts")}</th>
                    <th>{t("ipv4:networkAddress")}</th>
                    <th>{t("ipv4:firstHost")}</th>
                    <th>{t("ipv4:lastHost")}</th>
                    <th>{t("ipv4:broadcast")}</th>
                    <th>{t("ipv4:mask")}</th>
                    <th>{t("ipv4:prefix")}</th>
                    <th>{t("ipv4:vlan")}</th>
                  </tr>
                </thead>
                <tbody>
                  {table.map((row) => (
                    <tr key={row.number}>
                      <td>{row.number}</td>
                      <td>{row.hosts}</td>
                      <td className="mono">{row.network}</td>
                      <td className="mono">{row.first_host}</td>
                      <td className="mono">{row.last_host}</td>
                      <td className="mono">{row.broadcast}</td>
                      <td className="mono">{row.mask}</td>
                      <td className="mono">{row.prefix}</td>
                      <td>{row.vlan || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty-state">—</p>
          )}
          <LiveNote lastChange={lastChange} canEdit={canEdit} />
        </div>
      </main>
    </PageLayout>
  );
};

export default Addressing;
