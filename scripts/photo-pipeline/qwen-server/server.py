"""Self-hosted stand-in for OpenAI's /v1/images/edits, backed by Qwen-Image-Edit-2511.

frame-photo-pipeline.mjs sends the same multipart form to either OpenAI or this
server, so switching is only --base-url. Runs on any CUDA GPU host, including
one in Russia; no OpenAI account is involved.

Env:
  QWEN_MODEL         default Qwen/Qwen-Image-Edit-2511
  QWEN_SERVER_TOKEN  if set, requests must send "Authorization: Bearer <token>"
  QWEN_STEPS         inference steps, default 40
  QWEN_TRUE_CFG      true_cfg_scale, default 4.0
  QWEN_CPU_OFFLOAD   1 = enable_model_cpu_offload (for 48 GB cards; slower)
"""

from __future__ import annotations

import asyncio
import base64
import io
import os
import secrets
import time

import torch
from diffusers import QwenImageEditPlusPipeline
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from PIL import Image

MODEL_ID = os.environ.get("QWEN_MODEL", "Qwen/Qwen-Image-Edit-2511")
TOKEN = os.environ.get("QWEN_SERVER_TOKEN", "")
STEPS = int(os.environ.get("QWEN_STEPS", "40"))
TRUE_CFG = float(os.environ.get("QWEN_TRUE_CFG", "4.0"))
CPU_OFFLOAD = os.environ.get("QWEN_CPU_OFFLOAD", "0") == "1"
MAX_UPLOAD_BYTES = 25 * 1024 * 1024
MAX_SIDE = 2048

pipeline = QwenImageEditPlusPipeline.from_pretrained(MODEL_ID, torch_dtype=torch.bfloat16)
if CPU_OFFLOAD:
    pipeline.enable_model_cpu_offload()
else:
    pipeline.to("cuda")
pipeline.set_progress_bar_config(disable=True)

app = FastAPI(title="qwen-image-edit server")
gpu_lock = asyncio.Lock()


def check_token(authorization: str | None) -> None:
    if not TOKEN:
        return
    expected = f"Bearer {TOKEN}"
    if not authorization or not secrets.compare_digest(authorization, expected):
        raise HTTPException(status_code=401, detail="invalid token")


def parse_size(size: str) -> tuple[int, int] | None:
    if not size or size == "auto":
        return None
    try:
        width, height = (int(part) for part in size.lower().split("x"))
    except ValueError as error:
        raise HTTPException(status_code=400, detail=f"bad size: {size}") from error
    if not (256 <= width <= MAX_SIDE and 256 <= height <= MAX_SIDE):
        raise HTTPException(status_code=400, detail=f"size out of range: {size}")
    return width, height


def to_multiple_of_16(value: int) -> int:
    return max(16, round(value / 16) * 16)


async def read_image(upload: UploadFile) -> Image.Image:
    data = await upload.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="image too large")
    try:
        return Image.open(io.BytesIO(data)).convert("RGB")
    except Exception as error:  # noqa: BLE001
        raise HTTPException(status_code=400, detail="unreadable image") from error


def encode(image: Image.Image, output_format: str, compression: int) -> str:
    buffer = io.BytesIO()
    if output_format == "png":
        image.save(buffer, format="PNG")
    elif output_format == "webp":
        image.save(buffer, format="WEBP", quality=compression)
    else:
        image.save(buffer, format="JPEG", quality=compression, subsampling=0)
    return base64.b64encode(buffer.getvalue()).decode("ascii")


@app.get("/health")
def health() -> dict:
    return {"ok": True, "model": MODEL_ID, "steps": STEPS, "cpu_offload": CPU_OFFLOAD}


@app.post("/v1/images/edits")
async def images_edits(
    prompt: str = Form(...),
    images: list[UploadFile] = File(..., alias="image[]"),
    model: str = Form(""),
    size: str = Form("auto"),
    quality: str = Form("auto"),
    output_format: str = Form("jpeg"),
    output_compression: int = Form(95),
    seed: int | None = Form(None),
    authorization: str | None = Header(None),
) -> dict:
    check_token(authorization)
    if not 1 <= len(images) <= 3:
        raise HTTPException(status_code=400, detail="send 1 to 3 images")
    if output_format not in {"jpeg", "png", "webp"}:
        raise HTTPException(status_code=400, detail="bad output_format")

    pil_images = [await read_image(upload) for upload in images]
    target = parse_size(size)
    kwargs = {
        "image": pil_images,
        "prompt": prompt,
        "negative_prompt": " ",
        "true_cfg_scale": TRUE_CFG,
        "guidance_scale": 1.0,
        "num_inference_steps": STEPS,
        "num_images_per_prompt": 1,
        "generator": torch.manual_seed(seed if seed is not None else 0),
    }
    if target:
        kwargs["width"], kwargs["height"] = (to_multiple_of_16(v) for v in target)

    started = time.time()
    async with gpu_lock:
        result = await asyncio.to_thread(lambda: pipeline(**kwargs).images[0])

    if target and result.size != target:
        result = result.resize(target, Image.LANCZOS)

    return {
        "created": int(time.time()),
        "output_format": output_format,
        "background": "opaque",
        "data": [{"b64_json": encode(result, output_format, output_compression)}],
        "usage": {"provider": "qwen-self-hosted", "model": MODEL_ID,
                  "requested_model": model, "quality": quality,
                  "seconds": round(time.time() - started, 1)},
    }
