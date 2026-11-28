import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getAllInspections, getInspectionReadings } from "../services/inspectionService";
import { sensorLabel } from "../utils/sensorLabels";

function Timestamp({ value }) {
  return value ? <time dateTime={value}>{new Date(value).toLocaleString()}</time> : "—";
}

export default function EquipmentHistoryPreview({ equipmentId, section, monitoring, monitoringError }) {
  const isSensors = section === "readings";
  const inspectionId = monitoring?.inspection_id;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const requestKey = isSensors && inspectionId == null ? null : `${section}/${equipmentId}/${inspectionId ?? ""}/${attempt}`;
  const current = result?.key === requestKey ? result : null;

  useEffect(() => {
    if (!requestKey) return;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const request = isSensors
      ? getInspectionReadings(inspectionId, 8, options)
      : getAllInspections(options);

    request.then((records) => {
      if (controller.signal.aborted) return;
      const matching = records.filter((item) =>
        item.equipment_id === equipmentId && (!isSensors || item.inspection_id === inspectionId)
      );
      setResult({ key: requestKey, items: matching.slice(0, isSensors ? 8 : 6) });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ key: requestKey, error: error.message });
    });
    return () => controller.abort();
  }, [requestKey, isSensors, inspectionId, equipmentId]);

  const loadError = current?.error || (isSensors && !monitoring && monitoringError);
  const loading = !loadError && (requestKey ? !current : !monitoring);
  const items = current?.items ?? [];

  return (
    <section className="eq-detail-card eq-history-preview">
      <header className="eq-history-header">
        <div>
          <h2>{isSensors ? "Sensor history" : "Recent inspections"}</h2>
          {isSensors && inspectionId != null && (
            <p>Latest readings from <Link to={`/inspections/${inspectionId}`}>inspection #{inspectionId}</Link></p>
          )}
        </div>
        <Link className="eq-history-link" to={`/history?equipment=${equipmentId}&section=${section}`}>
          {isSensors ? "Explore sensor trends" : "View full inspection history"} <span aria-hidden="true">→</span>
        </Link>
      </header>
      {loadError ? (
        <div className="eq-history-message" role="alert">
          {loadError} {current?.error && <button type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button>}
        </div>
      ) : loading ? (
        <p className="eq-history-message" role="status">{isSensors ? "Loading sensor readings…" : "Loading inspections…"}</p>
      ) : items.length === 0 ? (
        <p className="eq-history-message">{isSensors ? "No readings have been recorded for the latest inspection." : "No inspections have been recorded for this equipment."}</p>
      ) : (
        <div className="eq-history-scroll">
          {isSensors ? (
            <table className="eq-history-table" aria-label="Recent sensor readings">
              <thead><tr><th scope="col">Sensor</th><th scope="col">Reading</th><th scope="col">Validation</th><th scope="col">Recorded at</th></tr></thead>
              <tbody>{items.map((item) => (
                <tr key={item.id}>
                  <th scope="row">{sensorLabel(item.sensor_type)}</th>
                  <td>{item.value == null ? "—" : `${item.value} ${item.unit}`}</td>
                  <td><span className={`inspection-reading-state ${item.validation_status}`}>{item.validation_status}</span></td>
                  <td><Timestamp value={item.timestamp} /></td>
                </tr>
              ))}</tbody>
            </table>
          ) : (
            <table className="eq-history-table" aria-label="Recent equipment inspections">
              <thead><tr><th scope="col">Inspection</th><th scope="col">Status</th><th scope="col">Scheduled</th><th scope="col">Started</th><th scope="col">Ended</th></tr></thead>
              <tbody>{items.map((item) => (
                <tr key={item.id}>
                  <th scope="row"><Link to={`/inspections/${item.id}`}>#{item.id}</Link></th>
                  <td><span className={`inspection-status ${item.status}`}>{item.status === "active" ? "In progress" : item.status}</span></td>
                  <td><Timestamp value={item.scheduled_at} /></td>
                  <td><Timestamp value={item.started_at} /></td>
                  <td><Timestamp value={item.ended_at} /></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}
