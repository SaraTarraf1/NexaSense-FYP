from collections import defaultdict
from datetime import datetime, timedelta, timezone

from sqlalchemy import case, func, or_, select

from app.models.alert import Alert
from app.models.equipment import Equipment
from app.models.equipment_health_assessment import EquipmentHealthAssessment as Health
from app.models.fault_classification import FaultClassification as Fault
from app.models.inspection import Inspection
from app.models.sensor import Sensor
from app.models.sensor_reading import SensorReading as Reading
from app.services.equipment_monitoring_service import get_equipment_monitoring


def dashboard_overview(db, user_id):
    now = datetime.now(timezone.utc)
    equipment_ids = select(Equipment.id).where(Equipment.user_id == user_id)
    owned_inspections = select(Inspection.id).where(
        Inspection.user_id == user_id, Inspection.equipment_id.in_(equipment_ids)
    )
    equipment_counts = dict(db.execute(
        select(Equipment.status, func.count()).where(Equipment.user_id == user_id).group_by(Equipment.status)
    ).all())
    inspection_counts = dict(db.execute(
        owned_inspections.with_only_columns(Inspection.status, func.count()).group_by(Inspection.status)
    ).all())
    week_start = now.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=now.weekday())
    weekly_counts = dict(db.execute(
        owned_inspections.with_only_columns(Inspection.status, func.count())
        .where(Inspection.started_at >= week_start, Inspection.started_at <= now)
        .group_by(Inspection.status)
    ).all())
    open_alerts = select(Alert).join(
        Inspection, (Inspection.id == Alert.inspection_id) & (Inspection.equipment_id == Alert.equipment_id)
    ).where(Inspection.user_id == user_id, Alert.equipment_id.in_(equipment_ids), Alert.status == "open")
    alert_counts = dict(db.execute(
        open_alerts.with_only_columns(Alert.severity, func.count()).group_by(Alert.severity)
    ).all())
    active_alerts = db.execute(
        open_alerts.join_from(Alert, Equipment, Equipment.id == Alert.equipment_id)
        .with_only_columns(
            Alert.id, Alert.equipment_id, Equipment.name.label("equipment_name"),
            Equipment.identifier.label("equipment_identifier"), Alert.severity, Alert.description, Alert.created_at,
        ).order_by(case((Alert.severity == "critical", 0), else_=1), Alert.created_at.desc(), Alert.id.desc())
        .limit(3)
    ).mappings().all()
    by_equipment = open_alerts.with_only_columns(
        Alert.equipment_id, func.count().label("open_count"),
    ).group_by(Alert.equipment_id).subquery()

    latest_execution = (
        select(Inspection.id).where(
            Inspection.equipment_id == Equipment.id, Inspection.user_id == user_id,
            Inspection.started_at.is_not(None),
        ).order_by(Inspection.started_at.desc(), Inspection.id.desc()).limit(1).correlate(Equipment).scalar_subquery()
    )
    assessment_inspection = Inspection.__table__.alias("assessment_inspection")
    latest_health = (
        select(Health.id).join(assessment_inspection, assessment_inspection.c.id == Health.inspection_id).where(
            Health.equipment_id == Equipment.id, assessment_inspection.c.equipment_id == Equipment.id,
            assessment_inspection.c.user_id == user_id, assessment_inspection.c.started_at.is_not(None),
            Health.assessed_at <= now,
        ).order_by(Health.assessed_at.desc(), Health.id.desc()).limit(1).correlate(Equipment).scalar_subquery()
    )
    health_status = func.coalesce(Health.status, "not_evaluated")
    equipment_health = (
        select(health_status.label("status"))
        .select_from(Equipment).outerjoin_from(Equipment, Health, Health.id == latest_health)
        .where(Equipment.user_id == user_id)
    )
    health_counts = dict(db.execute(equipment_health.add_columns(func.count()).group_by(Health.status)).all())
    total_equipment = sum(equipment_counts.values())
    health_tiles = db.execute(
        equipment_health.add_columns(Equipment.id.label("equipment_id"), Equipment.name, Equipment.identifier)
        .order_by(Equipment.identifier, Equipment.id).limit(24)
    ).mappings().all() if 0 < total_equipment <= 24 else []

    live_reading = select(Reading.id).where(
        Reading.equipment_id == Equipment.id, Reading.inspection_id == Inspection.id,
        Inspection.status == "active", Reading.timestamp >= now - timedelta(seconds=60), Reading.timestamp <= now,
        Reading.validation_status == "valid", Reading.value > float("-inf"), Reading.value < float("inf"),
    ).correlate(Equipment, Inspection)
    live_anomaly = live_reading.where(Reading.detection_status == "anomaly").exists()
    live_fault = live_reading.join(Fault, Fault.source_reading_id == Reading.id).where(Fault.status == "identified").exists()
    current_health_issue = (Health.inspection_id == Inspection.id) & Health.status.in_(["warning", "critical"])
    latest_equipment = (
        select(Equipment, Inspection)
        .select_from(Equipment)
        .outerjoin(Inspection, Inspection.id == latest_execution)
        .where(Equipment.user_id == user_id)
    )
    attention_rows = db.execute(
        latest_equipment.add_columns(
            Health.status, by_equipment.c.open_count, current_health_issue, live_anomaly, live_fault,
        ).outerjoin_from(Equipment, Health, Health.id == latest_health)
        .outerjoin_from(Equipment, by_equipment, by_equipment.c.equipment_id == Equipment.id)
        .where(or_(by_equipment.c.open_count.is_not(None), current_health_issue, live_anomaly, live_fault))
        .order_by(
            case((Health.status == "critical", 0), (Health.status == "warning", 1), else_=2),
            func.coalesce(by_equipment.c.open_count, 0).desc(), Equipment.id,
        ).limit(12)
    )
    attention = [
        {
            "equipment_id": equipment.id, "equipment_name": equipment.name,
            "inspection_id": inspection.id if inspection else None,
            "health_status": health or "not_evaluated", "open_alerts": open_count or 0,
            "reasons": [reason for present, reason in [
                (open_count, "Open alerts"), (health_issue, "Latest inspection health"),
                (anomaly, "Recent live anomaly"), (fault, "Recent live fault"),
            ] if present],
        }
        for equipment, inspection, health, open_count, health_issue, anomaly, fault in attention_rows
    ]

    activity_time = func.coalesce(Inspection.ended_at, Inspection.started_at, Inspection.created_at)
    inspection_activity = (
        select(
            Inspection.id, Inspection.equipment_id, Equipment.name.label("equipment_name"), Inspection.status,
            Inspection.scheduled_at, Inspection.started_at, Inspection.ended_at, activity_time.label("activity_at"),
        ).join(Equipment, Equipment.id == Inspection.equipment_id)
        .where(Equipment.user_id == user_id, Inspection.user_id == user_id)
    )
    recent = db.execute(
        inspection_activity.order_by(case((Inspection.status == "active", 0), else_=1), activity_time.desc(), Inspection.id.desc()).limit(10)
    ).mappings().all()
    upcoming = db.execute(
        inspection_activity.where(Inspection.status == "scheduled", Inspection.scheduled_at >= now,
                                  Inspection.scheduled_at < now + timedelta(days=7))
        .order_by(Inspection.scheduled_at, Inspection.id).limit(5)
    ).mappings().all()
    monitored = db.execute(
        latest_equipment.where(Inspection.id.is_not(None))
        .order_by(case((Inspection.status == "active", 0), else_=1), Inspection.started_at.desc(), Inspection.id.desc())
        .limit(6)
    ).all()
    snapshots = [get_equipment_monitoring(db, equipment) for equipment, _ in monitored]
    inspection_ids = [snapshot["inspection_id"] for snapshot in snapshots if snapshot["inspection_id"] is not None]
    series = defaultdict(list)
    if inspection_ids:
        ranked_readings = select(
            Reading.id, Reading.inspection_id, Reading.equipment_id, Reading.timestamp,
            Reading.unit, Reading.value, Sensor.sensor_type,
            func.row_number().over(
                partition_by=(Reading.inspection_id, Reading.sensor_id, Reading.unit),
                order_by=(Reading.timestamp.desc(), Reading.id.desc()),
            ).label("position"),
        ).join(Sensor, Sensor.id == Reading.sensor_id).join(
            Inspection, (Inspection.id == Reading.inspection_id) & (Inspection.equipment_id == Reading.equipment_id)
        ).where(
            Reading.inspection_id.in_(inspection_ids), Inspection.user_id == user_id,
            Reading.timestamp <= now, Reading.validation_status == "valid",
            Reading.value > float("-inf"), Reading.value < float("inf"),
        ).subquery()
        for point in db.execute(
            select(ranked_readings).where(ranked_readings.c.position <= 12)
            .order_by(ranked_readings.c.timestamp, ranked_readings.c.id)
        ).mappings():
            series[(point["equipment_id"], point["inspection_id"])].append(point)

    return {
        "observed_at": now,
        "equipment": {"total": total_equipment, "active": equipment_counts.get("active", 0),
                      "inactive": equipment_counts.get("inactive", 0)},
        "health": health_counts,
        "health_tiles": health_tiles,
        "alerts": {"total": sum(alert_counts.values()), "warning": alert_counts.get("warning", 0),
                   "critical": alert_counts.get("critical", 0)},
        "inspections": inspection_counts,
        "weekly_inspections": weekly_counts,
        "attention": attention,
        "active_alerts": active_alerts,
        "recent_inspections": recent,
        "upcoming": upcoming,
        "monitoring": [
            {**snapshot, "identifier": equipment.identifier, "location": equipment.location,
             "chart_readings": series[(equipment.id, snapshot["inspection_id"])]}
            for (equipment, _), snapshot in zip(monitored, snapshots)
        ],
    }
