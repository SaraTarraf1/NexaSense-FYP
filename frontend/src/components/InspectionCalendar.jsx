import { useState } from "react";
import { Link } from "react-router-dom";

const monthLabel = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });
const dayLabel = new Intl.DateTimeFormat(undefined, { dateStyle: "full" });
const timeLabel = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dateKey = date => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

export default function InspectionCalendar({ scheduled, equipmentName }) {
  const [today] = useState(() => new Date());
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [day, setDay] = useState(today);
  const bookings = new Map();
  for (const item of scheduled) {
    const key = dateKey(new Date(item.scheduled_at));
    bookings.set(key, [...(bookings.get(key) ?? []), item]);
  }
  const leading = month.getDay();
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const selected = bookings.get(dateKey(day)) ?? [];

  function shift(direction) {
    const next = new Date(month.getFullYear(), month.getMonth() + direction, 1);
    setMonth(next);
    setDay(next);
  }

  return <aside className="inspection-calendar" aria-label="Inspection calendar">
    <header>
      <h2>{monthLabel.format(month)}</h2>
      <div>
        <button type="button" aria-label="Previous month" onClick={() => shift(-1)}>‹</button>
        <button type="button" aria-label="Next month" onClick={() => shift(1)}>›</button>
      </div>
    </header>
    <div className="inspection-calendar-grid">
      {weekdays.map(name => <span key={name} aria-hidden="true">{name}</span>)}
      {Array.from({ length: leading }, (_, index) => <span key={`blank-${index}`} aria-hidden="true" />)}
      {Array.from({ length }, (_, index) => {
        const date = new Date(month.getFullYear(), month.getMonth(), index + 1);
        const key = dateKey(date);
        const count = bookings.get(key)?.length ?? 0;
        return <button type="button" key={key} aria-pressed={key === dateKey(day)}
          aria-current={key === dateKey(today) ? "date" : undefined} data-booked={count > 0}
          aria-label={`${dayLabel.format(date)}${count ? `, ${count} scheduled` : ""}`}
          onClick={() => setDay(date)}>{index + 1}</button>;
      })}
    </div>
    <div className="inspection-calendar-bookings" aria-live="polite">
      <h3>{dayLabel.format(day)}</h3>
      {selected.length ? <ul>{selected.map(item => <li key={item.id}>
        <Link to={`/inspections/${item.id}`}>{equipmentName(item.equipment_id)}</Link>
        <time dateTime={item.scheduled_at}>{timeLabel.format(new Date(item.scheduled_at))}</time>
      </li>)}</ul> : <p>No inspections scheduled.</p>}
    </div>
  </aside>;
}
