import asyncio
import io
import uuid
from dataclasses import dataclass
from pathlib import Path

import boto3
from PIL import Image, UnidentifiedImageError

from app.common.exceptions import BadRequestError
from app.core.config import settings

Image.MAX_IMAGE_PIXELS = 40_000_000

ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "GIF"}
MAX_IMAGE_DIMENSION = 2400
THUMBNAIL_SIZE = (600, 600)


@dataclass
class StoredImage:
    url: str
    thumbnail_url: str
    storage_key: str
    thumbnail_key: str


def _process_images(data: bytes, content_type: str) -> tuple[bytes, bytes, str, str]:
    if content_type not in ALLOWED_CONTENT_TYPES:
        raise BadRequestError("Only JPEG, PNG, WebP or GIF images are allowed")
    max_bytes = settings.max_upload_size_mb * 1024 * 1024
    if len(data) > max_bytes:
        raise BadRequestError(f"Image must be smaller than {settings.max_upload_size_mb} MB")
    try:
        image = Image.open(io.BytesIO(data))
        image.verify()
        image = Image.open(io.BytesIO(data))
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise BadRequestError("The uploaded file is not a valid image") from exc

    if image.format not in ALLOWED_FORMATS:
        raise BadRequestError("Unsupported image format")

    fmt = image.format or "JPEG"
    extension = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp", "GIF": "gif"}[fmt]
    content_type_out = {
        "JPEG": "image/jpeg",
        "PNG": "image/png",
        "WEBP": "image/webp",
        "GIF": "image/gif",
    }[fmt]

    image = image.convert("RGBA") if fmt in {"PNG", "WEBP", "GIF"} else image.convert("RGB")
    image.thumbnail((MAX_IMAGE_DIMENSION, MAX_IMAGE_DIMENSION), Image.Resampling.LANCZOS)
    output = io.BytesIO()
    if fmt == "JPEG":
        image.convert("RGB").save(output, format="JPEG", quality=86, optimize=True)
    else:
        image.save(output, format=fmt, optimize=True)

    thumbnail = image.copy()
    thumbnail.thumbnail(THUMBNAIL_SIZE, Image.Resampling.LANCZOS)
    thumb_output = io.BytesIO()
    if fmt == "JPEG":
        thumbnail.convert("RGB").save(thumb_output, format="JPEG", quality=80, optimize=True)
    else:
        thumbnail.save(thumb_output, format=fmt, optimize=True)

    return output.getvalue(), thumb_output.getvalue(), extension, content_type_out


