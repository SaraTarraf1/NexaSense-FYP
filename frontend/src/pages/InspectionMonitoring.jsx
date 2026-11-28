
import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import EquipmentLayout from "../components/EquipmentLayout.jsx";
import ActionDialog from "../components/ActionDialog.jsx";
import MonitoringConnection from "../components/MonitoringConnection.jsx";
import { useMonitoringClock, useMonitoringPoll } from "../hooks/useMonitoringPoll.js";
import ScheduledInspectionAction from "../components/ScheduledInspectionAction.jsx";

import {
  getInspectionById,
  getLatestSensorReadings,
  getInspectionReadings,
  completeInspection,
  cancelInspection,
  cancelInspectionBooking,
  failInspection,
} from "../services/inspectionService.js";

import "./Inspections.css";
import "./InspectionMonitoring.css";

const SENSOR_TYPES = [
  { type: "temperature", label: "Temperature" },
  { type: "vibration", label: "Vibration" },
  { type: "thermal", label: "Thermal" },
];

const monotonicNow = () => performance.now();

const inspectionActions = {
  cancelBooking: {
    request: cancelInspectionBooking,
    dialog: {
      title: "Cancel inspection booking?",
      description: "This inspection will be removed from the schedule.",
      dismissLabel: "Keep booking",
      confirmLabel: "Cancel booking",
      tone: "danger",
    },
  },
  complete: {
    request: completeInspection,
    dialog: {
      title: "Complete inspection?",
      description: "Sensor collection will stop and the saved results will be available for review.",
      dismissLabel: "Keep running",
      confirmLabel: "Complete inspection",
    },
  },
  cancel: {
    request: cancelInspection,
    dialog: {
      title: "Cancel running inspection?",
      description: "Sensor collection will stop and the inspection will be marked as cancelled.",
      dismissLabel: "Keep running",
      confirmLabel: "Cancel inspection",
      tone: "danger",
    },
  },
  fail: {
    request: failInspection,
    dialog: {
      title: "Mark inspection as failed?",
      description: "Sensor collection will stop. You can record what went wrong for later review.",
      dismissLabel: "Keep running",
      confirmLabel: "Mark as failed",
      fieldLabel: "Failure reason (optional)",
      tone: "danger",
    },
  },
};

function formatDate(value) {
  return value ? new Date(value).toLocaleString() : "—";
}

function InspectionTimestamp({ value }) {
  return <time dateTime={value}>{formatDate(value)}</time>;
}

