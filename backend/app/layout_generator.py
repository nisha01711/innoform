import base64
import math
import os
import re
from dataclasses import dataclass

import svgwrite

CANVAS_SIZE = 700
MARGIN = 40
PLAN_TOP = 72
FONT_FAMILY = "Arial, sans-serif"
SCALE_PX_PER_FT = 24.0
WALL_THICKNESS_PX = 8.0
FURNITURE_CLEARANCE_FT = 0.35
SNAP_THRESHOLD_FT = 0.75


@dataclass
class FurnitureSpec:
    name: str
    width_ft: float
    depth_ft: float
    fill: str
    stroke: str = "#111827"


DEFAULT_FURNITURE = {
    "bed": FurnitureSpec("bed", 6.0, 5.0, "#cfe8ff"),
    "sofa": FurnitureSpec("sofa", 7.0, 3.0, "#ffe2bf"),
    "couch": FurnitureSpec("sofa", 7.0, 3.0, "#ffe2bf"),
    "table": FurnitureSpec("table", 4.0, 4.0, "#d9f6c6"),
    "desk": FurnitureSpec("desk", 5.0, 2.5, "#e7d9ff"),
    "chair": FurnitureSpec("chair", 2.0, 2.0, "#ffeeb8"),
    "wardrobe": FurnitureSpec("wardrobe", 5.0, 2.2, "#ffd7d7"),
    "closet": FurnitureSpec("wardrobe", 5.0, 2.2, "#ffd7d7"),
    "tv": FurnitureSpec("tv", 5.0, 0.8, "#dceaff"),
    "television": FurnitureSpec("tv", 5.0, 0.8, "#dceaff"),
    "rug": FurnitureSpec("rug", 5.0, 3.5, "#edf1f5"),
    "plant": FurnitureSpec("plant", 1.0, 1.0, "#d7f7da"),
    "nightstand": FurnitureSpec("nightstand", 1.8, 1.8, "#ffdede"),
    "vanity": FurnitureSpec("vanity", 4.5, 2.0, "#dfd4ff"),
    "shower": FurnitureSpec("shower", 3.2, 3.2, "#d8f1ff"),
    "sink": FurnitureSpec("sink", 2.0, 1.5, "#c8e2ff"),
    "island": FurnitureSpec("island", 5.0, 3.0, "#fff2c7"),
    "cabinet": FurnitureSpec("cabinet", 6.0, 1.5, "#e6e0ff"),
}


def _clean_prompt(text: str) -> str:
    return (text or "").strip().lower()


def _room_dimensions(room_length_ft: float, room_breadth_ft: float, room_size_sq_ft: float) -> tuple[float, float]:
    if room_length_ft > 0 and room_breadth_ft > 0:
        return room_length_ft, room_breadth_ft

    if room_size_sq_ft > 0:
        side = math.sqrt(room_size_sq_ft)
        return side, side

    return 10.0, 10.0


def _resolve_scale(room_width_ft: float, room_height_ft: float) -> float:
    usable_w = CANVAS_SIZE - (MARGIN * 2)
    usable_h = CANVAS_SIZE - PLAN_TOP - MARGIN
    fit_scale = min(usable_w / room_width_ft, usable_h / room_height_ft)
    return min(SCALE_PX_PER_FT, fit_scale)


def _parse_requested_items(layout_prompt: str) -> list[tuple[str, str]]:
    normalized = _clean_prompt(layout_prompt)
    if not normalized:
        return []

    chunks = [chunk.strip() for chunk in re.split(r"[,;\n]", normalized) if chunk.strip()]
    if not chunks:
        chunks = [normalized]

    requested: list[tuple[str, str]] = []
    keywords = [
        "bed",
        "sofa",
        "couch",
        "table",
        "desk",
        "chair",
        "wardrobe",
        "closet",
        "tv",
        "television",
        "rug",
        "plant",
        "nightstand",
        "vanity",
        "shower",
        "sink",
        "island",
        "cabinet",
    ]

    for chunk in chunks:
        found = next((word for word in keywords if re.search(rf"\\b{re.escape(word)}\\b", chunk)), None)
        if found:
            requested.append((found, chunk))

    return requested


