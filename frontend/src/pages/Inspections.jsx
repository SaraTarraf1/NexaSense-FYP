import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import EquipmentLayout from "../components/EquipmentLayout.jsx";
import EquipmentPicker from "../components/EquipmentPicker.jsx";
import InspectionCalendar from "../components/InspectionCalendar.jsx";
import ActionDialog from "../components/ActionDialog.jsx";
import ScheduledInspectionAction from "../components/ScheduledInspectionAction.jsx";
import { getAllEquipment } from "../services/equipmentService.js";
import {
  cancelInspectionBooking,
  getAllInspections,
  scheduleInspection,
  startInspection,
} from "../services/inspectionService.js";

import "./Inspections.css";

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const inspectionFilters = [
  ["all", "All"], ["scheduled", "Scheduled"], ["active", "In progress"],
  ["completed", "Completed"], ["failed", "Failed"], ["cancelled", "Cancelled"],
];

function localDateTime(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function InspectionTime({ timestamp, compact = false }) {
  if (!timestamp) return "—";
  return <time dateTime={timestamp}>{new Date(timestamp).toLocaleString(undefined, compact
    ? { dateStyle: "medium", timeStyle: "short" }
    : undefined)}</time>;
}

export default function Inspections() {
  const navigate = useNavigate();
  const { search } = useLocation();
  const entry = new URLSearchParams(search);
  const preset = entry.get("equipment") ?? "";
  const [mode, setMode] = useState(entry.get("mode") === "schedule" ? "schedule" : "start");
  const [inspectionFilter, setInspectionFilter] = useState("all");
  const [equipment, setEquipment] = useState([]);
  const [equipmentLoading, setEquipmentLoading] = useState(true);
  const [equipmentError, setEquipmentError] = useState("");
  const startingManual = useRef(false);
  const [inspections, setInspections] = useState([]);
  const [immediateEquipment, setImmediateEquipment] = useState(entry.get("mode") === "start" ? preset : "");
  const [scheduledEquipment, setScheduledEquipment] = useState(entry.get("mode") === "schedule" ? preset : "");
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledClock, setScheduledClock] = useState("");
  const scheduledTime = scheduledDate && scheduledClock ? `${scheduledDate}T${scheduledClock}` : "";
  const [notes, setNotes] = useState("");
  const [now, setNow] = useState(Date.now);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [scheduleError, setScheduleError] = useState("");
  const [rowError, setRowError] = useState(null);
  const [bookingToCancel, setBookingToCancel] = useState(null);
  const scheduleDialog = useRef(null);

  useEffect(() => {
    const dialog = scheduleDialog.current;
    if (mode === "schedule" && !dialog.open) dialog.showModal();
    if (mode === "start" && dialog.open) dialog.close();
  }, [mode]);

  const hasScheduledInspections = inspections.some((inspection) => inspection.status === "scheduled");

  useEffect(() => {
    let active = true;
    getAllEquipment()
      .then(data => { if (active) setEquipment(data); })
      .catch(err => { if (active) setEquipmentError(err.message); })
      .finally(() => { if (active) setEquipmentLoading(false); });
    getAllInspections()
      .then(inspectionData => {
        if (!active) return;
        setInspections(inspectionData);
        setNow(Date.now());
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!hasScheduledInspections) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasScheduledInspections]);

  useEffect(() => {
    if (!hasScheduledInspections || pending !== null) return;

    let active = true;
    let refreshing = false;
    async function refreshInspections() {
      if (refreshing) return;
      refreshing = true;
      try {
        const data = await getAllInspections();
        if (active) setInspections(data);
      } catch {
        // Keep the last visible schedule while the connection recovers.
      } finally {
        refreshing = false;
      }
    }

    const timer = setInterval(refreshInspections, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [hasScheduledInspections, pending]);

  function beginAction(action) {
    setPending(action);
    setError("");
    setNotice("");
  }

  async function startManualInspection() {
    if (pending !== null || startingManual.current) return;
    startingManual.current = true;
    beginAction("immediate");
    setRowError(null);
    try {
      const inspection = await startInspection(Number(immediateEquipment));
      navigate(`/inspections/${inspection.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      startingManual.current = false;
      setPending(null);
    }
  }

  async function handleCancelBooking(inspectionId) {
    if (pending !== null) return;
    beginAction(`cancel-${inspectionId}`);
    setRowError(null);

    try {
      const updated = await cancelInspectionBooking(inspectionId);
      setInspections((previous) => previous.map((item) => item.id === updated.id ? updated : item));
      setNotice("Booking cancelled.");
    } catch (err) {
      setRowError({ id: inspectionId, message: err.message });
    } finally {
      setPending(null);
    }
  }

  async function handleSchedule(event) {
    event.preventDefault();
    if (pending !== null) return;
    setScheduleError("");
    setNotice("");
    const date = new Date(scheduledTime);
    if (!Number.isFinite(date.getTime()) || localDateTime(date) !== scheduledTime) {
      setScheduleError("Choose a valid date and time in your local time zone.");
      return;
    }
    if (date.getTime() <= Date.now()) {
      setScheduleError("Choose a date and time in the future.");
      return;
    }

    beginAction("schedule");
    try {
      const inspection = await scheduleInspection(Number(scheduledEquipment), date.toISOString(), notes.trim());
      setInspections((previous) => [inspection, ...previous]);
      setNow(Date.now());
      setScheduledDate("");
      setScheduledClock("");
      setNotes("");
      setMode("start");
      setNotice("Inspection scheduled. It will start automatically at the planned time.");
    } catch (err) {
      setScheduleError(err.message);
    } finally {
      setPending(null);
    }
  }

  const activeEquipment = equipment.filter((item) => item.status === "active");
  const canSubmit = (id) => !loading && pending === null &&
    activeEquipment.some((item) => String(item.id) === id);
  const equipmentById = new Map(equipment.map(item => [item.id, item]));
  const equipmentName = id => equipmentById.get(id)?.name ?? `Equipment #${id}`;
  const scheduled = inspections
    .filter((inspection) => inspection.status === "scheduled")
    .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at) || a.id - b.id);
  const displayedInspections = inspectionFilter === "scheduled" ? scheduled
    : inspectionFilter === "all" ? inspections : inspections.filter(item => item.status === inspectionFilter);

  return (
    <EquipmentLayout breadcrumb="Inspections">
      <div className="inspections-page">
        <header className="inspections-header">
          <div><h1>Inspections</h1><p>Start an inspection, schedule a run, or review past results.</p></div>
          <div className="workspace-header-actions">
            <a href="#inspection-compose-title">Start manual inspection</a>
            <button type="button" className="workspace-primary" onClick={() => setMode("schedule")}>Schedule inspection</button>
          </div>
        </header>

        {error && <p className="inspections-error" role="alert">{error}</p>}
        {notice && <p className="inspections-success" role="status">{notice}</p>}
        {loading && <p role="status">Loading equipment and inspections…</p>}
        {!equipmentLoading && !equipmentError && activeEquipment.length === 0 && (
          <p>No active equipment available. <Link to="/equipment">View equipment</Link></p>
        )}

        <section className="inspections-card inspection-compose" aria-labelledby="inspection-compose-title">
          <header className="inspection-compose-header">
            <h2 id="inspection-compose-title">New inspection</h2>
          </header>
            <form className="inspection-compose-form inspection-start-form" onSubmit={(event) => {
              event.preventDefault();
              if (!canSubmit(immediateEquipment)) return;
              void startManualInspection();
            }}>
              <EquipmentPicker
                key="start"
                inspection
                items={equipment}
                loading={equipmentLoading}
                error={equipmentError}
                value={immediateEquipment}
                onChange={setImmediateEquipment}
              />
              <button className="inspection-start-button" type="submit" disabled={!canSubmit(immediateEquipment)} aria-busy={pending === "immediate"}>
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4v12l9-6z" /></svg>
                {pending === "immediate" ? "Starting…" : "Start Inspection"}
              </button>
            </form>
        </section>
        <dialog ref={scheduleDialog} className="inspections-card inspection-compose inspection-schedule-dialog" aria-labelledby="schedule-title"
          onCancel={event => { event.preventDefault(); if (pending !== "schedule") setMode("start"); }}>
            <header className="inspection-compose-header">
              <h2 id="schedule-title">Schedule inspection</h2>
              <button type="button" className="inspection-dialog-close" aria-label="Close schedule" disabled={pending === "schedule"} onClick={() => setMode("start")}>×</button>
            </header>
            {mode === "schedule" && (
            <form className="inspection-compose-form inspection-schedule-form" onSubmit={handleSchedule}>
              <EquipmentPicker
                key="schedule"
                activeOnly
                items={equipment}
                value={scheduledEquipment}
                onChange={setScheduledEquipment}
              />
              <div className="inspection-schedule-when">
                <div className="inspection-field">
                  <label htmlFor="schedule-date">Date</label>
                  <input id="schedule-date" type="date" value={scheduledDate} min={localDateTime(new Date(now)).slice(0, 10)}
                    onChange={event => setScheduledDate(event.target.value)} required />
                </div>
                <div className="inspection-field">
                  <label htmlFor="schedule-time">Time</label>
                  <input id="schedule-time" type="time" value={scheduledClock} onChange={event => setScheduledClock(event.target.value)}
                    aria-describedby="schedule-time-zone" required />
                  <small id="schedule-time-zone">Time zone · {timeZone}</small>
                </div>
              </div>
              <div className="inspection-field inspection-schedule-notes">
                <label htmlFor="schedule-notes">Notes <span>(optional)</span></label>
                <textarea
                  id="schedule-notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  maxLength={1000}
                  rows={2}
                />
              </div>
              {scheduleError && <p className="inspections-error" role="alert">{scheduleError}</p>}
              <button type="submit" disabled={!canSubmit(scheduledEquipment) || !scheduledTime}>
                {pending === "schedule" ? "Saving…" : "Save scheduled inspection"}
              </button>
            </form>
            )}
        </dialog>

        {!loading && (
          <>
          <div className="inspection-filter-tabs" role="group" aria-label="Inspection status">
            {inspectionFilters.map(([status, label]) => {
              const count = status === "all" ? inspections.length : inspections.filter(item => item.status === status).length;
              return <button type="button" key={status} aria-pressed={inspectionFilter === status}
                onClick={() => setInspectionFilter(status)}>{label}<span>{count}</span></button>;
            })}
          </div>
          <div className="inspection-list-layout">
            <section className="inspections-card inspection-records">
              <h2>Inspection records</h2>
              {displayedInspections.length === 0 ? <p>No inspections match this view.</p> : (
                <div className="inspections-table-wrapper">
                  <table className="inspections-table inspection-register" aria-label="Inspection records">
                    <thead>
                      <tr><th scope="col">Inspection</th><th scope="col">Equipment</th><th scope="col">Timing</th><th scope="col">Status</th><th scope="col">Action</th></tr>
                    </thead>
                    <tbody>
                      {displayedInspections.map(inspection => {
                        const machine = equipmentById.get(inspection.equipment_id);
                        const isBooking = inspection.status === "scheduled";
                        return <tr key={inspection.id}>
                          <th className="inspection-register-id" scope="row"><Link to={`/inspections/${inspection.id}`}>#{inspection.id}</Link></th>
                          <td className="inspection-register-equipment">
                            <span>{equipmentName(inspection.equipment_id)}</span>
                            {machine?.identifier && <small>{machine.identifier}</small>}
                          </td>
                          <td className="inspection-register-timing">
                            {inspection.started_at && <div><small>Started</small><InspectionTime timestamp={inspection.started_at} compact /></div>}
                            {inspection.scheduled_at && <div><small>Scheduled</small><InspectionTime timestamp={inspection.scheduled_at} compact /></div>}
                            {inspection.ended_at && <div><small>Ended</small><InspectionTime timestamp={inspection.ended_at} compact /></div>}
                            {isBooking && inspection.notes && <small className="inspection-notes">{inspection.notes}</small>}
                          </td>
                          <td className="inspection-register-status">
                            <span className={`inspection-status ${inspection.status}`}>
                              {inspectionFilters.find(([status]) => status === inspection.status)?.[1] ?? inspection.status}
                            </span>
                          </td>
                          <td className="inspection-register-action">
                            {isBooking ? <>
                              <ScheduledInspectionAction
                                inspection={inspection}
                                now={now}
                                busy={pending !== null}
                                cancelling={pending === `cancel-${inspection.id}`}
                                onCancel={() => setBookingToCancel(inspection.id)}
                              />
                              {rowError?.id === inspection.id && <p className="inspections-error" role="alert">{rowError.message}</p>}
                            </> : <Link to={`/inspections/${inspection.id}`}>
                              {inspection.status === "completed" ? "View results" : "View inspection"}
                            </Link>}
                          </td>
                        </tr>;
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <InspectionCalendar scheduled={scheduled} equipmentName={equipmentName} />
          </div>
          </>
        )}
      </div>
      {bookingToCancel !== null && (
        <ActionDialog
          title="Cancel inspection booking?"
          description={`Inspection #${bookingToCancel} will be removed from the schedule.`}
          dismissLabel="Keep booking"
          confirmLabel="Cancel booking"
          tone="danger"
          onDismiss={() => setBookingToCancel(null)}
          onConfirm={() => {
            void handleCancelBooking(bookingToCancel);
            setBookingToCancel(null);
          }}
        />
      )}
    </EquipmentLayout>
  );
}
