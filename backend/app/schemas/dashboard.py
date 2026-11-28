from datetime import datetime

from pydantic import BaseModel

from app.schemas.equipment_monitoring import EquipmentMonitoringResponse


class EquipmentCounts(BaseModel):
    total: int
    active: int
    inactive: int


class HealthCounts(BaseModel):
    normal: int = 0
    warning: int = 0
    critical: int = 0
    insufficient_data: int = 0
    not_evaluated: int = 0


class AlertCounts(BaseModel):
    total: int
    warning: int
    critical: int


class InspectionCounts(BaseModel):
    scheduled: int = 0
    active: int = 0
    completed: int = 0
    failed: int = 0
    cancelled: int = 0


class AttentionItem(BaseModel):
    equipment_id: int
    equipment_name: str
    inspection_id: int | None
    health_status: str
    open_alerts: int
    reasons: list[str]


class RecentInspection(BaseModel):
    id: int
    equipment_id: int
    equipment_name: str
    status: str
    scheduled_at: datetime | None
    started_at: datetime | None
    ended_at: datetime | None
    activity_at: datetime


class DashboardAlert(BaseModel):
    equipment_id: int
    equipment_name: str
    equipment_identifier: str
    severity: str
    description: str
    created_at: datetime
    id: int


class DashboardReading(BaseModel):
    sensor_type: str
    unit: str
    value: float
    timestamp: datetime


class DashboardHealthTile(BaseModel):
    equipment_id: int
    identifier: str
    name: str
    status: str


class DashboardMonitoring(EquipmentMonitoringResponse):
    identifier: str
    location: str
    chart_readings: list[DashboardReading]


class DashboardOverview(BaseModel):
    observed_at: datetime
    equipment: EquipmentCounts
    health: HealthCounts
    health_tiles: list[DashboardHealthTile]
    alerts: AlertCounts
    inspections: InspectionCounts
    weekly_inspections: InspectionCounts
    attention: list[AttentionItem]
    active_alerts: list[DashboardAlert]
    recent_inspections: list[RecentInspection]
    upcoming: list[RecentInspection]
    monitoring: list[DashboardMonitoring]