class LocalStorage:
    def __init__(self) -> None:
        self.root = Path(settings.media_root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def _url_for(self, key: str) -> str:
        return f"{settings.media_url.rstrip('/')}/{key}"

    async def save(self, prefix: str, data: bytes, content_type: str) -> StoredImage:
        main, thumb, ext, _ = _process_images(data, content_type)
        key = f"{prefix}/{uuid.uuid4().hex}.{ext}"
        thumb_key = f"{prefix}/{uuid.uuid4().hex}_thumb.{ext}"

        def _write() -> None:
            for rel, payload in ((key, main), (thumb_key, thumb)):
                path = self.root / rel
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(payload)

        await asyncio.to_thread(_write)
        return StoredImage(
            url=self._url_for(key),
            thumbnail_url=self._url_for(thumb_key),
            storage_key=key,
            thumbnail_key=thumb_key,
        )

    async def delete(self, key: str | None) -> None:
        if not key:
            return
        path = self.root / key
        if path.is_file():
            await asyncio.to_thread(path.unlink)
        thumb_path = path.with_name(path.stem + "_thumb" + path.suffix)
        if thumb_path.is_file():
            await asyncio.to_thread(thumb_path.unlink)


class S3Storage:
    def __init__(self) -> None:
        self.bucket = settings.s3_bucket
        self.client = boto3.client(
            "s3",
            endpoint_url=settings.s3_endpoint_url,
            region_name=settings.s3_region,
            aws_access_key_id=settings.s3_access_key_id,
            aws_secret_access_key=settings.s3_secret_access_key,
        )

    def _url_for(self, key: str) -> str:
        if settings.s3_public_base_url:
            return f"{settings.s3_public_base_url.rstrip('/')}/{key}"
        if settings.s3_endpoint_url:
            return f"{settings.s3_endpoint_url.rstrip('/')}/{self.bucket}/{key}"
        return f"https://{self.bucket}.s3.{settings.s3_region}.amazonaws.com/{key}"

    async def save(self, prefix: str, data: bytes, content_type: str) -> StoredImage:
        main, thumb, ext, content_type_out = _process_images(data, content_type)
        key = f"{prefix}/{uuid.uuid4().hex}.{ext}"
        thumb_key = f"{prefix}/{uuid.uuid4().hex}_thumb.{ext}"

        def _upload() -> None:
            self.client.put_object(
                Bucket=self.bucket,
                Key=key,
                Body=main,
                ContentType=content_type_out,
                ACL="public-read",
            )
            self.client.put_object(
                Bucket=self.bucket,
                Key=thumb_key,
                Body=thumb,
                ContentType=content_type_out,
                ACL="public-read",
            )

        await asyncio.to_thread(_upload)
        return StoredImage(
            url=self._url_for(key),
            thumbnail_url=self._url_for(thumb_key),
            storage_key=key,
            thumbnail_key=thumb_key,
        )

    async def delete(self, key: str | None) -> None:
        if not key:
            return
        thumb_key = key.rsplit(".", 1)[0] + "_thumb." + key.rsplit(".", 1)[-1]

        def _delete() -> None:
            self.client.delete_objects(
                Bucket=self.bucket,
                Delete={"Objects": [{"Key": key}, {"Key": thumb_key}]},
            )

        await asyncio.to_thread(_delete)


class AzureBlobStorage:
    """Azure Blob Storage adapter using the same processed-image contract."""

    def __init__(self) -> None:
        from azure.storage.blob import BlobServiceClient

        if not settings.azure_storage_connection_string:
            raise RuntimeError(
                "AZURE_STORAGE_CONNECTION_STRING is required when STORAGE_BACKEND=azure"
            )
        self.container_name = settings.azure_storage_container
        self.service = BlobServiceClient.from_connection_string(
            settings.azure_storage_connection_string
        )
        self.container = self.service.get_container_client(self.container_name)

    def _url_for(self, key: str) -> str:
        if settings.azure_storage_public_base_url:
            return f"{settings.azure_storage_public_base_url.rstrip('/')}/{key}"
        return f"{self.container.url}/{key}"

    async def save(self, prefix: str, data: bytes, content_type: str) -> StoredImage:
        from azure.storage.blob import ContentSettings

        main, thumb, ext, content_type_out = _process_images(data, content_type)
        key = f"{prefix}/{uuid.uuid4().hex}.{ext}"
        thumb_key = f"{prefix}/{uuid.uuid4().hex}_thumb.{ext}"

        def _upload() -> None:
            for blob_key, payload in ((key, main), (thumb_key, thumb)):
                self.container.upload_blob(
                    name=blob_key,
                    data=payload,
                    overwrite=True,
                    content_settings=ContentSettings(content_type=content_type_out),
                )

        await asyncio.to_thread(_upload)
        return StoredImage(
            url=self._url_for(key),
            thumbnail_url=self._url_for(thumb_key),
            storage_key=key,
            thumbnail_key=thumb_key,
        )

    async def delete(self, key: str | None) -> None:
        if not key:
            return
        thumb_key = key.rsplit(".", 1)[0] + "_thumb." + key.rsplit(".", 1)[-1]

        def _delete() -> None:
            for blob_key in (key, thumb_key):
                try:
                    self.container.delete_blob(blob_key, delete_snapshots="include")
                except Exception:  # noqa: BLE001 - already deleted / not found
                    continue

        await asyncio.to_thread(_delete)


def get_storage() -> LocalStorage | S3Storage | AzureBlobStorage:
    if settings.storage_backend == "s3":
        return S3Storage()
    if settings.storage_backend == "azure":
        return AzureBlobStorage()
    return LocalStorage()


storage = get_storage()
