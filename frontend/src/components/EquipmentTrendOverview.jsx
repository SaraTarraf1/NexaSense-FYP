import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getEquipmentHistory } from "../services/equipmentService";
import { sensorLabel } from "../utils/sensorLabels";
import { HealthStatusBadge } from "./EquipmentHealthAssessment";
import SensorTrendChart from "./SensorTrendChart";
import "../pages/History.css";

export default function EquipmentTrendOverview({ equipmentId, monitoring }) {
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const start = new Date();
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    getEquipmentHistory(equipmentId, null, { start: start.toISOString(), end: end.toISOString() }, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult({ sensors: data.sensors }); })
      .catch(error => { if (!controller.signal.aborted) setResult({ error: error.message }); });
    return () => controller.abort();
  }, [equipmentId]);

  const groups = result?.sensors?.filter(group => group.points.length) ?? [];
  const keyFor = group => JSON.stringify([group.sensor_type, group.unit]);
  const current = groups.find(group => keyFor(group) === selected) ?? groups[0];
  const fault = monitoring?.faults[0];
  const health = monitoring?.health_history.slice(0, 7) ?? [];
  return <div className="equipment-detail-insights">
    <section className="eq-detail-card equipment-detail-trend">
      <h2>Sensor trends</h2>
      <p>Last 7 days</p>
      {!result && <p role="status">Loading trends…</p>}
      {result?.error && <p role="alert">{result.error}</p>}
      {result?.sensors && !current && <p>No valid readings in this period.</p>}
      {current && <>
        <div className="equipment-trend-choices" role="group" aria-label="Sensor trend">
          {groups.map(group => <button type="button" key={keyFor(group)} aria-pressed={keyFor(current) === keyFor(group)}
            onClick={() => setSelected(keyFor(group))}>{sensorLabel(group.sensor_type)} · {group.unit}</button>)}
        </div>
        <SensorTrendChart group={current} />
      </>}
      <Link to={`/history?equipment=${equipmentId}`}>Open full sensor history →</Link>
    </section>
    <div className="equipment-detail-insights-side">
      <section className="eq-detail-card">
        <h2>Latest fault</h2>
        {fault ? <>
          <strong>{fault.matches[0]?.fault_type.replaceAll("_", " ") ?? fault.status}</strong>
          <p>{fault.message}</p>
          <Link to={`/history?equipment=${equipmentId}&section=faults`}>View fault history →</Link>
        </> : <p>No fault recorded for the latest inspection.</p>}
      </section>
      <section className="eq-detail-card">
        <h2>Health history</h2>
        {health.length ? <ul>{health.map(item => <li key={item.id}>
          <HealthStatusBadge status={item.status} />
          <time dateTime={item.assessed_at}>{new Date(item.assessed_at).toLocaleDateString()}</time>
        </li>)}</ul> : <p>No health assessments recorded.</p>}
      </section>
    </div>
  </div>;
}
