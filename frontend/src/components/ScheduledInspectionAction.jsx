export default function ScheduledInspectionAction({ inspection, now, busy, cancelling, onCancel }) {
  const due = Date.parse(inspection.scheduled_at) <= now;
  const reason = due
    ? inspection.start_blocker
    : "Starts automatically";

  return (
    <div className="inspection-schedule-action">
      {due && !reason && <span className="inspection-status ready">Awaiting automatic start</span>}
      <button
        type="button"
        className="inspection-cancel-booking"
        disabled={busy}
        onClick={onCancel}
      >
        {cancelling ? "Cancelling…" : "Cancel booking"}
      </button>
      {reason && <small>{reason}</small>}
    </div>
  );
}
