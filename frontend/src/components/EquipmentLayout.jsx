
import { useId, useState } from "react";
import { Link, NavLink, useNavigate, useOutletContext } from "react-router-dom";
import InspectionReminders from "./InspectionReminders.jsx";
import { logoutUser } from "../services/authService.js";
import "../pages/Equipment.css";
import "./Workspace.css";

const links = [
  ["/dashboard", "Dashboard"], ["/equipment", "Equipment"], ["/inspections", "Inspections"],
  ["/monitoring", "Monitoring"], ["/alerts", "Alerts"], ["/history", "History"], ["/reports", "Reports"],
];

const navigationIcons = {
  Dashboard: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  Equipment: "M4 7l8-4 8 4v10l-8 4-8-4z M4 7l8 4 8-4 M12 11v10",
  Inspections: "M4 6h16v15H4z M8 3v6 M16 3v6 M4 11h16",
  Monitoring: "M3 12h4l3-7 4 14 3-7h4",
  Alerts: "M5 17h14l-2-4V9a5 5 0 0 0-10 0v4z M10 21h4",
  History: "M3 12a9 9 0 1 1 2 6 M3 6v6h6 M12 7v5l3 2",
  Reports: "M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6",
};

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

function WorkspaceSearch() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  return <form className="workspace-search" role="search" onSubmit={event => {
    event.preventDefault();
    if (query.trim()) navigate(`/equipment?${new URLSearchParams({ q: query.trim() })}`);
  }}>
    <input type="search" aria-label="Search equipment" placeholder="Search equipment…" value={query}
      onChange={event => setQuery(event.target.value)} />
    <button type="submit" aria-label="Find equipment">
      <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="4.5" /><path d="m12 12 4 4" /></svg>
    </button>
  </form>;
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
          <span className="equipment-logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 12h4l2-6 4 12 2-6h4" />
            </svg>
          </span>

          <span>
            <strong>NexaSense</strong>
            <small>Inspection & Monitoring</small>
          </span>
        </Link>

        <p className="equipment-eyebrow">Workspace</p>

        {/* Navigation */}
        <nav aria-label="Workspace">
          {links.map(([path, name]) => <NavLink to={path} key={path} className={({ isActive }) => isActive ? "selected" : ""}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={navigationIcons[name]} /></svg>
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
        <footer className="workspace-sidebar-account"><AccountMenu /></footer>
      </aside>

      {/* Main Workspace */}
      <div className="equipment-workspace-body">
        {/* Top Navigation */}
        <div className="equipment-topbar">
          <nav className="equipment-breadcrumb" aria-label="Breadcrumb">
            {breadcrumb !== "Dashboard" && <><Link to="/dashboard">Home</Link><span aria-hidden="true">/</span></>}
            <span aria-current="page">{breadcrumb}</span>
          </nav>
          <div className="equipment-topbar-actions"><WorkspaceSearch /><InspectionReminders /><AccountMenu /></div>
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
