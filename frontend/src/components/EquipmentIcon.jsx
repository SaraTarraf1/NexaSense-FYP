export default function EquipmentIcon({ type }) {
  const name = (type || "").toLowerCase();

  const kind = /electrical|generator/.test(name)
    ? "power"
    : /pump|water/.test(name)
    ? "water"
    : /ventilation|fan/.test(name)
    ? "fan"
    : "cooling";

  return (
    <span
      className={`equipment-machine-icon ${kind}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {kind === "power" ? (
          <path d="m13 2-9 12h7l-1 8 10-13h-8z" />
        ) : kind === "water" ? (
          <path d="M12 3S6 10 6 14a6 6 0 0 0 12 0c0-4-6-11-6-11Z" />
        ) : kind === "fan" ? (
          <>
            <circle cx="12" cy="12" r="2" />
            <path d="M10 10C3 9 7 1 11 5l1 5m2 0c1-7 9-3 5 1l-5 1m0 2c7 1 3 9-1 5l-1-5m-2 0c-1 7-9 3-5-1l5-1" />
          </>
        ) : (
          <path d="M12 2v20M2 12h20M5 5l14 14M5 19 19 5" />
        )}
      </svg>
    </span>
  );
}
