import base64
import asyncio
import hashlib
import io
import os
import subprocess
from typing import Optional

import httpx
from PIL import Image, ImageFilter

SD_API_URL = os.getenv("SD_API_URL", "http://127.0.0.1:7860/sdapi/v1")
SD_TIMEOUT = int(os.getenv("SD_TIMEOUT", "180"))
SD_CHECK_TIMEOUT = int(os.getenv("SD_CHECK_TIMEOUT", "8"))
SD_AUTOSTART = os.getenv("SD_AUTOSTART", "true").lower() in {"1", "true", "yes"}
SD_AUTOSTART_WAIT_SECONDS = int(os.getenv("SD_AUTOSTART_WAIT_SECONDS", "90"))
SD_WEBUI_DIR = os.getenv("SD_WEBUI_DIR", r"D:\innoform\stable-diffusion-webui")
SD_DEFAULT_STEPS = int(os.getenv("SD_DEFAULT_STEPS", "4"))
SD_DEFAULT_CFG_SCALE = float(os.getenv("SD_DEFAULT_CFG_SCALE", "6.0"))
SD_DEFAULT_WIDTH = int(os.getenv("SD_DEFAULT_WIDTH", "256"))
SD_DEFAULT_HEIGHT = int(os.getenv("SD_DEFAULT_HEIGHT", "256"))
CACHE_VERSION = os.getenv("SD_CACHE_VERSION", "v2")
CACHE_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "generated_cache")

GENERATION_PROFILES = {
    "fast": {
        "steps": int(os.getenv("SD_FAST_STEPS", "5")),
        "cfg_scale": float(os.getenv("SD_FAST_CFG_SCALE", "6.8")),
        "width": int(os.getenv("SD_FAST_WIDTH", "288")),
        "height": int(os.getenv("SD_FAST_HEIGHT", "288")),
        "sampler_name": os.getenv("SD_FAST_SAMPLER", "Euler"),
    },
    "balanced": {
        "steps": int(os.getenv("SD_BALANCED_STEPS", "10")),
        "cfg_scale": float(os.getenv("SD_BALANCED_CFG_SCALE", "7.0")),
        "width": int(os.getenv("SD_BALANCED_WIDTH", "384")),
        "height": int(os.getenv("SD_BALANCED_HEIGHT", "384")),
        "sampler_name": os.getenv("SD_BALANCED_SAMPLER", "DPM++ 2M Karras"),
    },
    "quality": {
        "steps": int(os.getenv("SD_QUALITY_STEPS", "14")),
        "cfg_scale": float(os.getenv("SD_QUALITY_CFG_SCALE", "7.2")),
        "width": int(os.getenv("SD_QUALITY_WIDTH", "448")),
        "height": int(os.getenv("SD_QUALITY_HEIGHT", "448")),
        "sampler_name": os.getenv("SD_QUALITY_SAMPLER", "DPM++ 2M Karras"),
    },
}

_sd_start_lock = asyncio.Lock()


async def _is_sd_ready() -> bool:
    try:
        async with httpx.AsyncClient(timeout=SD_CHECK_TIMEOUT) as client:
            response = await client.get(f"{SD_API_URL}/progress")
            response.raise_for_status()
            return True
    except Exception:
        return False


