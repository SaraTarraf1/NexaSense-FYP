import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import EquipmentAlerts from "../components/EquipmentAlerts";
import EquipmentLayout from "../components/EquipmentLayout";
import EquipmentPicker from "../components/EquipmentPicker";
import MonitoringConnection from "../components/MonitoringConnection";
import { useEquipmentMonitoring } from "../hooks/useEquipmentMonitoring";
import { getAllEquipment } from "../services/equipmentService";
import { EquipmentMonitoringPanel } from "./EquipmentMonitoring";
import "./History.css";

const alertStatuses = new Set(["open", "closed"]);

function MonitoringSelection({ equipmentId }) {
  const navigate = useNavigate();
  const state = useEquipmentMonitoring(equipmentId, true);
  return <>
    <div className="workspace-live-banner monitoring-selection-bar">
      <MonitoringConnection {...state} />
      {state.monitoring?.inspection_id &&
        <Link to={`/inspections/${state.monitoring.inspection_id}`}>View {state.monitoring.is_live ? "live" : "recorded"} inspection →</Link>}
    </div>
    <EquipmentMonitoringPanel {...state} showTrends onOpenAlerts={() => navigate(`/alerts?equipment=${equipmentId}`)} />
  </>;
}

export default function EquipmentWorkspace({ mode }) {
  const [params, setParams] = useSearchParams();
  const equipmentId = params.get("equipment") ?? "";
  const alertStatus = alertStatuses.has(params.get("status")) ? params.get("status") : "";
  const [registry, setRegistry] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    getAllEquipment({ signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setRegistry({ data }); })
      .catch(error => { if (!controller.signal.aborted) setRegistry({ error: error.message }); });
    return () => controller.abort();
  }, []);
  const selection = registry?.data?.find(item => String(item.id) === equipmentId);
  const isAlerts = mode === "alerts";
  const title = isAlerts ? "Alerts" : "Equipment monitoring";

  function update(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  }

  return <EquipmentLayout breadcrumb={isAlerts ? "Alerts" : "Monitoring"}><div className={`history-page ${isAlerts ? "alerts-workspace" : "monitoring-workspace"}`}>
    <header className="workspace-page-header"><h1>{title}</h1>
      <p>{isAlerts ? "Review equipment alerts and their supporting findings." : "Follow live inspections and review the latest saved measurements."}</p>
    </header>
    <div className="history-card history-filters workspace-equipment-filters">
      <EquipmentPicker items={registry?.data} value={equipmentId} onChange={value => update("equipment", value)} />
      {isAlerts && <div className="workspace-filter-tabs" role="group" aria-label="Alert status">
        {[["", "All alerts"], ["open", "Active"], ["closed", "Resolved"]].map(([value, name]) =>
          <button key={name} type="button" aria-pressed={alertStatus === value} onClick={() => update("status", value)}>{name}</button>
        )}
      </div>}
    </div>
    {!registry && <p role="status">Loading equipment…</p>}
    {registry?.error && <p role="alert">{registry.error}</p>}
    {registry?.data?.length === 0 && <p>No equipment registered. <Link to="/equipment/new">Register equipment</Link></p>}
    {registry?.data && equipmentId && !selection && <p role="alert">Access denied or equipment unavailable.</p>}
    {!equipmentId && registry?.data?.length > 0 && (
      <section className="history-card workspace-empty"><h2>Choose equipment</h2>
        <p>{isAlerts ? "Select equipment to see its alerts." : "Select equipment to see its latest readings and inspection status."}</p>
      </section>
    )}
    {selection && <section className="workspace-selection" aria-label={selection.name}>
      {isAlerts ? <EquipmentAlerts key={`${equipmentId}/${alertStatus}`} equipmentId={selection.id} equipmentName={selection.name} equipmentIdentifier={selection.identifier} status={alertStatus} showSummary /> :
        <><header className="workspace-selection-heading"><h2>{selection.name}</h2>
          <Link to={`/equipment/${selection.id}`}>Equipment details · {selection.identifier} →</Link>
        </header><MonitoringSelection key={equipmentId} equipmentId={selection.id} /></>}
    </section>}
  </div></EquipmentLayout>;
}
