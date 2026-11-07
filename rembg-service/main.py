from __future__ import annotations

import hmac
import io
import logging
import os
import threading
import warnings
from contextlib import asynccontextmanager
from functools import lru_cache
from typing import AsyncIterator

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from PIL import Image, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

from rembg import new_session, remove as rembg_remove

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("tooldev-rembg")

MODEL_NAME = os.getenv("REMBG_MODEL", "birefnet-general").strip() or "birefnet-general"
MAX_UPLOAD_BYTES = 12 * 1024 * 1024
MAX_IMAGE_PIXELS = 20_000_000
ALLOWED_CONTENT_TYPES = {
    "image/png": "PNG",
    "image/jpeg": "JPEG",
    "image/webp": "WEBP",
}

Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS
warnings.simplefilter("error", Image.DecompressionBombWarning)
INFERENCE_LOCK = threading.Lock()


@lru_cache(maxsize=1)
def get_session():
    """Load the selected ONNX model once and reuse it between requests."""
    return new_session(MODEL_NAME, providers=["CPUExecutionProvider"])


def validate_image(data: bytes, content_type: str) -> tuple[int, int]:
    expected_format = ALLOWED_CONTENT_TYPES.get(content_type)
    if not expected_format:
        raise HTTPException(status_code=415, detail="Envie uma imagem PNG, JPG ou WebP.")

    try:
        with Image.open(io.BytesIO(data)) as image:
            if image.format != expected_format:
                raise HTTPException(
                    status_code=400,
                    detail="O conteúdo do arquivo não corresponde ao formato informado.",
                )
            width, height = image.size
            if width < 1 or height < 1:
                raise HTTPException(status_code=400, detail="A imagem não possui dimensões válidas.")
            if width * height > MAX_IMAGE_PIXELS:
                raise HTTPException(
                    status_code=413,
                    detail="A imagem possui resolução muito alta. Limite: 20 megapixels.",
                )
            if getattr(image, "n_frames", 1) != 1:
                raise HTTPException(
                    status_code=415,
                    detail="Imagens animadas não são suportadas. Envie um quadro estático.",
                )
            image.verify()
            return width, height
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise HTTPException(status_code=400, detail="O arquivo enviado não é uma imagem válida.")


def process_image(data: bytes, refine: bool) -> bytes:
    """Run rembg and normalize its result to a transparent PNG."""
    with INFERENCE_LOCK:
        output = rembg_remove(
            data,
            session=get_session(),
            # Keep the soft alpha matte; thresholding it would discard hair/fur detail.
            post_process_mask=False,
            # Remove the old background color from semi-transparent edge pixels.
            decontaminate=True,
            # ViTMatte is an optional, slower second-stage edge refinement.
            vitmatte=refine,
            vitmatte_model="small-distinctions-646" if refine else None,
            force_return_bytes=True,
        )

    if not isinstance(output, bytes) or not output:
        raise RuntimeError("rembg returned an empty image")

    try:
        with Image.open(io.BytesIO(output)) as result:
            rgba = result.convert("RGBA")
            buffer = io.BytesIO()
            rgba.save(buffer, format="PNG", optimize=False)
            return buffer.getvalue()
    except (UnidentifiedImageError, OSError, ValueError) as error:
        raise RuntimeError("rembg returned an invalid image") from error


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    if os.getenv("PRELOAD_MODEL", "false").lower() in {"1", "true", "yes"}:
        logger.info("Preloading model %s", MODEL_NAME)
        await run_in_threadpool(get_session)
        logger.info("Model %s is ready", MODEL_NAME)
    yield


app = FastAPI(
    title="ToolDev rembg service",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
    lifespan=lifespan,
)


@app.get("/health")
async def health() -> dict[str, object]:
    return {
        "status": "ok",
        "service": "tooldev-rembg",
        "model": MODEL_NAME,
        "model_loaded": get_session.cache_info().currsize > 0,
    }


@app.post("/remove-background")
async def remove_background(request: Request) -> Response:
    expected_token = os.getenv("REMBG_SERVICE_TOKEN", "").strip()
    supplied_token = request.headers.get("X-RemBG-Token", "")

    if len(expected_token) < 32:
        logger.error("REMBG_SERVICE_TOKEN is missing or too short")
        raise HTTPException(status_code=503, detail="O serviço de processamento não está configurado.")
    if not supplied_token or not hmac.compare_digest(supplied_token, expected_token):
        raise HTTPException(status_code=401, detail="Não autorizado.")

    content_type = (request.headers.get("Content-Type") or "").split(";", 1)[0].strip().lower()
    if content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(status_code=415, detail="Envie uma imagem PNG, JPG ou WebP.")

    content_length = request.headers.get("Content-Length")
    if content_length:
        try:
            if int(content_length) > MAX_UPLOAD_BYTES:
                raise HTTPException(status_code=413, detail="A imagem ultrapassa o limite de 12 MB.")
        except ValueError:
            raise HTTPException(status_code=400, detail="Cabeçalho Content-Length inválido.")

    chunks: list[bytes] = []
    total = 0
    async for chunk in request.stream():
        total += len(chunk)
        if total > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="A imagem ultrapassa o limite de 12 MB.")
        chunks.append(chunk)

    if total == 0:
        raise HTTPException(status_code=400, detail="O arquivo enviado está vazio.")

    image_bytes = b"".join(chunks)
    width, height = validate_image(image_bytes, content_type)
    refine = request.headers.get("X-RemBG-Refine", "0").strip() == "1"

    try:
        result = await run_in_threadpool(process_image, image_bytes, refine)
    except Exception:
        logger.exception("Background removal failed for %s (%sx%s)", content_type, width, height)
        raise HTTPException(
            status_code=500,
            detail="O motor rembg não conseguiu processar esta imagem. Tente novamente ou desative a recuperação de detalhes finos.",
        )

    return Response(
        content=result,
        media_type="image/png",
        headers={
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
            "X-RemBG-Model": MODEL_NAME,
            "X-RemBG-Refined": "1" if refine else "0",
        },
    )


@app.exception_handler(HTTPException)
async def http_error_handler(_request: Request, error: HTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=error.status_code,
        content={"error": error.detail},
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )
