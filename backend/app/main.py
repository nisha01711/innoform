import os
import asyncio
import json
import io
from datetime import datetime, timezone
from uuid import uuid4
import base64

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageDraw
from xml.etree import ElementTree as ET

from app.schemas import LoginRequest, SignupRequest
from app.storage import read_users, save_users
from app.layout_generator import generate_room_layout_svg, generate_room_layout_svg_from_coordinates, initialize_furniture_layout, save_layout_svg_to_file
from app.sd_client import build_layout_description, build_prompt, generate_image, normalize_image_base64, save_image_to_file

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
# In-memory tracking for background generation jobs (job_id -> status/result)
generation_jobs: dict = {}


def svg_to_png_data_url(svg_text: str, output_size: int = 1024) -> str | None:
    if not svg_text:
        return None

    try:
        root = ET.fromstring(svg_text)
        view_box = root.attrib.get("viewBox", "0 0 700 700").split()
        if len(view_box) == 4:
            _, _, vb_width_raw, vb_height_raw = view_box
            source_width = float(vb_width_raw)
            source_height = float(vb_height_raw)
        else:
            source_width = float(root.attrib.get("width", output_size))
            source_height = float(root.attrib.get("height", output_size))

        source_width = max(source_width, 1.0)
        source_height = max(source_height, 1.0)
        scale = min(output_size / source_width, output_size / source_height)

        image = Image.new("RGBA", (output_size, output_size), "white")
        draw = ImageDraw.Draw(image)

        def parse_color(value: str | None, fallback: str = "#000000") -> str:
            candidate = (value or fallback).strip()
            if candidate.lower() == "none":
                return fallback
            return candidate

        def scale_point(x_raw: float, y_raw: float) -> tuple[int, int]:
            x = int(round(x_raw * scale + (output_size - source_width * scale) / 2))
            y = int(round(y_raw * scale + (output_size - source_height * scale) / 2))
            return x, y

        namespace = "{http://www.w3.org/2000/svg}"
        for element in root.iter():
            tag = element.tag.replace(namespace, "")
            if tag == "rect":
                x = float(element.attrib.get("x", element.attrib.get("insert-x", 0)))
                y = float(element.attrib.get("y", element.attrib.get("insert-y", 0)))
                width = float(element.attrib.get("width", 0))
                height = float(element.attrib.get("height", 0))
                x1, y1 = scale_point(x, y)
                x2, y2 = scale_point(x + width, y + height)
                fill = parse_color(element.attrib.get("fill"), "#ffffff")
                stroke = element.attrib.get("stroke")
                stroke_width = max(1, int(round(float(element.attrib.get("stroke-width", 1)) * scale)))
                if fill and fill.lower() != "none":
                    draw.rectangle([x1, y1, x2, y2], fill=fill)
                if stroke:
                    draw.rectangle([x1, y1, x2, y2], outline=stroke, width=stroke_width)
            elif tag == "line":
                x1 = float(element.attrib.get("x1", 0))
                y1 = float(element.attrib.get("y1", 0))
                x2 = float(element.attrib.get("x2", 0))
                y2 = float(element.attrib.get("y2", 0))
                stroke = parse_color(element.attrib.get("stroke"), "#111827")
                stroke_width = max(1, int(round(float(element.attrib.get("stroke-width", 1)) * scale)))
                draw.line([scale_point(x1, y1), scale_point(x2, y2)], fill=stroke, width=stroke_width)

        out = io.BytesIO()
        image.convert("RGB").save(out, format="PNG", optimize=True)
        png_bytes = out.getvalue()
        if not png_bytes:
            return None
        return f"data:image/png;base64,{base64.b64encode(png_bytes).decode('utf-8')}"
    except Exception as exc:
        print(f"Warning: Failed to rasterize SVG for SD init image: {exc}")
        return None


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
    furniture_layout: str | None = Form(default=None),
    layoutPrompt: str | None = Form(default=None),
    renderRealistic: str | None = Form(default=None),
    qualityProfile: str | None = Form(default=None),
    image: UploadFile | None = File(default=None),
) -> dict:
    content_type = request.headers.get("content-type", "")

    def to_float(value: object, default: float = 0.0) -> float:
        try:
            return float(value or default)
        except (TypeError, ValueError):
            return default

    def parse_furniture_layout(value: object) -> dict[str, str]:
        if isinstance(value, dict):
            parsed: dict[str, str] = {}
            for key, placement in value.items():
                k = str(key or "").strip().lower()
                v = str(placement or "").strip()
                if k and v:
                    parsed[k] = v
            return parsed

        if isinstance(value, str) and value.strip():
            try:
                loaded = json.loads(value)
                if isinstance(loaded, dict):
                    return parse_furniture_layout(loaded)
            except json.JSONDecodeError:
                return {}

        return {}

    if "application/json" in content_type:
        body = await request.json()
        room_type = str(body.get("roomType") or "").strip()
        room_size_sq_ft = to_float(body.get("roomSizeSqFt"), 0)
        room_length_ft = to_float(body.get("roomLengthFt"), 0)
        room_breadth_ft = to_float(body.get("roomBreadthFt"), 0)
        target_budget = to_float(body.get("targetBudget", body.get("budget")), 0)
        style_name = str(body.get("aesthetic") or body.get("stylePreference") or "").strip() or "Contemporary"
        color_theme = str(body.get("colorTheme") or "Warm Neutral").strip() or "Warm Neutral"
        furniture_layout_dict = parse_furniture_layout(body.get("furniture_layout") or body.get("furnitureLayout"))
        layout_prompt = str(body.get("layoutPrompt") or body.get("furniturePrompt") or "").strip()
        render_realistic = bool(body.get("renderRealistic") or body.get("render_realism"))
        quality_profile = str(body.get("qualityProfile") or "fast").strip().lower() or "fast"
        if render_realistic and quality_profile != "quality":
            quality_profile = "quality"
        has_uploaded_image = False
    else:
        room_type = str(roomType or "").strip()
        room_size_sq_ft = to_float(roomSizeSqFt, 0)
        room_length_ft = to_float(roomLengthFt, 0)
        room_breadth_ft = to_float(roomBreadthFt, 0)
        target_budget = to_float(targetBudget, 0)
        style_name = str(aesthetic or "").strip() or "Contemporary"
        color_theme = str(colorTheme or "Warm Neutral").strip() or "Warm Neutral"
        furniture_layout_dict = parse_furniture_layout(furniture_layout)
        layout_prompt = str(layoutPrompt or "").strip()
        render_realistic = str(renderRealistic or "").strip().lower() in {"1", "true", "yes", "on"}
        quality_profile = str(qualityProfile or "fast").strip().lower() or "fast"
        has_uploaded_image = image is not None

    if quality_profile not in {"fast", "balanced", "quality"}:
        quality_profile = "fast"

    if not room_type:
        raise HTTPException(status_code=400, detail="roomType is required")

    if room_size_sq_ft <= 0 and room_length_ft > 0 and room_breadth_ft > 0:
        room_size_sq_ft = room_length_ft * room_breadth_ft

    layout_description = build_layout_description(furniture_layout_dict)
    if not layout_prompt:
        layout_prompt = layout_description

    # Generate 2D CAD-style sketch first.
    sketch_svg, sketch_data_url = generate_room_layout_svg(
        room_type=room_type,
        room_length_ft=room_length_ft,
        room_breadth_ft=room_breadth_ft,
        room_size_sq_ft=room_size_sq_ft,
        layout_prompt=layout_prompt,
        style_name=style_name,
        color_theme=color_theme,
    )
    sketch_filename = f"{uuid4().hex[:8]}_layout.svg"
    sketch_filepath = save_layout_svg_to_file(sketch_svg, sketch_filename)

    # Build prompt for Stable Diffusion only when realistic rendering is requested.
    prompt = build_prompt(
        room_type,
        style_name,
        color_theme,
        room_size_sq_ft,
        target_budget,
        furniture_layout=furniture_layout_dict,
        layout_prompt=layout_prompt,
    )

    init_image_base64: str | None = None
    if image is not None:
        image_bytes = await image.read()
        if image_bytes:
            init_image_base64 = base64.b64encode(image_bytes).decode("utf-8")
            has_uploaded_image = True
            render_realistic = True
            prompt += ", redesign this exact uploaded room photo, keep same room layout and camera perspective"

    image_base64: str | None = None
    filename: str | None = None
    if render_realistic:
        async with generation_lock:
            # Call Stable Diffusion to generate the realistic image.
            try:
                image_base64 = await asyncio.wait_for(
                    generate_image(
                        prompt,
                        quality_profile=quality_profile,
                        init_image_base64=init_image_base64,
                        denoising_strength=0.45,
                    ),
                    timeout=GENERATION_TIMEOUT_SECONDS,
                )
            except asyncio.TimeoutError:
                raise HTTPException(
                    status_code=504,
                    detail="Image generation timed out. Please try again with simpler layout settings.",
                )

            if image_base64:
                filename = f"{uuid4().hex[:8]}_design.png"
                try:
                    await save_image_to_file(image_base64, filename)
                except Exception as e:
                    print(f"Warning: Failed to save image to file: {str(e)}")
                    # Continue anyway - we still have the base64 to return as data URL

    image_saved = bool(filename)
    local_image_path = os.path.join("generated_images", filename) if filename else None

    # Calculate budget estimate
    area_factor = room_size_sq_ft * 45
    budget_estimate = max(target_budget + 1200, area_factor + 1800)
    budget_estimate_value: int | float
    budget_estimate_value = int(budget_estimate) if float(budget_estimate).is_integer() else budget_estimate

    return {
        "message": "Design generated successfully",
        "result": {
            "sketchSvg": sketch_svg,
            "sketchDataUrl": sketch_data_url,
            "sketchUrl": f"/static/generated_images/{sketch_filename}",
            "imageData": f"data:image/png;base64,{normalize_image_base64(image_base64)}" if image_base64 else None,
            "imageUrl": f"/static/generated_images/{filename}" if filename else None,
            "imageSaved": image_saved,
            "imageLocalPath": local_image_path,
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
            "furnitureLayout": furniture_layout_dict,
            "layoutDescription": layout_description,
            "layoutPrompt": layout_prompt,
            "renderRealistic": render_realistic,
        },
    }

