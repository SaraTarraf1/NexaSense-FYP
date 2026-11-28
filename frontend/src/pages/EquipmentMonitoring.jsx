
import { Navigate, useParams } from "react-router-dom";

import FaultClassifications from "../components/FaultClassifications";
import EquipmentHealthAssessment from "../components/EquipmentHealthAssessment";
import SensorTrendChart from "../components/SensorTrendChart";
import { sensorLabel } from "../utils/sensorLabels";
import "./EquipmentMonitoring.css";

function formatDate(value) {
  return value ? new Date(value).toLocaleString() : "Not available";
}

function MonitoringTrend({ sensor, readings = [], unavailable }) {
  const points = readings.filter(reading => reading.sensor_type === sensor.sensor_type && reading.unit === sensor.unit)
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  if (!points.length) return <p className="monitoring-trend-empty">{unavailable ? "Sensor trend temporarily unavailable." : "No valid readings for this trend yet."}</p>;
  const values = points.map(point => point.value);
  return <SensorTrendChart group={{
    sensor_type: sensor.sensor_type, unit: sensor.unit, points,
    minimum: Math.min(...values), maximum: Math.max(...values),
  }} />;
}

export function EquipmentMonitoringPanel({ monitoring, loading, onOpenAlerts, healthAndFaults = false, overview = false, showTrends = false }) {
  return (
    <section
      className="monitoring-page monitoring-embedded"
      aria-label={healthAndFaults ? "Equipment health and faults" : "Equipment monitoring"}
    >
        {loading && <p role="status">Loading monitoring data...</p>}

        {monitoring && healthAndFaults && (
          <div className="eq-health-grid">
            <EquipmentHealthAssessment monitoring={monitoring} />
            <FaultClassifications monitoring={monitoring} />
          </div>
        )}

        {monitoring && !healthAndFaults && (
          <>
            {!overview && <>
            <header className="monitoring-header">
              <div>
                <h2>Monitoring status</h2>
                <p>{monitoring.equipment_type}</p>
              </div>

              <span className={`monitoring-badge ${monitoring.monitoring_status}`}>
                {monitoring.monitoring_status.toUpperCase()}
              </span>
            </header>

            <section className="monitoring-overview">
              <article className="monitoring-info-card">
                <h2>Equipment Status</h2>
                <strong>{monitoring.equipment_status}</strong>
              </article>

              <article className="monitoring-info-card">
                <h2>Inspection Status</h2>
                <strong>
                  {monitoring.equipment_status === "inactive"
                    ? "Inactive"
                    : monitoring.inspection_status || "No inspection"}
                </strong>
              </article>

              <article className="monitoring-info-card">
                <h2>Monitoring Mode</h2>
                <strong>
                  {monitoring.is_live ? "Live" : "Historical"}
                </strong>
              </article>
            </section>

            <section className="monitoring-section monitoring-alert-summary">
              <div>
                <h2>Equipment open alerts</h2>
                <p>
                  <strong>{monitoring.alert_summary.critical}</strong> critical
                  <span aria-hidden="true"> · </span>
                  <strong>{monitoring.alert_summary.warning}</strong> warning
                </p>
              </div>
              <button type="button" className="eq-text-link" onClick={onOpenAlerts}>View alerts</button>
            </section>
            </>}

            <section className="monitoring-section">
              <h2>{overview ? "Latest readings" : showTrends ? "Sensor trends" : "Sensor monitoring"}</h2>

              <div className="monitoring-sensor-grid">
                {monitoring.sensors.map((sensor) => (
                  <article
                    className="monitoring-sensor-card"
                    key={sensor.sensor_type}
                  >
                    <div className="monitoring-sensor-heading">
                      <h3>{sensorLabel(sensor.sensor_type)}</h3>

                      <span className={`monitoring-badge ${sensor.status}`}>
                        {sensor.status}
                      </span>
                    </div>

                    <div className="monitoring-sensor-value">
                      {sensor.value !== null
                        ? `${sensor.value} ${sensor.unit || ""}`
                        : "No data"}
                    </div>

                    {showTrends && <MonitoringTrend sensor={sensor} readings={monitoring.trendReadings} unavailable={monitoring.trendError} />}

                    <p>
                      Last valid reading:
                      <br />
                      {formatDate(sensor.timestamp)}
                    </p>

                    {!overview && <p>
                      Freshness threshold:
                      {" "}{sensor.freshness_threshold_seconds}s
                    </p>}
                  </article>
                ))}
              </div>

              {monitoring.sensors.length === 0 && (
                <p>No sensors are configured for this equipment.</p>
              )}
            </section>

            {!overview && <>
            <section className="monitoring-section">
              <h2>Recent anomalies ({monitoring.anomalies.length})</h2>

              {monitoring.anomalies.length > 0 ? (
                <ul className="monitoring-anomaly-list" role="list">
                  {monitoring.anomalies.map((anomaly) => (
                    <li className="monitoring-anomaly" key={anomaly.reading_id}>
                      <div className="monitoring-anomaly-heading">
                        <div>
                          <h3>{anomaly.sensor_type}</h3>
                          <strong>{anomaly.value} {anomaly.unit}</strong>
                        </div>
                        <time dateTime={anomaly.timestamp}>
                          {formatDate(anomaly.timestamp)}
                        </time>
                      </div>
                      <p>{anomaly.message || "Reading outside the configured operating range."}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  {monitoring.is_live
                    ? "No anomalies recorded for this inspection yet."
                    : "Start an inspection to see recent anomalies."}
                </p>
              )}
            </section>

            <FaultClassifications monitoring={monitoring} />

            <footer className="monitoring-footer">
              <p>
                Last valid sensor reading:
                {" "}{formatDate(monitoring.last_valid_reading_at)}
              </p>

            </footer>
            </>}
          </>
        )}
      </section>
  );
}

export default function EquipmentMonitoring() {
  const { equipmentId } = useParams();
  return <Navigate to={`/equipment/${equipmentId}`} replace />;
}