def _default_items_for_room(room_type: str) -> list[tuple[str, str]]:
    room = _clean_prompt(room_type)
    defaults = {
        "living": [("sofa", "against bottom wall"), ("table", "center"), ("tv", "against top wall"), ("rug", "center")],
        "bedroom": [("bed", "against top wall"), ("nightstand", "left side"), ("nightstand", "right side"), ("wardrobe", "against right wall")],
        "kitchen": [("cabinet", "along left wall"), ("cabinet", "along right wall"), ("island", "center")],
        "bathroom": [("vanity", "against top wall"), ("shower", "right side"), ("sink", "left side")],
        "office": [("desk", "against top wall"), ("chair", "in front of desk"), ("cabinet", "against right wall")],
        "dining": [("table", "center"), ("chair", "left side"), ("chair", "right side")],
    }
    return defaults.get(room, [("table", "center")])


def _clamp(value: float, min_v: float, max_v: float) -> float:
    return max(min_v, min(max_v, value))


def _snap_axis(value_ft: float, size_ft: float, room_ft: float) -> float:
    left = 0.0
    center = max(0.0, (room_ft - size_ft) / 2)
    right = max(0.0, room_ft - size_ft)
    anchors = [left, center, right]
    nearest = min(anchors, key=lambda v: abs(value_ft - v))
    if abs(value_ft - nearest) <= SNAP_THRESHOLD_FT:
        return nearest
    return value_ft


def _overlaps(a: tuple[float, float, float, float], b: tuple[float, float, float, float], clearance_ft: float = FURNITURE_CLEARANCE_FT) -> bool:
    ax, ay, aw, ah = a
    bx, by, bw, bh = b
    return not (
        ax + aw + clearance_ft <= bx
        or bx + bw + clearance_ft <= ax
        or ay + ah + clearance_ft <= by
        or by + bh + clearance_ft <= ay
    )


def _find_non_overlapping_position(
    x_ft: float,
    y_ft: float,
    w_ft: float,
    h_ft: float,
    room_w_ft: float,
    room_h_ft: float,
    occupied: list[tuple[float, float, float, float]],
) -> tuple[float, float]:
    x_ft = _clamp(x_ft, 0.0, max(0.0, room_w_ft - w_ft))
    y_ft = _clamp(y_ft, 0.0, max(0.0, room_h_ft - h_ft))
    candidate = (x_ft, y_ft, w_ft, h_ft)
    if not any(_overlaps(candidate, other) for other in occupied):
        return x_ft, y_ft

    # Prefer aligned anchors first.
    x_anchors = [0.0, max(0.0, (room_w_ft - w_ft) / 2), max(0.0, room_w_ft - w_ft)]
    y_anchors = [0.0, max(0.0, (room_h_ft - h_ft) / 2), max(0.0, room_h_ft - h_ft)]

    for sx in x_anchors:
        for sy in y_anchors:
            candidate = (sx, sy, w_ft, h_ft)
            if not any(_overlaps(candidate, other) for other in occupied):
                return sx, sy

    # Grid scan fallback.
    step = 0.25
    y = 0.0
    max_x = max(0.0, room_w_ft - w_ft)
    max_y = max(0.0, room_h_ft - h_ft)
    while y <= max_y + 1e-6:
        x = 0.0
        while x <= max_x + 1e-6:
            candidate = (x, y, w_ft, h_ft)
            if not any(_overlaps(candidate, other) for other in occupied):
                return x, y
            x += step
        y += step

    return x_ft, y_ft


