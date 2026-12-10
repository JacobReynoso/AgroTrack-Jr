"""Bucket privado de S3 donde se guardan los comprobantes de envío."""
import boto3
from botocore.config import Config

from agrotrack.config import settings

_s3 = boto3.client("s3", region_name=settings.REGION, config=Config(signature_version="s3v4", s3={"addressing_style": "virtual"}))


def receipt_key(sid):
    return f"comprobantes/{sid}.html"


def save_receipt(sid, html):
    key = receipt_key(sid)
    _s3.put_object(Bucket=settings.RECEIPTS_BUCKET, Key=key, Body=html.encode("utf-8"), ContentType="text/html; charset=utf-8")
    return key


def delete_receipt(sid):
    _s3.delete_object(Bucket=settings.RECEIPTS_BUCKET, Key=receipt_key(sid))


def receipt_url(key):
    """URL prefirmada de lectura con vigencia corta; el bucket sigue privado."""
    return _s3.generate_presigned_url(
        "get_object",
        Params={"Bucket": settings.RECEIPTS_BUCKET, "Key": key},
        ExpiresIn=settings.RECEIPT_URL_SECONDS,
    )