@app.post("/api/ai/layout/initialize")
async def initialize_layout(request: Request) -> dict:
    """
    Step 1-2: Furniture Selection + Auto Layout Generation
    
    Request:
    {
        "roomType": "bedroom",
        "roomLengthFt": 12,
        "roomBreadthFt": 14,
        "furnitureSelection": {
            "bed": true,
            "table": true, 
            "wardrobe": true,
            "nightstand": true
        },
        "aesthetic": "modern",
        "colorTheme": "warm neutral"
    }
    
    Response: Initial layout with coordinates + SVG sketch
    """
    content_type = request.headers.get("content-type", "")
    
    if "application/json" not in content_type:
        raise HTTPException(status_code=400, detail="Content-Type must be application/json")
    
    body = await request.json()
    room_type = str(body.get("roomType") or "bedroom").strip()
    room_length_ft = float(body.get("roomLengthFt") or 10)
    room_breadth_ft = float(body.get("roomBreadthFt") or 10)
    furniture_selection = body.get("furnitureSelection") or {}
    aesthetic = str(body.get("aesthetic") or "modern").strip() or "Modern"
    color_theme = str(body.get("colorTheme") or "Warm Neutral").strip() or "Warm Neutral"
    
    # Initialize furniture layout with coordinates
    furniture_coordinates = initialize_furniture_layout(room_length_ft, room_breadth_ft, furniture_selection)
    
    # Generate SVG layout from coordinates
    sketch_svg, sketch_data_url, final_positions = generate_room_layout_svg_from_coordinates(
        room_type=room_type,
        room_length_ft=room_length_ft,
        room_breadth_ft=room_breadth_ft,
        style_name=aesthetic,
        color_theme=color_theme,
        furniture_positions=furniture_coordinates,
    )
    
    # Save SVG file
    sketch_filename = f"{uuid4().hex[:8]}_layout.svg"
    sketch_filepath = save_layout_svg_to_file(sketch_svg, sketch_filename)
    
    return {
        "message": "Layout initialized successfully",
        "result": {
            "sketchSvg": sketch_svg,
            "sketchDataUrl": sketch_data_url,
            "sketchUrl": f"/static/generated_images/{sketch_filename}",
            "furnitureLayout": furniture_coordinates,
            "initialPositions": final_positions,
            "roomType": room_type,
            "roomLengthFt": room_length_ft,
            "roomBreadthFt": room_breadth_ft,
            "styleName": aesthetic,
            "colorTheme": color_theme,
        },
    }


@app.post("/api/ai/layout/render-sketch")
async def render_sketch_from_layout(request: Request) -> dict:
    """
    Step 3: Re-render SVG sketch from modified furniture coordinates
    
    Request:
    {
        "roomType": "bedroom",
        "roomLengthFt": 12,
        "roomBreadthFt": 14,
        "aesthetic": "modern",
        "colorTheme": "warm neutral",
        "furnitureLayout": {
            "bed": {"x": 1, "y": 2, "w": 5, "h": 3},
            "table": {"x": 7, "y": 4, "w": 2, "h": 2}
        }
    }
    
    Response: Updated SVG sketch as data URL + SVG string
    """
    content_type = request.headers.get("content-type", "")
    
    if "application/json" not in content_type:
        raise HTTPException(status_code=400, detail="Content-Type must be application/json")
    
    body = await request.json()
    room_type = str(body.get("roomType") or "bedroom").strip()
    room_length_ft = float(body.get("roomLengthFt") or 10)
    room_breadth_ft = float(body.get("roomBreadthFt") or 10)
    aesthetic = str(body.get("aesthetic") or "modern").strip() or "Modern"
    color_theme = str(body.get("colorTheme") or "Warm Neutral").strip() or "Warm Neutral"
    furniture_layout = body.get("furnitureLayout") or {}
    
    # Regenerate SVG layout from modified coordinates
    sketch_svg, sketch_data_url, final_positions = generate_room_layout_svg_from_coordinates(
        room_type=room_type,
        room_length_ft=room_length_ft,
        room_breadth_ft=room_breadth_ft,
        style_name=aesthetic,
        color_theme=color_theme,
        furniture_positions=furniture_layout,
    )
    
    return {
        "message": "Sketch rendered successfully",
        "result": {
            "sketchSvg": sketch_svg,
            "sketchDataUrl": sketch_data_url,
            "finalPositions": final_positions,
        },
    }