def _draw_door(dwg: svgwrite.Drawing, room_x: float, room_y: float, room_w: float, room_h: float, scale: float) -> None:
    door_w = 3.0 * scale
    hinge_x = room_x + room_w * 0.14
    hinge_y = room_y + room_h
    closed_end_x = hinge_x + door_w
    closed_end_y = hinge_y
    open_end_x = hinge_x
    open_end_y = hinge_y - door_w

    # Opening cut in wall.
    dwg.add(
        dwg.line(
            start=(hinge_x, hinge_y),
            end=(closed_end_x, closed_end_y),
            stroke="#ffffff",
            stroke_width=WALL_THICKNESS_PX + 2,
        )
    )

    # Door panel in open position.
    dwg.add(
        dwg.line(
            start=(hinge_x, hinge_y),
            end=(open_end_x, open_end_y),
            stroke="#111827",
            stroke_width=2,
        )
    )

    # Swing arc.
    arc_d = f"M {closed_end_x} {closed_end_y} A {door_w} {door_w} 0 0 0 {open_end_x} {open_end_y}"
    dwg.add(dwg.path(d=arc_d, fill="none", stroke="#6b7280", stroke_width=1.5))


def _draw_room_shell(
    dwg: svgwrite.Drawing,
    room_x: float,
    room_y: float,
    room_w: float,
    room_h: float,
    room_type: str,
    room_length_ft: float,
    room_breadth_ft: float,
    style_name: str,
    color_theme: str,
) -> tuple[float, float, float, float]:
    # White page background.
    dwg.add(dwg.rect(insert=(0, 0), size=(CANVAS_SIZE, CANVAS_SIZE), fill="#ffffff"))

    # Wall shell: double rectangle look.
    dwg.add(
        dwg.rect(
            insert=(room_x, room_y),
            size=(room_w, room_h),
            fill="#ffffff",
            stroke="#111827",
            stroke_width=WALL_THICKNESS_PX,
        )
    )

    inner_x = room_x + WALL_THICKNESS_PX / 2
    inner_y = room_y + WALL_THICKNESS_PX / 2
    inner_w = room_w - WALL_THICKNESS_PX
    inner_h = room_h - WALL_THICKNESS_PX

    dwg.add(dwg.rect(insert=(inner_x, inner_y), size=(inner_w, inner_h), fill="#ffffff", stroke="none"))

    # Header and dimensions.
    dwg.add(
        dwg.text(
            f"{room_type.title()} floor plan | {style_name} | {color_theme}",
            insert=(room_x, 42),
            fill="#111827",
            font_size=22,
            font_family=FONT_FAMILY,
            font_weight="700",
        )
    )

    # Horizontal dimension.
    dim_y = room_y + room_h + 28
    dwg.add(dwg.line(start=(room_x, dim_y), end=(room_x + room_w, dim_y), stroke="#111827", stroke_width=1))
    dwg.add(dwg.line(start=(room_x, dim_y - 8), end=(room_x, dim_y + 8), stroke="#111827", stroke_width=1))
    dwg.add(dwg.line(start=(room_x + room_w, dim_y - 8), end=(room_x + room_w, dim_y + 8), stroke="#111827", stroke_width=1))
    dwg.add(
        dwg.text(
            f"{room_length_ft:g} ft",
            insert=(room_x + room_w / 2, dim_y - 6),
            text_anchor="middle",
            fill="#111827",
            font_size=14,
            font_family=FONT_FAMILY,
        )
    )

    # Vertical dimension.
    dim_x = room_x - 28
    dwg.add(dwg.line(start=(dim_x, room_y), end=(dim_x, room_y + room_h), stroke="#111827", stroke_width=1))
    dwg.add(dwg.line(start=(dim_x - 8, room_y), end=(dim_x + 8, room_y), stroke="#111827", stroke_width=1))
    dwg.add(dwg.line(start=(dim_x - 8, room_y + room_h), end=(dim_x + 8, room_y + room_h), stroke="#111827", stroke_width=1))
    dwg.add(
        dwg.text(
            f"{room_breadth_ft:g} ft",
            insert=(dim_x - 10, room_y + room_h / 2),
            fill="#111827",
            font_size=14,
            font_family=FONT_FAMILY,
            text_anchor="middle",
            transform=f"rotate(-90 {dim_x - 10} {room_y + room_h / 2})",
        )
    )

    _draw_door(dwg, room_x, room_y, room_w, room_h, scale=room_w / max(room_length_ft, 1.0))
    return inner_x, inner_y, inner_w, inner_h


