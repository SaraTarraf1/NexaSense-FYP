import { useMonitoringClock, useMonitoringPoll } from "./useMonitoringPoll";
import { getEquipmentMonitoring } from "../services/equipmentService";
import { getInspectionReadings } from "../services/inspectionService";

async function readEquipment(equipmentId, signal) {
  const data = await getEquipmentMonitoring(equipmentId, { signal });

  if (data.equipment_id !== equipmentId) {
    throw new Error(
      "The monitoring update did not match this equipment."
    );
  }

  if (!Number.isFinite(Date.parse(data.observed_at))) {
    throw new Error(
      "The monitoring update contains an invalid timestamp."
    );
  }

  return data;
}

async function readEquipmentWithTrends(equipmentId, signal) {
  const data = await readEquipment(equipmentId, signal);
  if (!data.inspection_id) return data;

  try {
    const readings = await getInspectionReadings(data.inspection_id, 60, { signal });
    return { ...data, trendReadings: readings.filter(reading =>
      reading.equipment_id === equipmentId && reading.inspection_id === data.inspection_id &&
      reading.validation_status === "valid" && Number.isFinite(reading.value) &&
      Number.isFinite(Date.parse(reading.timestamp))
    ) };
  } catch (error) {
    if (signal.aborted) throw error;
    return { ...data, trendError: true };
  }
}

export function ageMonitoringSnapshot(data, elapsed) {
  if (!data?.is_live) return data;
  const serverNow = Date.parse(data.observed_at) + Math.max(0, elapsed);
  const sensors = data.sensors.map((sensor) => {
    if (sensor.status !== "current") {
      return sensor;
    }

    const timestamp = Date.parse(sensor.timestamp);
    const age = serverNow - timestamp;

    const stale =
      !Number.isFinite(timestamp) ||
      age < 0 ||
      age > sensor.freshness_threshold_seconds * 1000;

    return {
      ...sensor,
      status: stale ? "stale" : "current",
    };
  });

  const statuses = new Set(
    sensors.map((sensor) => sensor.status)
  );

  const monitoringStatus =
    statuses.has("missing") || !statuses.size
      ? "missing"
      : statuses.has("stale")
        ? "stale"
        : "current";

  return { ...data, sensors, monitoring_status: monitoringStatus };
}

export function useEquipmentMonitoring(equipmentId, includeTrends = false) {
  const { data, receivedAt, ...status } = useMonitoringPoll(
    equipmentId,
    includeTrends ? readEquipmentWithTrends : readEquipment
  );

  const now = useMonitoringClock(data?.is_live, receivedAt);

  const monitoring = ageMonitoringSnapshot(data, now - receivedAt);

  return {
    ...status,
    receivedAt,
    monitoring,
  };
}