function SensorTrend({ history, type }) {
  const readings = history.filter(item => item.sensor_type === type &&
    item.validation_status === "valid" && Number.isFinite(item.value) && Number.isFinite(Date.parse(item.timestamp)))
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  if (readings.length < 2) return null;
  const values = readings.map(item => item.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const start = Date.parse(readings[0].timestamp);
  const elapsed = Date.parse(readings.at(-1).timestamp) - start;
  const points = readings.map((item, index) => {
    const x = 4 + 232 * (elapsed ? (Date.parse(item.timestamp) - start) / elapsed : index / (readings.length - 1));
    const y = max === min ? 24 : 42 - 36 * (item.value - min) / (max - min);
    return `${x},${y}`;
  }).join(" ");
  return <svg className="inspection-sensor-trend" viewBox="0 0 240 48" preserveAspectRatio="none"
    role="img" aria-label="Trend of recent valid sensor readings"><polyline points={points} /></svg>;
}

async function readInspection(inspectionId, signal) {
  const inspection = await getInspectionById(inspectionId, { signal });
  if (inspection.id !== inspectionId) {
    throw new Error("The monitoring update did not match this inspection.");
  }
  if (!inspection.started_at) return { inspection, latest: [], history: [] };

  const [latest, history] = await Promise.all([
    getLatestSensorReadings(inspectionId, { signal, includeObservation: true }),
    getInspectionReadings(inspectionId, 30, { signal }),
  ]);
  if (!Number.isFinite(Date.parse(latest.observed_at))) {
    throw new Error("The monitoring update contains an invalid timestamp.");
  }

  function matchingReadings(readings) {
    const matching = readings.filter((item) =>
      item.equipment_id === inspection.equipment_id && item.inspection_id === inspection.id
    );
    return Array.from(new Map(matching.map((item) => [item.id, item])).values());
  }
  return {
    inspection,
    latest: matchingReadings(latest.readings),
    history: matchingReadings(history),
    observed_at: latest.observed_at,
  };
}

function hasInspectionUpdates({ inspection }) {
  return inspection.status === "active" || inspection.status === "scheduled";
}

export default function InspectionMonitoring() {
  const { inspectionId } = useParams();
  return <InspectionDetails key={inspectionId} inspectionId={Number(inspectionId)} />;
}

function InspectionDetails({ inspectionId }) {
  const [processing, setProcessing] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [actionError, setActionError] = useState("");
  const { data, updateData, receivedMonotonicAt, ...connection } = useMonitoringPoll(inspectionId, readInspection, {
    enabled: !processing,
    shouldContinue: hasInspectionUpdates,
  });
  const { inspection, latest = [], history = [] } = data ?? {};
  const isScheduled = inspection?.status === "scheduled";
  const isActive = inspection?.status === "active";
  const cancelledBooking = inspection?.status === "cancelled" && !inspection.started_at;
  const now = useMonitoringClock(isScheduled, connection.receivedAt);
  const elapsedClock = useMonitoringClock(isActive, receivedMonotonicAt, monotonicNow);
  const observedAt = Date.parse(data?.observed_at);
  const serverNow = receivedMonotonicAt != null
    ? observedAt + (elapsedClock - receivedMonotonicAt)
    : NaN;

  async function runInspectionAction(action, failureReason) {
    if (processing) return;
    setProcessing(action);
    setActionError("");
    const { request } = inspectionActions[action];
    try {
      const inspection = await request(inspectionId, failureReason);
      updateData((data) => ({ ...data, inspection }));
    } catch (err) {
      setActionError(err.message);
    } finally {
      setProcessing(false);
    }
  }

  return (
    <EquipmentLayout breadcrumb="Live Monitoring">
      <div className="inspection-live">
        <header className="inspection-live-header">
          <div>
            <Link to="/inspections">← All inspections</Link>
            <div className="inspection-live-title">
              <h1>Inspection #{inspectionId}</h1>
              {inspection && (
                <span className={`inspection-status ${inspection.status}`}>
                  {isActive ? "In progress" : inspection.status}
                </span>
              )}
            </div>
          </div>
          {inspection?.status === "completed" && (
            <Link className="inspection-report-link" to={`/reports?equipment=${inspection.equipment_id}&inspection=${inspection.id}`}>
              Generate or view report
            </Link>
          )}
        </header>
        {actionError && <p className="inspections-error" role="alert">{actionError}</p>}

        <section className="inspection-live-summary" aria-label="Inspection details">
          {(isActive || isScheduled || !data || connection.error) && <MonitoringConnection {...connection} />}
          {inspection && (
            <dl>
              <div>
                <dt>Equipment</dt>
                <dd><Link to={`/equipment/${inspection.equipment_id}`}>#{inspection.equipment_id} · View equipment</Link></dd>
              </div>
              {inspection.scheduled_at && (
                <div><dt>Scheduled for</dt><dd><InspectionTimestamp value={inspection.scheduled_at} /></dd></div>
              )}
              {inspection.started_at && (
                <div><dt>Started at</dt><dd><InspectionTimestamp value={inspection.started_at} /></dd></div>
              )}
              {inspection.ended_at && (
                <div>
                  <dt>{cancelledBooking ? "Cancelled at" : inspection.status === "completed" ? "Completed at" : "Ended at"}</dt>
                  <dd><InspectionTimestamp value={inspection.ended_at} /></dd>
                </div>
              )}
            </dl>
          )}
        </section>
        {inspection?.notes && (
          <section className="inspections-card">
            <h2>Inspection notes</h2>
            <p className="inspection-notes">{inspection.notes}</p>
          </section>
        )}
        {inspection?.failure_reason && (
          <section className="inspections-card">
            <h2>Failure reason</h2>
            <p className="inspection-notes">{inspection.failure_reason}</p>
          </section>
        )}

        {isScheduled && (
          <section className="inspections-card">
            <h2>Scheduled start</h2>
            <ScheduledInspectionAction
              inspection={inspection}
              now={now}
              busy={Boolean(processing)}
              cancelling={processing === "cancelBooking"}
              onCancel={() => setConfirmation("cancelBooking")}
            />
          </section>
        )}

        {inspection && !isScheduled && !cancelledBooking && (
          <>
            <div className="inspection-live-workbench">
            <div className="inspection-live-reading-panel">
            <div className="inspection-live-section-header">
              <h2>Sensor measurements</h2>
              <span>{isActive ? "Latest validated readings" : "Final validated readings"}</span>
            </div>

            <section className="inspection-live-sensors" aria-label="Sensor measurements">
              {SENSOR_TYPES.map((sensor) => {
                const reading = latest.find(
                  (item) => item.sensor_type === sensor.type
                );

                const age = serverNow - Date.parse(reading?.timestamp);
                const threshold = reading?.freshness_threshold_seconds * 1000;
                const stale = reading && (
                  !isActive || !Number.isFinite(age) || age < 0
                  || !Number.isFinite(threshold) || threshold <= 0 || age > threshold
                );

                return (
                  <article
                    className={`inspection-live-sensor ${sensor.type}`}
                    key={sensor.type}
                  >
                    <div className="inspection-live-sensor-header">
                      <h3>{sensor.label}</h3>
                      <span className={`inspection-reading-state ${stale ? "stale" : reading ? "valid" : "missing"}`}>
                        {stale ? "Stale" : reading ? "Current" : "Missing"}
                      </span>
                    </div>

                    <SensorTrend history={history} type={sensor.type} />
                    <div className="inspection-live-sensor-value">
                      {reading?.value ?? "—"}
                      {reading?.value != null && (
                        <small> {reading.unit}</small>
                      )}
                    </div>

                    <p className="inspection-live-sensor-time">
                      {reading?.timestamp ? <>Last valid reading <InspectionTimestamp value={reading.timestamp} /></> : "No valid reading yet"}
                    </p>
                  </article>
                );
              })}
            </section>
            </div>

            {inspection?.status === "active" && (
              <section className="inspection-live-actions" aria-label="Inspection actions">
                <button
                  type="button"
                  className="inspection-live-complete"
                  disabled={Boolean(processing)}
                  onClick={() => setConfirmation("complete")}
                >
                  {processing === "complete" ? "Completing…" : "Complete inspection"}
                </button>

                <button
                  type="button"
                  disabled={Boolean(processing)}
                  onClick={() => setConfirmation("cancel")}
                >
                  {processing === "cancel" ? "Cancelling…" : "Cancel inspection"}
                </button>
                <button
                  type="button"
                  className="inspection-live-fail"
                  disabled={Boolean(processing)}
                  onClick={() => setConfirmation("fail")}
                >
                  {processing === "fail" ? "Saving…" : "Mark failed"}
                </button>
              </section>
            )}

            <section className="inspections-card inspection-records inspection-live-history">
              <header className="inspection-live-section-header">
                <h2>Sensor feed</h2>
                <span>Last 30 measurements</span>
              </header>

              <div className="inspections-table-wrapper">
                <table className="inspections-table">
                  <thead>
                    <tr>
                      <th>Sensor</th>
                      <th>Value</th>
                      <th>Status</th>
                      <th>Timestamp</th>
                    </tr>
                  </thead>

                  <tbody>
                    {history.map((reading) => (
                      <tr key={reading.id}>
                        <td>{reading.sensor_type}</td>
                        <td>
                          {reading.value ?? "—"} {reading.unit}
                        </td>
                        <td>{reading.validation_status}</td>
                        <td>{formatDate(reading.timestamp)}</td>
                      </tr>
                    ))}

                    {history.length === 0 && (
                      <tr>
                        <td colSpan="4">
                          No readings available yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
            </div>
          </>
        )}
      </div>
      {confirmation && (
        <ActionDialog
          {...inspectionActions[confirmation].dialog}
          onDismiss={() => setConfirmation(null)}
          onConfirm={(failureReason) => {
            void runInspectionAction(confirmation, failureReason);
            setConfirmation(null);
          }}
        />
      )}
    </EquipmentLayout>
  );
}
