import { Link, useOutletContext } from "react-router-dom";
import EquipmentLayout from "../components/EquipmentLayout";
import { HealthStatusBadge } from "../components/EquipmentHealthAssessment";
import MonitoringConnection from "../components/MonitoringConnection";
import { ageMonitoringSnapshot } from "../hooks/useEquipmentMonitoring";
import { useMonitoringClock, useMonitoringPoll } from "../hooks/useMonitoringPoll";
import { getDashboard } from "../services/workspaceService";
import { HEALTH_LABELS } from "../utils/healthStatus";
import { sensorLabel } from "../utils/sensorLabels";
import "./Dashboard.css";

const healthOrder = ["critical", "warning", "insufficient_data", "not_evaluated", "normal"];
const inspectionLabels = {
  completed: "Completed", active: "In progress", failed: "Failed", cancelled: "Cancelled", scheduled: "Scheduled",
};
const severityOrder = status => healthOrder.indexOf(status);
const monotonicNow = () => performance.now();
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const shortDate = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric" });
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

function Time({ value }) {
  return value ? <time dateTime={value}>{dateTime.format(new Date(value))}</time> : "—";
}

function InspectionStatus({ status }) {
  return <span className={`ops-status ${status}`}>{inspectionLabels[status] ?? status}</span>;
}

function sensorPreview(item) {
  const sensor = item.sensors.find(sensor => sensor.value != null && sensor.status === "current")
    ?? item.sensors.find(sensor => sensor.value != null);
  const samples = sensor ? (item.chart_readings ?? []).filter(point =>
    point.sensor_type === sensor.sensor_type && point.unit === sensor.unit &&
    Number.isFinite(point.value) && Number.isFinite(Date.parse(point.timestamp))) : [];
  return { sensor, samples };
}