def _draw_furniture_symbol(
    dwg: svgwrite.Drawing,
    key: str,
    spec: FurnitureSpec,
    x_px: float,
    y_px: float,
    w_px: float,
    h_px: float,
) -> None:
    stroke = "#111827"

    if key == "bed":
        dwg.add(dwg.rect(insert=(x_px, y_px), size=(w_px, h_px), fill=spec.fill, stroke=stroke, stroke_width=2))
        pillow_h = max(8.0, h_px * 0.22)
        gap = max(4.0, w_px * 0.04)
        pillow_w = max(12.0, (w_px - 3 * gap) / 2)
        dwg.add(
            dwg.rect(
                insert=(x_px + gap, y_px + gap),
                size=(pillow_w, pillow_h),
                fill="#ffffff",
                stroke=stroke,
                stroke_width=1,
            )
        )
        dwg.add(
            dwg.rect(
                insert=(x_px + 2 * gap + pillow_w, y_px + gap),
                size=(pillow_w, pillow_h),
                fill="#ffffff",
                stroke=stroke,
                stroke_width=1,
            )
        )
        return

    if key in {"wardrobe", "closet"}:
        dwg.add(dwg.rect(insert=(x_px, y_px), size=(w_px, h_px), fill=spec.fill, stroke=stroke, stroke_width=2))
        # Door split.
        dwg.add(dwg.line(start=(x_px + w_px / 2, y_px), end=(x_px + w_px / 2, y_px + h_px), stroke=stroke, stroke_width=1.2))
        return

    if key == "table":
        dwg.add(dwg.rect(insert=(x_px, y_px), size=(w_px, h_px), fill=spec.fill, stroke=stroke, stroke_width=2))
        inset = max(4.0, min(w_px, h_px) * 0.12)
        dwg.add(
            dwg.rect(
                insert=(x_px + inset, y_px + inset),
                size=(max(6.0, w_px - inset * 2), max(6.0, h_px - inset * 2)),
                fill="none",
                stroke=stroke,
                stroke_width=1,
            )
        )
        return

    if key == "nightstand":
        size = min(w_px, h_px)
        dwg.add(dwg.rect(insert=(x_px, y_px), size=(size, size), fill=spec.fill, stroke=stroke, stroke_width=2))
        return

    # Generic CAD block for all other furniture.
    dwg.add(dwg.rect(insert=(x_px, y_px), size=(w_px, h_px), fill=spec.fill, stroke=stroke, stroke_width=2))


def _normalize_positions(
    room_width_ft: float,
    room_height_ft: float,
    furniture_positions: dict[str, dict],
) -> dict[str, dict]:
    occupied: list[tuple[float, float, float, float]] = []
    normalized: dict[str, dict] = {}

    # Render larger items first for better packing.
    items = []
    for name, raw in furniture_positions.items():
        canonical = name if name in DEFAULT_FURNITURE else name.replace("_2", "")
        spec = DEFAULT_FURNITURE.get(canonical)
        if not spec or not isinstance(raw, dict):
            continue
        w_ft = float(raw.get("w", spec.width_ft))
        h_ft = float(raw.get("h", spec.depth_ft))
        items.append((name, raw, w_ft * h_ft))

    items.sort(key=lambda item: item[2], reverse=True)

    for name, raw, _ in items:
        canonical = name if name in DEFAULT_FURNITURE else name.replace("_2", "")
        spec = DEFAULT_FURNITURE[canonical]
        w_ft = max(0.5, float(raw.get("w", spec.width_ft)))
        h_ft = max(0.5, float(raw.get("h", spec.depth_ft)))

        x_ft = float(raw.get("x", 0.0))
        y_ft = float(raw.get("y", 0.0))

        x_ft = _snap_axis(x_ft, w_ft, room_width_ft)
        y_ft = _snap_axis(y_ft, h_ft, room_height_ft)

        x_ft = _clamp(x_ft, 0.0, max(0.0, room_width_ft - w_ft))
        y_ft = _clamp(y_ft, 0.0, max(0.0, room_height_ft - h_ft))

        x_ft, y_ft = _find_non_overlapping_position(
            x_ft,
            y_ft,
            w_ft,
            h_ft,
            room_width_ft,
            room_height_ft,
            occupied,
        )

        occupied.append((x_ft, y_ft, w_ft, h_ft))
        normalized[name] = {
            "x": round(x_ft, 2),
            "y": round(y_ft, 2),
            "w": round(w_ft, 2),
            "h": round(h_ft, 2),
        }

    return normalized


