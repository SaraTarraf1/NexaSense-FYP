import { useId, useRef, useState } from "react";
import EquipmentIcon from "./EquipmentIcon";
import "./EquipmentPicker.css";

const filterFields = [
  ["equipment_type", "Type"],
  ["location", "Location"],
  ["status", "Status"],
];

function Highlight({ label, needle }) {
  const index = needle ? label.toLowerCase().indexOf(needle) : -1;
  if (index < 0) return label;
  const end = index + needle.length;
  return <>{label.slice(0, index)}<mark>{label.slice(index, end)}</mark>{label.slice(end)}</>;
}

function EquipmentIdentity({ item, needle = "" }) {
  return <>
    <EquipmentIcon type={item.equipment_type} />
    <span className="equipment-picker-identity">
      <strong><Highlight label={item.name} needle={needle} /></strong>
      <small><Highlight label={item.identifier} needle={needle} />{[item.equipment_type, item.location].filter(Boolean).map((label, index) => <span key={index}> · {label}</span>)}</small>
    </span>
    <span className={`equipment-picker-status ${item.status}`}>{item.status === "active" ? "Active" : "Inactive"}</span>
  </>;
}

export default function EquipmentPicker({ items = [], value, onChange, activeOnly = false, inspection = false, loading = false, error }) {
  const picker = useRef(null);
  const trigger = useRef(null);
  const search = useRef(null);
  const results = useRef(null);
  const filterId = useId();
  const titleId = useId();
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState({});
  const [showFilters, setShowFilters] = useState(false);
  const eligible = item => !(inspection || activeOnly) || item.status === "active";
  const available = activeOnly ? items.filter(eligible) : items;
  const fields = activeOnly ? filterFields.filter(([key]) => key !== "status") : filterFields;
  const selected = available.find(item => String(item.id) === value && eligible(item));
  const needle = query.trim().toLowerCase();
  const matches = available.filter(item =>
    [item.name, item.identifier].some(label => label?.toLowerCase().includes(needle)) &&
    fields.every(([key]) => !filters[key] || item[key] === filters[key])
  );
  const filterCount = Object.values(filters).filter(Boolean).length;

  function close() {
    picker.current.close();
  }

  function choose(id) {
    close();
    onChange(id == null ? "" : String(id));
  }

  function navigateResults(event) {
    if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
    const options = Array.from(results.current?.querySelectorAll("button:not(:disabled)") ?? []);
    if (!options.length) return;
    event.preventDefault();
    const index = options.indexOf(event.target);
    const next = event.key === "ArrowDown" ? options[index + 1] : options[index < 0 ? options.length - 1 : index - 1];
    (next ?? search.current).focus();
  }

  return <div className={`equipment-picker${inspection ? " equipment-picker-inspection" : ""}`}>
    <span className="equipment-picker-label">Equipment</span>
    <button type="button" className="equipment-picker-trigger" ref={trigger} aria-haspopup="dialog"
      onClick={() => {
        setQuery("");
        setFilters({});
        setShowFilters(false);
        picker.current.showModal();
        search.current.focus();
      }}>
        {inspection && !selected && <svg className="equipment-picker-trigger-icon" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="4.75" /><path d="m12 12 4 4" /></svg>}
        {inspection && selected ? <EquipmentIdentity item={selected} /> :
          <span>{selected ? `${selected.name} · ${selected.identifier}` : inspection ? "Search equipment by name or ID..." : "Select equipment"}</span>}
    </button>
    {inspection && selected && <button type="button" className="equipment-picker-reset" aria-label="Clear selected equipment" onClick={() => {
      onChange("");
      trigger.current.focus();
    }}>×</button>}
    <dialog ref={picker} className="equipment-picker-dialog" aria-labelledby={titleId}
      onClose={event => {
        event.stopPropagation();
        trigger.current?.focus();
      }}
      onCancel={event => event.stopPropagation()}
      onClick={event => { if (inspection && event.target === event.currentTarget) close(); }}>
      <div className="equipment-picker-panel">
        <header className="equipment-picker-heading">
          <h2 id={titleId}>Select equipment</h2>
          <button type="button" className="equipment-picker-dismiss" aria-label="Close equipment search" onClick={close}>×</button>
        </header>
        <div className="equipment-picker-search">
          <div className="equipment-picker-search-field">
            <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="4.75" /><path d="m12 12 4 4" /></svg>
            <input ref={search} type="search" aria-label="Search equipment by name or ID" placeholder={inspection ? "Search equipment by name or ID..." : "Search name or ID"}
              value={query} onChange={event => setQuery(event.target.value)}
              onKeyDown={event => {
                if (inspection) navigateResults(event);
                if (event.key !== "Enter") return;
                event.preventDefault();
                if (matches.length === 1 && eligible(matches[0])) choose(matches[0].id);
              }} />
            {inspection && query && <button type="button" className="equipment-picker-clear-query" aria-label="Clear search" onClick={() => {
              setQuery("");
              search.current.focus();
            }}>×</button>}
          </div>
          <button type="button" className="equipment-picker-filter-button" aria-expanded={showFilters} aria-controls={filterId}
            onClick={() => setShowFilters(open => !open)}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 6h14M3 10h14M3 14h14M7 4v4m6 0v4m-5 0v4" /></svg>
            Filters{filterCount > 0 && ` · ${filterCount}`}
          </button>
        </div>
        <div className="equipment-picker-filters" id={filterId} hidden={!showFilters}>
            {fields.map(([key, label]) => <label key={key}>{label}
              <select aria-label={label} value={filters[key] ?? ""}
                onChange={event => setFilters({ ...filters, [key]: event.target.value })}>
                <option value="">All</option>
                {[...new Set(available.map(item => item[key]).filter(Boolean))].sort().map(option =>
                  <option key={option} value={option}>{key === "status" ? option[0].toUpperCase() + option.slice(1) : option}</option>
                )}
              </select>
            </label>)}
        </div>
        {inspection && <div className="equipment-picker-result-meta">
          <span role="status">{loading ? "Loading equipment…" : error ? "Equipment unavailable" : `${matches.length} ${matches.length === 1 ? "result" : "results"}`}</span>
          {filterCount > 0 && <button type="button" className="equipment-picker-clear" onClick={() => setFilters({})}>Clear filters</button>}
        </div>}
        {inspection && !loading && !error && matches.some(item => !eligible(item)) && <p className="equipment-picker-hint">Only active equipment can start an inspection.</p>}
        {loading ? <p className="equipment-picker-empty">Getting your equipment list…</p> :
          error ? <p className="equipment-picker-empty" role="alert">{error}</p> :
          matches.length ? <ul ref={results} className="equipment-picker-results" aria-label="Matching equipment" onKeyDown={inspection ? navigateResults : undefined}>
          {matches.map(item => <li key={item.id}>
            <button type="button" disabled={!eligible(item)} aria-pressed={selected?.id === item.id} onClick={() => choose(item.id)}>
              {inspection ? <><EquipmentIdentity item={item} needle={needle} />{selected?.id === item.id && <span className="equipment-picker-selected" aria-hidden="true">✓</span>}</> : <>
              <span><strong>{item.name}</strong><small>{[item.identifier, item.equipment_type, item.location].filter(Boolean).join(" · ")}</small></span>
              {item.status === "inactive" ? <span className="equipment-picker-inactive">Inactive</span>
                : selected?.id === item.id && <span className="equipment-picker-selected" aria-hidden="true">✓</span>}
              </>}
            </button>
          </li>)}
        </ul> : <p className="equipment-picker-empty" role="status">
          {available.length ? "No equipment matches your search." : activeOnly ? "No active equipment available." : "No equipment available."}
        </p>}
        {selected && <button className="equipment-picker-clear" type="button" onClick={() => choose(null)}>Clear selection</button>}
      </div>
    </dialog>
  </div>;
}