@app.post("/api/ai/layout/generate-image")
async def generate_from_layout(request: Request) -> dict:
    """
    Step 5-6: Finalize Layout + Generate Realistic Image
    
    Request:
    {
        "roomType": "bedroom",
        "roomLengthFt": 12,
        "roomBreadthFt": 14,
        "furnitureLayout": {
            "bed": {"x": 2, "y": 1, "w": 6, "h": 5},
            "table": {"x": 9, "y": 5, "w": 4, "h": 4}
        },
        "aesthetic": "modern",
        "colorTheme": "warm neutral",
        "targetBudget": 15000,
        "qualityProfile": "balanced",
        "renderRealistic": true
    }
    
    Response: Final 2D layout + realistic image
    """
    content_type = request.headers.get("content-type", "")
    
    if "application/json" not in content_type:
        raise HTTPException(status_code=400, detail="Content-Type must be application/json")
    
    body = await request.json()
    room_type = str(body.get("roomType") or "bedroom").strip()
    room_length_ft = float(body.get("roomLengthFt") or 10)
    room_breadth_ft = float(body.get("roomBreadthFt") or 10)
    furniture_layout = body.get("furnitureLayout") or {}
    aesthetic = str(body.get("aesthetic") or "modern").strip() or "Modern"
    color_theme = str(body.get("colorTheme") or "Warm Neutral").strip() or "Warm Neutral"
    target_budget = float(body.get("targetBudget") or 0)
    quality_profile = str(body.get("qualityProfile") or "balanced").strip().lower() or "balanced"
    render_realistic = bool(body.get("renderRealistic"))
    
    if quality_profile not in {"fast", "balanced", "quality"}:
        quality_profile = "balanced"
    if render_realistic and quality_profile != "quality":
        quality_profile = "quality"
    
    # Generate SVG layout from adjusted coordinates
    sketch_svg, sketch_data_url, final_positions = generate_room_layout_svg_from_coordinates(
        room_type=room_type,
        room_length_ft=room_length_ft,
        room_breadth_ft=room_breadth_ft,
        style_name=aesthetic,
        color_theme=color_theme,
        furniture_positions=furniture_layout,
    )
    
    # Save SVG file
    sketch_filename = f"{uuid4().hex[:8]}_layout.svg"
    sketch_filepath = save_layout_svg_to_file(sketch_svg, sketch_filename)
    
    # Convert layout to natural language description for SD prompt
    layout_description_parts: list[str] = []
    for item, coords in furniture_layout.items():
        if isinstance(coords, dict):
            x = float(coords.get("x", 0))
            y = float(coords.get("y", 0))
            # Simple directional hint based on coordinates
            if x < room_length_ft / 3:
                side = "left side"
            elif x > room_length_ft * 2 / 3:
                side = "right side"
            else:
                side = "center"
            
            if y < room_breadth_ft / 3:
                pos = f"{side}, near top wall"
            elif y > room_breadth_ft * 2 / 3:
                pos = f"{side}, near bottom wall"
            else:
                pos = side
            
            layout_description_parts.append(f"{item} placed {pos}")
    
    layout_description = ", ".join(layout_description_parts) if layout_description_parts else "clean functional layout"
    
    # Build prompt for Stable Diffusion
    prompt = build_prompt(
        room_type,
        aesthetic,
        color_theme,
        room_length_ft * room_breadth_ft,
        target_budget,
        layout_prompt=layout_description,
    )
    if render_realistic:
        prompt += (
            ", clean architectural visualization, coherent room geometry, correct perspective, "
            "realistic materials, natural lighting, no collage, no cut-off furniture, no warped edges"
        )
    
    image_base64: str | None = None
    filename: str | None = None
    init_image_base64: str | None = None

    # Quick preview PNG (low-res) to return immediately to the client while
    # the heavy Stable Diffusion generation runs in background.
    preview_png_data_url = svg_to_png_data_url(sketch_svg, output_size=512)

    if render_realistic:
        init_image_base64 = svg_to_png_data_url(sketch_svg)
        if init_image_base64:
            prompt += (
                ", STRICT: Must preserve EXACT furniture positions and room layout from reference image, "
                "wall placement and doors must match, furniture must be positioned exactly as shown, "
                "do not rearrange any objects, maintain the complete layout structure"
            )

        # Start background generation task and return preview + job id immediately.
        job_id = uuid4().hex

        async def _background_generate(job_identifier: str):
            generation_jobs[job_identifier] = {"status": "running"}
            try:
                async with generation_lock:
                    try:
                        img_b64 = await asyncio.wait_for(
                            generate_image(
                                prompt,
                                quality_profile=quality_profile,
                                init_image_base64=init_image_base64,
                                denoising_strength=0.20,
                                layout_mode=True,
                            ),
                            timeout=GENERATION_TIMEOUT_SECONDS,
                        )
                    except asyncio.TimeoutError:
                        generation_jobs[job_identifier] = {"status": "failed", "error": "timeout"}
                        return

                if img_b64:
                    out_filename = f"{uuid4().hex[:8]}_design.png"
                    try:
                        await save_image_to_file(img_b64, out_filename)
                        generation_jobs[job_identifier] = {
                            "status": "completed",
                            "imageUrl": f"/static/generated_images/{out_filename}",
                            "imageLocalPath": os.path.join("generated_images", out_filename),
                        }
                    except Exception as e:
                        generation_jobs[job_identifier] = {"status": "failed", "error": str(e)}
                else:
                    generation_jobs[job_identifier] = {"status": "failed", "error": "no image returned"}
            except Exception as e:
                generation_jobs[job_identifier] = {"status": "failed", "error": str(e)}

        # schedule background task
        asyncio.create_task(_background_generate(job_id))

        return {
            "message": "Generation started (background).",
            "result": {
                "sketchSvg": sketch_svg,
                "sketchDataUrl": sketch_data_url,
                "sketchUrl": f"/static/generated_images/{sketch_filename}",
                "furnitureLayout": final_positions,
                "layoutDescription": layout_description,
                "roomType": room_type,
                "roomLengthFt": room_length_ft,
                "roomBreadthFt": room_breadth_ft,
                "styleName": aesthetic,
                "colorTheme": color_theme,
                "targetBudget": int(target_budget) if float(target_budget).is_integer() else target_budget,
                "budgetEstimate": budget_estimate_value,
                "budgetExceeded": target_budget > BUDGET_LIMIT,
                "qualityProfile": quality_profile,
                "renderRealistic": render_realistic,
                "previewImageData": preview_png_data_url,
                "generationJobId": job_id,
            },
        }

    image_saved = bool(filename)
    local_image_path = os.path.join("generated_images", filename) if filename else None
    
    # Calculate budget estimate
    area_factor = (room_length_ft * room_breadth_ft) * 45
    budget_estimate = max(target_budget + 1200, area_factor + 1800)
    budget_estimate_value: int | float = int(budget_estimate) if float(budget_estimate).is_integer() else budget_estimate
    
    return {
        "message": "Design generated successfully",
        "result": {
            "sketchSvg": sketch_svg,
            "sketchDataUrl": sketch_data_url,
            "sketchUrl": f"/static/generated_images/{sketch_filename}",
            "imageData": f"data:image/png;base64,{normalize_image_base64(image_base64)}" if image_base64 else None,
            "imageUrl": f"/static/generated_images/{filename}" if filename else None,
            "imageSaved": image_saved,
            "imageLocalPath": local_image_path,
            "furnitureLayout": final_positions,
            "layoutDescription": layout_description,
            "roomType": room_type,
            "roomLengthFt": room_length_ft,
            "roomBreadthFt": room_breadth_ft,
            "styleName": aesthetic,
            "colorTheme": color_theme,
            "targetBudget": int(target_budget) if float(target_budget).is_integer() else target_budget,
            "budgetEstimate": budget_estimate_value,
            "budgetExceeded": target_budget > BUDGET_LIMIT,
            "qualityProfile": quality_profile,
            "renderRealistic": render_realistic,
        },
    }


