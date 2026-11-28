import { sensorLabel } from "../utils/sensorLabels";

const formatDate = (value) => value ? new Date(value).toLocaleString() : "—";
const formatValue = (value) => Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: 4 }) : "—";

export default function SensorTrendChart({ group }) {
  const { points, minimum, maximum, unit } = group;
  const start = Date.parse(points[0].timestamp);
  const end = Date.parse(points.at(-1).timestamp);
  const positions = points.map(({ timestamp, value }) => [
    start === end ? 230 : 12 + 436 * (Date.parse(timestamp) - start) / (end - start),
    minimum === maximum ? 73 : 132 - 118 * (value - minimum) / (maximum - minimum),
  ]);
  return <figure className="history-trend">
    <figcaption>{sensorLabel(group.sensor_type)} <span>({unit})</span></figcaption>
    <div className="history-trend-area">
      <div className="history-scale"><span>{formatValue(maximum)}</span><span>{formatValue(minimum)}</span></div>
      <svg viewBox="0 0 460 146" role="img" aria-label={`${sensorLabel(group.sensor_type)} over time in ${unit}`}>
        <path d="M12 14V132H448 M12 14H448 M12 73H448" className="history-gridlines" />
        <polyline points={positions.map(position => position.join(",")).join(" ")} />
        {positions.map(([x, y], index) => <circle key={index} cx={x} cy={y} r="3">
          <title>{formatDate(points[index].timestamp)} · {formatValue(points[index].value)} {unit}</title>
        </circle>)}
      </svg>
    </div>
    <div className="history-chart-times"><time>{formatDate(start)}</time><time>{formatDate(end)}</time></div>
  </figure>;
}
