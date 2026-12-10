"""Acceso a las tablas de DynamoDB."""
import boto3
from boto3.dynamodb.conditions import Attr, Key

from agrotrack.config import settings

_ddb = boto3.resource("dynamodb")
devices = _ddb.Table(settings.DEVICES_TABLE)
shipments = _ddb.Table(settings.SHIPMENTS_TABLE)
telemetry = _ddb.Table(settings.TELEMETRY_TABLE)
alerts = _ddb.Table(settings.ALERTS_TABLE)
ConditionalCheckFailed = _ddb.meta.client.exceptions.ConditionalCheckFailedException


def scan_all(table, **kw):
    res = table.scan(**kw)
    items = res["Items"]
    while "LastEvaluatedKey" in res:
        res = table.scan(ExclusiveStartKey=res["LastEvaluatedKey"], **kw)
        items += res["Items"]
    return items


# --- Envíos -----------------------------------------------------------------
def get_shipment(sid):
    return shipments.get_item(Key={"shipment_id": sid}).get("Item")


def list_shipments():
    return sorted(scan_all(shipments), key=lambda s: s["created_at"], reverse=True)


def insert_shipment(item):
    """Devuelve False si el identificador ya existe."""
    try:
        shipments.put_item(Item=item, ConditionExpression="attribute_not_exists(shipment_id)")
        return True
    except ConditionalCheckFailed:
        return False


def update_shipment(sid, fields):
    names, values, parts = {}, {}, []
    for i, (k, v) in enumerate(fields.items()):
        names[f"#f{i}"] = k
        values[f":v{i}"] = v
        parts.append(f"#f{i} = :v{i}")
    try:
        res = shipments.update_item(
            Key={"shipment_id": sid},
            UpdateExpression="SET " + ", ".join(parts),
            ConditionExpression="attribute_exists(shipment_id)",
            ExpressionAttributeNames=names,
            ExpressionAttributeValues=values,
            ReturnValues="ALL_NEW",
        )
        return res["Attributes"]
    except ConditionalCheckFailed:
        return None


def delete_shipment(sid):
    shipments.delete_item(Key={"shipment_id": sid})


# --- Dispositivos -----------------------------------------------------------
def get_device(device_id):
    return devices.get_item(Key={"device_id": device_id}).get("Item")


def list_devices():
    return sorted(scan_all(devices), key=lambda d: d["device_id"])


def touch_device(device_id, ts):
    devices.update_item(
        Key={"device_id": device_id},
        UpdateExpression="SET last_seen = :t",
        ExpressionAttributeValues={":t": ts},
    )


# --- Telemetría y alertas ---------------------------------------------------
def insert_reading(item):
    try:
        telemetry.put_item(Item=item, ConditionExpression="attribute_not_exists(ts)")
        return True
    except ConditionalCheckFailed:
        return False


def readings(sid, limit, newest_first=True):
    return telemetry.query(KeyConditionExpression=Key("shipment_id").eq(sid), ScanIndexForward=not newest_first, Limit=limit)["Items"]


def list_alerts(status=None):
    items = scan_all(alerts)
    if status:
        items = [a for a in items if a["status"] == status]
    return sorted(items, key=lambda a: a["created_at"], reverse=True)


def open_alerts(sid, family):
    return alerts.query(
        KeyConditionExpression=Key("shipment_id").eq(sid),
        FilterExpression=Attr("family").eq(family) & Attr("status").eq("ABIERTA"),
    )["Items"]


def insert_alert(item):
    alerts.put_item(Item=item)


def close_alert(alert, ts):
    alerts.update_item(
        Key={"shipment_id": alert["shipment_id"], "alert_id": alert["alert_id"]},
        UpdateExpression="SET #s = :c, closed_at = :t",
        ExpressionAttributeNames={"#s": "status"},
        ExpressionAttributeValues={":c": "CERRADA", ":t": ts},
    )