@app.post("/api/ai/layout/render-2d-image")
async def render_2d_image_from_layout(request: Request) -> dict:
    """
    Step 5: Render 2D interior design image from layout sketch
    
    Request:
    {
        "roomType": "bedroom",
        "roomLengthFt": 12,
        "roomBreadthFt": 14,
        "furnitureLayout": {...},
        "aesthetic": "modern",
        "colorTheme": "warm neutral",
        "sketchSvg": "<svg>...</svg>"
    }
    
    Response: 2D rendered interior design image with correct furniture placement
    """
    content_type = request.headers.get("content-type", "")
    
    if "application/json" not in content_type:
        raise HTTPException(status_code=400, detail="Content-Type must be application/json")
    
    body = await request.json()
    room_type = str(body.get("roomType") or "bedroom").strip()
    room_length_ft = float(body.get("roomLengthFt") or 10)
    room_breadth_ft = float(body.get("roomBreadthFt") or 10)
    furniture_layout = body.get("furnitureLayout") or {}
    aesthetic = str(body.get("aesthetic") or "modern").strip() or "Modern"
    color_theme = str(body.get("colorTheme") or "Warm Neutral").strip() or "Warm Neutral"
    sketch_svg = str(body.get("sketchSvg") or "").strip()
    
    if not sketch_svg:
        # Generate sketch if not provided
        sketch_svg, _, _ = generate_room_layout_svg_from_coordinates(
            room_type=room_type,
            room_length_ft=room_length_ft,
            room_breadth_ft=room_breadth_ft,
            style_name=aesthetic,
            color_theme=color_theme,
            furniture_positions=furniture_layout,
        )
    
    # Convert SVG to PNG for img2img
    init_image_base64 = svg_to_png_data_url(sketch_svg, output_size=768)
    
    if not init_image_base64:
        raise HTTPException(status_code=500, detail="Failed to convert sketch to image.")
    
    # Build 2D render prompt
    room_descriptors = {
        "living": "living room",
        "bedroom": "bedroom",
        "kitchen": "kitchen",
        "bathroom": "bathroom",
        "office": "home office",
    }
    room_desc = room_descriptors.get(room_type.lower(), f"{room_type} room")
    
    furniture_names = ", ".join(furniture_layout.keys()) if furniture_layout else "standard furniture"
    
    prompt = (
        f"{aesthetic} style {room_desc} interior design, {color_theme} color theme, "
        f"shows {furniture_names}, "
        "clean well-lit architectural interior, furniture arrangement preserved, "
        "realistic materials and lighting, professional interior design photo, "
        "4K architectural visualization, sharp focus"
    )
    
    negative_prompt = (
        "blurry, distorted, low quality, deformed, bad proportions, watermark, text, "
        "rearranged furniture, furniture moved, layout changed"
    )
    
    image_base64: str | None = None
    filename: str | None = None
    
    try:
        async with generation_lock:
            try:
                image_base64 = await asyncio.wait_for(
                    generate_image(
                        prompt,
                        negative_prompt=negative_prompt,
                        quality_profile="balanced",
                        init_image_base64=init_image_base64,
                        denoising_strength=0.35,  # Medium denoising for 2D render
                        layout_mode=True,
                    ),
                    timeout=GENERATION_TIMEOUT_SECONDS,
                )
            except asyncio.TimeoutError:
                raise HTTPException(
                    status_code=504,
                    detail="2D image generation timed out. Please try again.",
                )
        
        if image_base64:
            filename = f"{uuid4().hex[:8]}_render_2d.png"
            try:
                await save_image_to_file(image_base64, filename)
            except Exception as e:
                print(f"Warning: Failed to save 2D render to file: {str(e)}")
    
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to generate 2D image: {str(e)}",
        )
    
    return {
        "message": "2D image rendered successfully",
        "result": {
            "imageData": f"data:image/png;base64,{normalize_image_base64(image_base64)}" if image_base64 else None,
            "imageUrl": f"/static/generated_images/{filename}" if filename else None,
            "imageSaved": bool(filename),
        },
    }


@app.get("/api/ai/layout/generation-status")
async def generation_status(job_id: str) -> dict:
    """Query background generation job status.

    Returns: { status: 'running'|'completed'|'failed'|'unknown', imageUrl?, error? }
    """
    if not job_id:
        raise HTTPException(status_code=400, detail="job_id is required")
    return generation_jobs.get(job_id, {"status": "unknown"})