def _spawn_sd_webui() -> None:
    if not os.path.isdir(SD_WEBUI_DIR):
        return

    bat_path = os.path.join(SD_WEBUI_DIR, "webui-user.bat")
    if not os.path.isfile(bat_path):
        return

    creationflags = 0
    if os.name == "nt":
        creationflags = subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.DETACHED_PROCESS

    subprocess.Popen(
        ["cmd", "/c", bat_path],
        cwd=SD_WEBUI_DIR,
        creationflags=creationflags,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


async def ensure_sd_ready() -> bool:
    if await _is_sd_ready():
        return True

    if not SD_AUTOSTART:
        return False

    async with _sd_start_lock:
        if await _is_sd_ready():
            return True

        _spawn_sd_webui()

        deadline = asyncio.get_running_loop().time() + SD_AUTOSTART_WAIT_SECONDS
        while asyncio.get_running_loop().time() < deadline:
            if await _is_sd_ready():
                return True
            await asyncio.sleep(2)

    return False


def _get_profile_settings(profile: str) -> dict:
    return GENERATION_PROFILES.get((profile or "balanced").lower(), GENERATION_PROFILES["balanced"])


def _cache_key(*parts: object) -> str:
    raw = "|".join(str(part) for part in parts)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _cache_path(key: str) -> str:
    os.makedirs(CACHE_DIR, exist_ok=True)
    return os.path.join(CACHE_DIR, f"{key}.txt")


def _read_cache(key: str) -> Optional[str]:
    path = _cache_path(key)
    if not os.path.exists(path):
        return None
    with open(path, "r", encoding="utf-8") as f:
        data = f.read().strip()
    return data or None


def _write_cache(key: str, image_base64: str) -> None:
    path = _cache_path(key)
    with open(path, "w", encoding="utf-8") as f:
        f.write(image_base64)


def normalize_image_base64(image_base64: str) -> str:
    """Return raw base64 image content without any data URI prefix."""
    if not image_base64:
        return ""

    if image_base64.startswith("data:image") and "," in image_base64:
        return image_base64.split(",", 1)[1]

    return image_base64


def enhance_image_base64(image_base64: str, quality_profile: str) -> str:
    """Apply mild anti-blur enhancement without heavy artifacts."""
    try:
        raw = base64.b64decode(normalize_image_base64(image_base64))
        with Image.open(io.BytesIO(raw)) as img:
            image = img.convert("RGB")

        # Avoid heavy post-processing because it can create surreal artifacts.
        if quality_profile == "fast":
            image = image.filter(ImageFilter.UnsharpMask(radius=0.8, percent=85, threshold=2))
        else:
            image = image.filter(ImageFilter.DETAIL)
            image = image.filter(ImageFilter.UnsharpMask(radius=1.0, percent=110, threshold=2))

        out = io.BytesIO()
        image.save(out, format="PNG", optimize=True)
        return base64.b64encode(out.getvalue()).decode("utf-8")
    except Exception:
        return normalize_image_base64(image_base64)


def build_prompt(
    room_type: str,
    style_name: str,
    color_theme: str,
    room_size_sq_ft: float,
    target_budget: float,
) -> str:
    """Build a detailed interior prompt from user inputs."""

    room_descriptors = {
        "living": "living room",
        "bedroom": "bedroom",
        "kitchen": "kitchen",
        "bathroom": "bathroom",
        "office": "home office",
        "dining": "dining room",
    }

    layout_map = {
        "living": "sofa against wall, centered coffee table, TV wall opposite seating, clear walking space",
        "bedroom": "bed against wall, bedside tables on both sides, wardrobe placement with clear walking space",
        "kitchen": "countertop work triangle, cabinets aligned to walls, clear aisle space",
        "bathroom": "vanity against wall, shower zone clearly separated, clear circulation path",
        "office": "desk against wall, ergonomic chair placement, unobstructed walking area",
        "dining": "dining table centered, chairs with pull-out clearance, clear walking space around table",
    }

    room_desc = room_descriptors.get(room_type.lower(), f"{room_type} room")
    layout_details = layout_map.get(room_type.lower(), "furniture aligned to walls with clear walking space")

    size_details = f"room size about {int(room_size_sq_ft)} square feet" if room_size_sq_ft > 0 else "realistic room dimensions"

    budget_details = "premium finishes" if target_budget > 50000 else "balanced practical finishes"

    return (
        f"{style_name} style {room_desc}, {color_theme} color theme, {size_details}, "
        f"{layout_details}, {budget_details}, full room composition, realistic furniture proportions, "
        "photorealistic, interior design, architectural visualization, sharp focus, 4k"
    )


def build_negative_prompt() -> str:
    """Build a negative prompt to avoid unwanted elements."""
    return "blurry, distorted, low quality, deformed, bad proportions, watermark, text"


async def generate_image(
    prompt: str,
    negative_prompt: str = "",
    steps: Optional[int] = None,
    cfg_scale: Optional[float] = None,
    width: Optional[int] = None,
    height: Optional[int] = None,
    quality_profile: str = "balanced",
    init_image_base64: Optional[str] = None,
    denoising_strength: Optional[float] = None,
    seed: Optional[int] = None,
) -> Optional[str]:
    """
    Call Stable Diffusion WebUI API to generate an image.
    
    Returns base64-encoded PNG image or None on failure.
    """
    
    if not negative_prompt:
        negative_prompt = build_negative_prompt()

    if not await ensure_sd_ready():
        return None

    profile_settings = _get_profile_settings(quality_profile)
    resolved_steps = steps if steps is not None else 25
    resolved_cfg = cfg_scale if cfg_scale is not None else 7.0
    resolved_width = width if width is not None else 512
    resolved_height = height if height is not None else 512
    resolved_sampler = str(profile_settings["sampler_name"]) if profile_settings.get("sampler_name") else "DPM++ 2M Karras"
    resolved_sampler = "DPM++ 2M Karras"

    init_image_fingerprint = ""
    if init_image_base64:
        init_image_fingerprint = hashlib.sha256(normalize_image_base64(init_image_base64).encode("utf-8")).hexdigest()

    key = _cache_key(
        CACHE_VERSION,
        prompt,
        negative_prompt,
        resolved_steps,
        resolved_cfg,
        resolved_width,
        resolved_height,
        resolved_sampler,
        seed,
        bool(init_image_base64),
        denoising_strength,
        init_image_fingerprint,
    )
    use_cache = not bool(init_image_base64)
    if use_cache:
        cached = _read_cache(key)
        if cached:
            return cached
    
    payload = {
        "prompt": prompt,
        "negative_prompt": negative_prompt,
        "steps": resolved_steps,
        "cfg_scale": resolved_cfg,
        "sampler_name": resolved_sampler,
        "width": resolved_width,
        "height": resolved_height,
        "scheduler": "normal",
        "batch_size": 1,
        "n_iter": 1,
    }

    endpoint = "txt2img"
    if init_image_base64:
        endpoint = "img2img"
        payload["prompt"] = (
            f"{prompt}, preserve original room structure, preserve walls, windows and doors, "
            "preserve perspective and layout, clear walking space"
        )
        payload["init_images"] = [normalize_image_base64(init_image_base64)]
        raw_denoise = denoising_strength if denoising_strength is not None else 0.45
        payload["denoising_strength"] = min(0.5, max(0.4, float(raw_denoise)))
        payload["resize_mode"] = 0
        payload["seed"] = -1
    
    if seed is not None:
        payload["seed"] = seed
    
    try:
        async with httpx.AsyncClient(timeout=SD_TIMEOUT) as client:
            response = await client.post(
                f"{SD_API_URL}/{endpoint}",
                json=payload,
            )
            response.raise_for_status()
            
            result = response.json()
            
            # Extract the first generated image
            if result.get("images"):
                image_base64 = enhance_image_base64(result["images"][0], quality_profile)
                if use_cache:
                    _write_cache(key, image_base64)
                return image_base64
            
            return None
            
    except Exception as e:
        print(f"Error calling Stable Diffusion API: {e}")
        return None


async def save_image_to_file(
    image_base64: str,
    filename: str = "generated_design.png",
) -> str:
    """Save base64 image to file and return the filepath."""
    
    models_dir = os.path.join(os.path.dirname(__file__), "..", "generated_images")
    os.makedirs(models_dir, exist_ok=True)

    normalized_base64 = normalize_image_base64(image_base64)
    
    # Decode base64 to bytes
    image_bytes = base64.b64decode(normalized_base64)
    
    # Save to file
    filepath = os.path.join(models_dir, filename)
    with open(filepath, "wb") as f:
        f.write(image_bytes)
    
    return filepath