def initialize_furniture_layout(
    room_length_ft: float,
    room_breadth_ft: float,
    furniture_selection: dict[str, bool],
) -> dict[str, dict]:
    room_width_ft = max(room_length_ft, 1.0)
    room_height_ft = max(room_breadth_ft, 1.0)

    layout: dict[str, dict] = {}

    def add_item(name: str, x: float, y: float) -> None:
        spec = DEFAULT_FURNITURE.get(name)
        if not spec:
            return
        layout[name] = {
            "x": x,
            "y": y,
            "w": spec.width_ft,
            "h": spec.depth_ft,
        }

    # Anchor-based initial placement: walls and center alignment.
    if furniture_selection.get("bed"):
        add_item("bed", max(0.0, (room_width_ft - 6.0) / 2), 0.0)

    if furniture_selection.get("wardrobe"):
        add_item("wardrobe", max(0.0, room_width_ft - 5.0), max(0.0, (room_height_ft - 2.2) / 2))

    if furniture_selection.get("nightstand"):
        if "bed" in layout:
            bed = layout["bed"]
            add_item("nightstand", max(0.0, bed["x"] - 1.8), bed["y"] + bed["h"] * 0.45)
            add_item("nightstand_2", min(max(0.0, room_width_ft - 1.8), bed["x"] + bed["w"]), bed["y"] + bed["h"] * 0.45)
        else:
            add_item("nightstand", 0.0, 0.0)

    if furniture_selection.get("table"):
        add_item("table", max(0.0, (room_width_ft - 4.0) / 2), max(0.0, (room_height_ft - 4.0) / 2))

    if furniture_selection.get("sofa"):
        add_item("sofa", 0.0, max(0.0, room_height_ft - 3.0))

    if furniture_selection.get("tv"):
        add_item("tv", max(0.0, room_width_ft - 5.0), 0.0)

    if furniture_selection.get("chair"):
        add_item("chair", max(0.0, (room_width_ft - 2.0) / 2), max(0.0, room_height_ft - 2.0))

    if furniture_selection.get("desk"):
        add_item("desk", max(0.0, room_width_ft - 5.0), 0.0)

    if furniture_selection.get("rug"):
        add_item("rug", max(0.0, (room_width_ft - 5.0) / 2), max(0.0, (room_height_ft - 3.5) / 2))

    if furniture_selection.get("plant"):
        add_item("plant", max(0.0, room_width_ft - 1.0), max(0.0, room_height_ft - 1.0))

    if furniture_selection.get("cabinet"):
        add_item("cabinet", 0.0, max(0.0, room_height_ft - 1.5))

    if furniture_selection.get("island"):
        add_item("island", max(0.0, (room_width_ft - 5.0) / 2), max(0.0, (room_height_ft - 3.0) / 2))

    return _normalize_positions(room_width_ft, room_height_ft, layout)


