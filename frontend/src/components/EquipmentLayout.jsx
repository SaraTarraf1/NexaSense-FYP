
import { useId, useState } from "react";
import { Link, NavLink, useNavigate, useOutletContext } from "react-router-dom";
import InspectionReminders from "./InspectionReminders.jsx";
import { logoutUser } from "../services/authService.js";
import "../pages/Equipment.css";

const links = [
  ["/dashboard", "Dashboard"], ["/equipment", "Equipment"], ["/inspections", "Inspections"],
  ["/monitoring", "Monitoring"], ["/alerts", "Alerts"], ["/history", "History"], ["/reports", "Reports"],
];

function AccountMenu() {
  const { user } = useOutletContext() ?? {};
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const panelId = useId();
  if (!user) return null;
  const name = user.full_name || user.email;
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  async function logout() {
    setBusy(true);
    try {
      await logoutUser();
    } finally {
      navigate("/login", { replace: true });
    }
  }

  return <div className="equipment-account">
    <button type="button" className="equipment-account-trigger" popoverTarget={panelId} aria-label={`Account for ${name}`}>
      <span className="equipment-account-initials" aria-hidden="true">{initials}</span>
      <span className="equipment-account-name">{name}</span>
    </button>
    <div className="equipment-account-panel" id={panelId} popover="auto">
      <strong>{name}</strong>
      <span>{user.email}</span>
      <span>{user.role}</span>
      <button type="button" onClick={logout} disabled={busy}>{busy ? "Logging out…" : "Log out"}</button>
    </div>
  </div>;
}

export default function EquipmentLayout({
  children,
  breadcrumb = "Equipment",
}) {
  return (
    <div className="equipment-workspace">
      {/* Sidebar */}
      <aside className="equipment-sidebar">
        <Link to="/dashboard" className="equipment-brand">
          <span className="equipment-logo">N</span>

          <span>
            <strong>NexaSense</strong>
            <small>Inspection & Monitoring</small>
          </span>
        </Link>

        <p className="equipment-eyebrow">Workspace</p>

        {/* Navigation */}
        <nav aria-label="Workspace">
          {links.map(([path, name]) => <NavLink to={path} key={path} className={({ isActive }) => isActive ? "selected" : ""}>
            {name}
          </NavLink>)}
        </nav>

        {/* Robot Connection */}
        <div className="equipment-robot">
          <strong>Robot connection</strong>

          <span className="equipment-muted">
            Status unavailable
          </span>

          <p>
            Sensor readiness will appear when a robot is
            connected.
          </p>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="equipment-workspace-body">
        {/* Top Navigation */}
        <div className="equipment-topbar">
          <nav className="equipment-breadcrumb" aria-label="Breadcrumb">
            {breadcrumb !== "Dashboard" && <><Link to="/dashboard">Home</Link><span aria-hidden="true">/</span></>}
            <span aria-current="page">{breadcrumb}</span>
          </nav>
          <div className="equipment-topbar-actions"><InspectionReminders /><AccountMenu /></div>
        </div>

        {/* Page Content */}
        <main className="equipment-page">
          <div className="equipment-container">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
