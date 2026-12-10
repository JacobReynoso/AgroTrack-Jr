"""Lambda agrotrack-generate-receipt: tarea asíncrona disparada por DynamoDB Streams.

Por cada envío nuevo (evento INSERT) genera el comprobante HTML, lo guarda en el bucket
privado de S3 y marca el envío con receipt_status = GENERADO.
"""
from boto3.dynamodb.types import TypeDeserializer

from agrotrack.domain import receipts
from agrotrack.domain.shipments import now
from agrotrack.infrastructure import dynamodb as db
from agrotrack.infrastructure import storage

_des = TypeDeserializer()


def process(record):
    if record.get("eventName") != "INSERT":
        return None
    image = record["dynamodb"]["NewImage"]
    shipment = {k: _des.deserialize(v) for k, v in image.items()}
    sid = shipment["shipment_id"]
    generated_at = now()
    key = storage.save_receipt(sid, receipts.render(shipment, generated_at))
    db.update_shipment(sid, {
        "receipt_status": "GENERADO",
        "receipt_key": key,
        "receipt_folio": receipts.folio(shipment),
        "receipt_generated_at": generated_at,
    })
    print(f"Comprobante generado para {sid}: s3://.../{key}")
    return sid


def lambda_handler(event, context):
    failures = []
    for record in event.get("Records", []):
        try:
            process(record)
        except Exception as exc:  # se reintenta solo el registro que falló
            print(f"ERROR {type(exc).__name__}: {exc}")
            failures.append({"itemIdentifier": record["dynamodb"]["SequenceNumber"]})
    return {"batchItemFailures": failures}
