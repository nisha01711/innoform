import os
import asyncio
from datetime import datetime, timezone
from uuid import uuid4
import base64

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.schemas import LoginRequest, SignupRequest
from app.storage import read_users, save_users
from app.sd_client import build_prompt, generate_image, normalize_image_base64, save_image_to_file

load_dotenv()

BUDGET_LIMIT = 50000
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")
GENERATION_TIMEOUT_SECONDS = int(os.getenv("GENERATION_TIMEOUT_SECONDS", "300"))


def build_allowed_origins() -> list[str]:
    origins = [origin.strip() for origin in FRONTEND_URL.split(",") if origin.strip()]
    defaults = ["http://localhost:5173", "http://127.0.0.1:5173"]
    for origin in defaults:
        if origin not in origins:
            origins.append(origin)
    return origins


ALLOWED_ORIGINS = build_allowed_origins()

app = FastAPI(title="Innoform FastAPI Backend", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static files directory for serving generated images
generated_images_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "generated_images")
os.makedirs(generated_images_dir, exist_ok=True)
app.mount("/static/generated_images", StaticFiles(directory=generated_images_dir), name="generated_images")

generation_lock = asyncio.Lock()


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"message": str(exc.detail)})


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, _exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(status_code=400, content={"message": "Invalid request payload"})


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/auth/signup")
def signup(payload: SignupRequest) -> dict:
    users = read_users()
    normalized_email = payload.email.strip().lower()

    existing = next((user for user in users if user.get("email") == normalized_email), None)
    if existing:
        raise HTTPException(status_code=409, detail="User already exists")

    new_user = {
        "id": uuid4().hex,
        "name": payload.name.strip(),
        "email": normalized_email,
        "password": payload.password,
        "createdAt": datetime.now(timezone.utc).isoformat(),
    }

    users.append(new_user)
    save_users(users)

    return {
        "message": "Signup successful",
        "user": {
            "id": new_user["id"],
            "name": new_user["name"],
            "email": new_user["email"],
        },
    }


@app.post("/api/auth/login")
def login(payload: LoginRequest) -> dict:
    users = read_users()
    normalized_email = payload.email.strip().lower()

    user = next((item for item in users if item.get("email") == normalized_email), None)
    if not user or user.get("password") != payload.password:
        raise HTTPException(status_code=401, detail="Invalid email or password")

    return {
        "message": "Login successful",
        "user": {
            "id": user["id"],
            "name": user["name"],
            "email": user["email"],
        },
    }


@app.post("/api/ai/generate")
async def generate_design(
    request: Request,
    roomType: str | None = Form(default=None),
    roomSizeSqFt: str | None = Form(default=None),
    roomLengthFt: str | None = Form(default=None),
    roomBreadthFt: str | None = Form(default=None),
    targetBudget: str | None = Form(default=None),
    aesthetic: str | None = Form(default=None),
    colorTheme: str | None = Form(default=None),
    qualityProfile: str | None = Form(default=None),
    image: UploadFile | None = File(default=None),
) -> dict:
    content_type = request.headers.get("content-type", "")

    def to_float(value: object, default: float = 0.0) -> float:
        try:
            return float(value or default)
        except (TypeError, ValueError):
            return default

    if "application/json" in content_type:
        body = await request.json()
        room_type = str(body.get("roomType") or "").strip()
        room_size_sq_ft = to_float(body.get("roomSizeSqFt"), 0)
        room_length_ft = to_float(body.get("roomLengthFt"), 0)
        room_breadth_ft = to_float(body.get("roomBreadthFt"), 0)
        target_budget = to_float(body.get("targetBudget", body.get("budget")), 0)
        style_name = str(body.get("aesthetic") or body.get("stylePreference") or "").strip() or "Contemporary"
        color_theme = str(body.get("colorTheme") or "Warm Neutral").strip() or "Warm Neutral"
        quality_profile = str(body.get("qualityProfile") or "fast").strip().lower() or "fast"
        has_uploaded_image = False
    else:
        room_type = str(roomType or "").strip()
        room_size_sq_ft = to_float(roomSizeSqFt, 0)
        room_length_ft = to_float(roomLengthFt, 0)
        room_breadth_ft = to_float(roomBreadthFt, 0)
        target_budget = to_float(targetBudget, 0)
        style_name = str(aesthetic or "").strip() or "Contemporary"
        color_theme = str(colorTheme or "Warm Neutral").strip() or "Warm Neutral"
        quality_profile = str(qualityProfile or "fast").strip().lower() or "fast"
        has_uploaded_image = image is not None

    if quality_profile not in {"fast", "balanced", "quality"}:
        quality_profile = "fast"

    if not room_type:
        raise HTTPException(status_code=400, detail="roomType is required")

    if room_size_sq_ft <= 0 and room_length_ft > 0 and room_breadth_ft > 0:
        room_size_sq_ft = room_length_ft * room_breadth_ft

    # Build prompt for Stable Diffusion
    prompt = build_prompt(room_type, style_name, color_theme, room_size_sq_ft, target_budget)

    init_image_base64: str | None = None
    if image is not None:
        image_bytes = await image.read()
        if image_bytes:
            init_image_base64 = base64.b64encode(image_bytes).decode("utf-8")
            has_uploaded_image = True
            prompt += ", redesign this exact uploaded room photo, keep same room layout and camera perspective"

    async with generation_lock:
        # Call Stable Diffusion to generate image
        try:
            image_base64 = await asyncio.wait_for(
                generate_image(
                    prompt,
                    quality_profile=quality_profile,
                    init_image_base64=init_image_base64,
                ),
                timeout=GENERATION_TIMEOUT_SECONDS,
            )
        except asyncio.TimeoutError:
            raise HTTPException(
                status_code=504,
                detail="Image generation timed out. Please try again with fast profile or simpler style settings.",
            )

        if not image_base64:
            raise HTTPException(status_code=500, detail="Failed to generate image. Please check that Stable Diffusion WebUI is running on localhost:7860")

        normalized_base64 = normalize_image_base64(image_base64)

        # Save the generated image and get the filename
        filename = f"{uuid4().hex[:8]}_design.png"
        filepath = await save_image_to_file(normalized_base64, filename)

        # Calculate budget estimate
        area_factor = room_size_sq_ft * 45
        budget_estimate = max(target_budget + 1200, area_factor + 1800)
        budget_estimate_value: int | float
        budget_estimate_value = int(budget_estimate) if float(budget_estimate).is_integer() else budget_estimate

        return {
            "message": "Design generated successfully",
            "result": {
                "imageData": f"data:image/png;base64,{normalized_base64}",
                "imageUrl": f"/static/generated_images/{filename}",
                "styleName": style_name,
                "colorTheme": color_theme,
                "roomSizeSqFt": int(room_size_sq_ft) if float(room_size_sq_ft).is_integer() else room_size_sq_ft,
                "roomLengthFt": int(room_length_ft) if float(room_length_ft).is_integer() else room_length_ft,
                "roomBreadthFt": int(room_breadth_ft) if float(room_breadth_ft).is_integer() else room_breadth_ft,
                "targetBudget": int(target_budget) if float(target_budget).is_integer() else target_budget,
                "budgetEstimate": budget_estimate_value,
                "budgetExceeded": target_budget > BUDGET_LIMIT,
                "hasUploadedImage": has_uploaded_image,
                "qualityProfile": quality_profile,
            },
        }
                  