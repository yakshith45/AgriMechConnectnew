import logging
import os
from contextlib import asynccontextmanager
from typing import List, Optional

# Prevent TensorFlow runtime overhead when transformers imports
os.environ.setdefault("USE_TF", "0")
os.environ.setdefault("TRANSFORMERS_NO_TF", "1")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from classifier import (
    ClipMachineryVerifier,
    MODEL_NAME,
    _open_pil_rgb,
    decode_image_input,
    get_thresholds,
)

logging.basicConfig(
    level=os.environ.get("AI_LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("agrimach.ai_verifier.api")

verifier = ClipMachineryVerifier(model_name=MODEL_NAME)


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        verifier.load()
    except Exception as exc:
        logger.error("AI Verifier started in degraded state because CLIP load failed: %s", exc)
    yield


app = FastAPI(
    title="AgriMachConnect Local CLIP AI Image Verifier",
    description="Local open-source OpenAI CLIP ViT-L/14 image & listing verification service for AgriMachConnect.",
    version="1.0.0",
    lifespan=lifespan,
)


class VerifyListingRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=250)
    description: Optional[str] = Field(default="", max_length=3000)
    selected_category: str = Field(..., min_length=1, max_length=100)
    brand: Optional[str] = Field(default="", max_length=120)
    model: Optional[str] = Field(default="", max_length=120)
    image_data: Optional[str] = None
    images: Optional[List[str]] = None


def _ensure_model_ready() -> None:
    if not verifier.loaded:
        raise HTTPException(
            status_code=503,
            detail=f"Local CLIP AI model is not ready: {verifier.load_error or 'loading'}",
        )


@app.get("/health")
def health():
    payload = {
        "status": "ok" if verifier.loaded else "degraded",
        "model": verifier.model_name,
        "device": verifier.device,
        "loaded": verifier.loaded,
        "load_error": verifier.load_error,
        "thresholds": get_thresholds(),
    }
    return JSONResponse(status_code=200 if verifier.loaded else 503, content=payload)


@app.post("/verify-listing")
def verify_listing(body: VerifyListingRequest):
    _ensure_model_ready()

    raw_images: List[str] = []
    if body.image_data and body.image_data.strip():
        raw_images.append(body.image_data.strip())
    if body.images:
        for item in body.images:
            if isinstance(item, str) and item.strip() and item.strip() not in raw_images:
                raw_images.append(item.strip())

    if not raw_images:
        return {
            "status": "rejected",
            "confidence": 0.99,
            "detected_category": "missing image",
            "reason": "Missing product image: upload a genuine agricultural machinery photo for verification.",
            "model": verifier.model_name,
            "inference_ms": 0,
            "image_hashes": [],
            "duplicate_within_upload": False,
            "scores": {},
        }

    decoded_images = []
    try:
        for raw_img in raw_images[:5]:
            decoded_images.append(decode_image_input(raw_img))
    except ValueError as exc:
        return {
            "status": "rejected",
            "confidence": 0.98,
            "detected_category": "invalid image",
            "reason": f"Invalid image uploaded: {exc}",
            "model": verifier.model_name,
            "inference_ms": 0,
            "image_hashes": [],
            "duplicate_within_upload": False,
            "scores": {},
        }

    result = verifier.verify(
        images=decoded_images,
        title=body.title,
        description=body.description or "",
        selected_category=body.selected_category,
        brand=body.brand or "",
        model=body.model or "",
    )
    return {
        "status": result.status,
        "confidence": result.confidence,
        "detected_category": result.detected_category,
        "reason": result.reason,
        "model": result.model,
        "inference_ms": result.inference_ms,
        "image_hashes": result.image_hashes,
        "duplicate_within_upload": result.duplicate_within_upload,
        "scores": result.scores,
    }


@app.post("/verify-upload")
async def verify_upload(
    file: UploadFile = File(...),
    title: str = Form(...),
    selected_category: str = Form(...),
    description: str = Form(""),
    brand: str = Form(""),
    model: str = Form(""),
):
    _ensure_model_ready()
    content = await file.read()
    if len(content) > 6 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Uploaded image exceeds 6 MB size limit.")
    try:
        image = _open_pil_rgb(content)
    except ValueError as exc:
        return {
            "status": "rejected",
            "confidence": 0.98,
            "detected_category": "invalid image",
            "reason": f"Invalid image file: {exc}",
            "model": verifier.model_name,
            "inference_ms": 0,
            "image_hashes": [],
            "duplicate_within_upload": False,
            "scores": {},
        }

    result = verifier.verify(
        images=[image],
        title=title,
        description=description,
        selected_category=selected_category,
        brand=brand,
        model=model,
    )
    return {
        "status": result.status,
        "confidence": result.confidence,
        "detected_category": result.detected_category,
        "reason": result.reason,
        "model": result.model,
        "inference_ms": result.inference_ms,
        "image_hashes": result.image_hashes,
        "duplicate_within_upload": result.duplicate_within_upload,
        "scores": result.scores,
    }


if __name__ == "__main__":
    import uvicorn

    host = os.environ.get("AI_VERIFIER_HOST", "127.0.0.1")
    port = int(os.environ.get("AI_VERIFIER_PORT", "8001"))
    uvicorn.run(app, host=host, port=port, log_level="info")