function Sparkline({ samples, label, className = "" }) {
  if (!samples.length) return null;
  const values = samples.map(sample => sample.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const first = Date.parse(samples[0].timestamp);
  const duration = Date.parse(samples.at(-1).timestamp) - first;
  const points = samples.map((sample, index) => {
    const fraction = duration ? (Date.parse(sample.timestamp) - first) / duration : index / Math.max(1, samples.length - 1);
    return [samples.length === 1 ? 120 : 3 + fraction * 234, low === high ? 39 : 69 - 57 * (sample.value - low) / (high - low)];
  });
  const line = points.map(point => point.join(",")).join(" ");
  return <svg className={`ops-sparkline ${className}`} viewBox="0 0 240 78" preserveAspectRatio="none" role="img"
    aria-label={`${label}, ${samples.length} recorded ${samples.length === 1 ? "reading" : "readings"}`}>
    {points.length === 1 ? <circle cx={points[0][0]} cy={points[0][1]} r="3" /> : <>
      <polygon points={`${points[0][0]},78 ${line} ${points.at(-1)[0]},78`} />
      <polyline points={line} />
    </>}
  </svg>;
}

function SectionHeading({ title, to, action }) {
  return <div className="ops-section-header"><h2>{title}</h2><Link to={to}>{action} →</Link></div>;
}

function HealthOverview({ counts, total, tiles }) {
  const statuses = healthOrder.filter(status => counts[status] > 0);
  return <section className="ops-card ops-health-overview">
    <div className="ops-metric-header"><h2>Health overview</h2><span>{total} registered</span></div>
    {total ? <>
      <p className="ops-normal-count"><strong>{counts.normal}<small>/{total}</small></strong><span>running in<br />normal range</span></p>
      {tiles.length ? <div className="ops-health-mosaic" aria-label="Equipment health by asset">
        {[...tiles].sort((a, b) => severityOrder(a.status) - severityOrder(b.status)).map(tile =>
          <Link key={tile.equipment_id} className={tile.status} to={`/equipment/${tile.equipment_id}`}
            aria-label={`${tile.name}, ${tile.identifier}, ${HEALTH_LABELS[tile.status]}`}>
            {tile.identifier}
          </Link>)}
      </div> : <div className="ops-health-bar" aria-hidden="true">{statuses.map(status =>
        <span key={status} className={status} style={{ flexGrow: counts[status] }} />)}
      </div>}
      <ul className="ops-health-legend">{statuses.map(status =>
        <li key={status}><HealthStatusBadge status={status} /><strong>{counts[status]}</strong></li>
      )}</ul>
    </> : <p>No equipment registered.</p>}
    {total === 0 && <Link to="/equipment/new">Register equipment →</Link>}
  </section>;
}

function Metrics({ equipment, alerts, week }) {
  const total = Object.keys(inspectionLabels).reduce((sum, status) => sum + (week[status] ?? 0), 0);
  const statuses = Object.keys(inspectionLabels).filter(status => week[status] > 0);
  return <div className="ops-metrics">
    <article className="ops-card ops-metric ops-alert-metric">
      <h2>Active alerts</h2><strong>{alerts.total}</strong>
      <div className="ops-metric-header">
        <span>{alerts.critical} critical · {alerts.warning} warning</span>
        <Link to="/alerts?status=open">Review →</Link>
      </div>
    </article>
    <article className="ops-card ops-metric">
      <div className="ops-metric-header"><h2>Registered</h2><Link to="/equipment">Equipment →</Link></div>
      <strong>{equipment.total}</strong><p>{equipment.active} active · {equipment.inactive} inactive</p>
    </article>
    <article className="ops-card ops-metric ops-week-metric">
      <div className="ops-metric-header"><h2>Inspections this week</h2><Link to="/inspections">All inspections →</Link></div>
      <div className="ops-week-chart">
        <strong>{total}</strong>
        <div>
          <div className="ops-week-bar" aria-hidden="true">{statuses.map(status =>
            <span key={status} className={status} style={{ flexGrow: week[status] }} />)}</div>
          <ul>{statuses.map(status => <li key={status}><strong>{week[status]}</strong> {inspectionLabels[status].toLowerCase()}</li>)}</ul>
          {!total && <p>No inspections started this week.</p>}
        </div>
      </div>
    </article>
  </div>;
}

function EquipmentCard({ item }) {
  const { sensor, samples } = sensorPreview(item);
  const status = item.equipment_status === "inactive" ? "Inactive"
    : item.is_live ? "Inspecting now" : "Historical";
  return <article className={`ops-equipment-card ${sensor?.sensor_type ?? ""}`} data-health={item.health_status}>
    <header>
      <div><Link to={`/equipment/${item.equipment_id}`}>{item.equipment_name}</Link>
        <p>{[item.identifier, item.location].filter(Boolean).join(" · ")}</p></div>
      <HealthStatusBadge status={item.health_status} />
    </header>
    {sensor ? <>
      <div className="ops-equipment-reading">
        <div>
          <span>{sensorLabel(sensor.sensor_type)}</span>
          <strong>{number.format(sensor.value)} <small>{sensor.unit}</small></strong>
        </div>
        <span>{status}{item.is_live && sensor.status === "stale" ? " · stale" : ""}</span>
      </div>
      {samples.length > 0 && <Sparkline samples={samples} label={sensorLabel(sensor.sensor_type)} />}
    </> : <div className="ops-no-signal">No valid readings</div>}
    <footer>
      {item.inspection_id && <Link to={`/inspections/${item.inspection_id}`}>#{item.inspection_id}</Link>}
      {sensor?.timestamp && <Time value={sensor.timestamp} />}
    </footer>
  </article>;
}

function EquipmentHealth({ items, connection, total }) {
  const elapsedClock = useMonitoringClock(items.some(item => item.is_live), connection.receivedMonotonicAt, monotonicNow);
  const elapsed = elapsedClock - (connection.receivedMonotonicAt ?? elapsedClock);
  const cards = [...items].sort((a, b) => severityOrder(a.health_status) - severityOrder(b.health_status) ||
    Number(b.is_live) - Number(a.is_live)).slice(0, 4);
  return <section className="ops-equipment-health">
    <SectionHeading title="Equipment health" to={total ? "/equipment?status=all" : "/equipment/new"} action={total ? `View all ${total}` : "Register equipment"} />
    {cards.length ? <div className="ops-equipment-grid" data-count={cards.length}>{cards.map(item =>
      <EquipmentCard key={item.equipment_id} item={ageMonitoringSnapshot(item, elapsed)} />
    )}</div> : <div className="ops-card"><p>Equipment readings will appear after an inspection starts.</p></div>}
  </section>;
}

function ActiveAlerts({ items }) {
  return <section className="ops-active-alerts">
    <SectionHeading title="Active alerts" to="/alerts?status=open" action="View all" />
    <div className="ops-card">
      {items.length ? <ul>{items.map(alert => <li key={alert.id} data-severity={alert.severity}>
        <span className="ops-alert-symbol" aria-hidden="true">!</span>
        <div><div className="ops-alert-meta"><HealthStatusBadge status={alert.severity} /><Time value={alert.created_at} /></div>
          <Link to={`/alerts?equipment=${alert.equipment_id}&status=open`}>{alert.equipment_name} · {alert.equipment_identifier}</Link>
          <p>{alert.description}</p>
        </div>
      </li>)}</ul> : <p>No open alerts.</p>}
    </div>
  </section>;
}

function InspectionList({ items, upcoming = false }) {
  const title = upcoming ? "Upcoming" : "Recent inspections";
  return <section className="ops-card ops-inspection-list">
    {upcoming ? <div className="ops-section-header"><h2>{title}</h2><span>Next 7 days</span></div>
      : <SectionHeading title={title} to="/inspections" action="View all" />}
    {items.length ? <ul>{items.slice(0, 5).map(item => <li key={item.id}>
      <div><Link to={`/inspections/${item.id}`}>{item.equipment_name}</Link>
        <Time value={upcoming ? item.scheduled_at : item.activity_at} /></div>
      <InspectionStatus status={item.status} />
    </li>)}</ul> : <p>{upcoming ? "No upcoming inspections." : "No inspection activity recorded."}</p>}
  </section>;
}

export default function Dashboard() {
  const { user } = useOutletContext() ?? {};
  const name = user?.full_name?.trim().split(/\s+/)[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const { data, ...connection } = useMonitoringPoll("overview", getDashboard, { interval: 10000 });
  const live = data?.monitoring.find(item => item.is_live);
  const preview = live ? sensorPreview(live) : null;
  return <EquipmentLayout breadcrumb="Dashboard">
    <div className="ops-dashboard">
      {live && <section className="workspace-live-banner ops-live-banner" aria-label="Running inspection">
        <span className="ops-mode live">Live</span>
        <div><strong>Inspection #{live.inspection_id} is running on {live.equipment_name}</strong>
          {live.last_valid_reading_at && <small>Latest reading <Time value={live.last_valid_reading_at} /></small>}</div>
        {preview.samples.length > 0 && <Sparkline samples={preview.samples} label={sensorLabel(preview.sensor.sensor_type)} className="ops-banner-trend" />}
        <Link className="workspace-primary" to={`/inspections/${live.inspection_id}`}>Monitor live →</Link>
      </section>}
      <header className="ops-header">
        <div className="ops-heading">
          <div className="ops-date">{shortDate.format(new Date())}</div>
          <h1>{name ? <>{greeting},<br /><span>{name}.</span></> : "Dashboard"}</h1>
          {data && !connection.error && <MonitoringConnection {...connection} />}
        </div>
        <div className="workspace-header-actions">
          <Link to="/inspections?mode=schedule">Schedule inspection</Link>
          <Link to="/inspections?mode=start" className="workspace-primary">Start inspection</Link>
        </div>
      </header>
      {(!data || connection.error) && <MonitoringConnection {...connection} />}
      {data && <>
        <div className="ops-overview-grid">
          <HealthOverview counts={data.health} total={data.equipment.total} tiles={data.health_tiles ?? []} />
          <Metrics equipment={data.equipment} alerts={data.alerts} week={data.weekly_inspections ?? {}} />
        </div>
        <div className="ops-detail-grid">
          <EquipmentHealth items={data.monitoring} connection={connection} total={data.equipment.total} />
          <ActiveAlerts items={data.active_alerts ?? []} />
        </div>
        <div className="ops-detail-grid">
          <InspectionList items={data.recent_inspections} />
          <InspectionList items={data.upcoming ?? []} upcoming />
        </div>
      </>}
    </div>
  </EquipmentLayout>;
}