def _render_plan(
    room_type: str,
    room_length_ft: float,
    room_breadth_ft: float,
    style_name: str,
    color_theme: str,
    furniture_positions: dict[str, dict],
) -> tuple[str, str, dict]:
    room_length_ft, room_breadth_ft = _room_dimensions(room_length_ft, room_breadth_ft, room_length_ft * room_breadth_ft)
    room_width_ft = max(room_length_ft, 1.0)
    room_height_ft = max(room_breadth_ft, 1.0)

    scale = _resolve_scale(room_width_ft, room_height_ft)
    room_w = room_width_ft * scale
    room_h = room_height_ft * scale
    room_x = (CANVAS_SIZE - room_w) / 2
    room_y = PLAN_TOP

    dwg = svgwrite.Drawing(size=(f"{CANVAS_SIZE}px", f"{CANVAS_SIZE}px"), viewBox=f"0 0 {CANVAS_SIZE} {CANVAS_SIZE}")

    inner_x, inner_y, inner_w, inner_h = _draw_room_shell(
        dwg,
        room_x,
        room_y,
        room_w,
        room_h,
        room_type,
        room_length_ft,
        room_breadth_ft,
        style_name,
        color_theme,
    )

    normalized = _normalize_positions(room_width_ft, room_height_ft, furniture_positions)

    # Draw furniture symbols (no text labels).
    for item_name, pos in normalized.items():
        canonical_name = item_name if item_name in DEFAULT_FURNITURE else item_name.replace("_2", "")
        spec = DEFAULT_FURNITURE.get(canonical_name)
        if not spec:
            continue

        x_px = inner_x + pos["x"] * scale
        y_px = inner_y + pos["y"] * scale
        w_px = pos["w"] * scale
        h_px = pos["h"] * scale

        # Keep inside inner floor area.
        x_px = _clamp(x_px, inner_x, inner_x + inner_w - w_px)
        y_px = _clamp(y_px, inner_y, inner_y + inner_h - h_px)

        _draw_furniture_symbol(dwg, canonical_name, spec, x_px, y_px, w_px, h_px)

    svg_text = dwg.tostring()
    svg_data_url = "data:image/svg+xml;base64," + base64.b64encode(svg_text.encode("utf-8")).decode("utf-8")
    return svg_text, svg_data_url, normalized


def generate_room_layout_svg_from_coordinates(
    room_type: str,
    room_length_ft: float,
    room_breadth_ft: float,
    style_name: str,
    color_theme: str,
    furniture_positions: dict[str, dict] | None = None,
) -> tuple[str, str, dict]:
    return _render_plan(
        room_type=room_type,
        room_length_ft=room_length_ft,
        room_breadth_ft=room_breadth_ft,
        style_name=style_name,
        color_theme=color_theme,
        furniture_positions=furniture_positions or {},
    )


def generate_room_layout_svg(
    room_type: str,
    room_length_ft: float,
    room_breadth_ft: float,
    room_size_sq_ft: float,
    layout_prompt: str,
    style_name: str,
    color_theme: str,
) -> tuple[str, str]:
    room_length_ft, room_breadth_ft = _room_dimensions(room_length_ft, room_breadth_ft, room_size_sq_ft)

    prompt_items = _default_items_for_room(room_type)
    requested_items = _parse_requested_items(layout_prompt)
    if requested_items:
        prompt_items.extend(requested_items)

    counts: dict[str, int] = {}
    selected: dict[str, bool] = {}
    for item_name, _ in prompt_items:
        canonical = item_name if item_name in DEFAULT_FURNITURE else item_name.replace("_2", "")
        if canonical not in DEFAULT_FURNITURE:
            continue
        counts[canonical] = counts.get(canonical, 0) + 1
        selected[canonical] = True

    base_layout = initialize_furniture_layout(room_length_ft, room_breadth_ft, selected)

    # Expand repeated furniture (e.g. two nightstands/chairs from prompt defaults).
    expanded_layout: dict[str, dict] = {}
    for name, position in base_layout.items():
        canonical = name.replace("_2", "")
        if counts.get(canonical, 1) <= 1:
            expanded_layout[canonical] = position
            continue

        # Keep first as canonical and mirror second copy when needed.
        expanded_layout[canonical] = position
        if canonical in {"nightstand", "chair"} and f"{canonical}_2" not in expanded_layout:
            mirrored = dict(position)
            mirrored["x"] = max(0.0, room_length_ft - position["w"] - position["x"])
            expanded_layout[f"{canonical}_2"] = mirrored

    svg_text, svg_data_url, _ = _render_plan(
        room_type=room_type,
        room_length_ft=room_length_ft,
        room_breadth_ft=room_breadth_ft,
        style_name=style_name,
        color_theme=color_theme,
        furniture_positions=expanded_layout,
    )
    return svg_text, svg_data_url


def save_layout_svg_to_file(svg_text: str, filename: str) -> str:
    models_dir = os.path.join(os.path.dirname(__file__), "..", "generated_images")
    os.makedirs(models_dir, exist_ok=True)

    filepath = os.path.join(models_dir, filename)
    with open(filepath, "w", encoding="utf-8") as f:
        f.write(svg_text)

    return filepath
