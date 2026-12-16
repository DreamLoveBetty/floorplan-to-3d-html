#!/usr/bin/env python3
"""
Overlay a square, aspect-ratio-preserving coordinate grid onto a 2D floorplan image
so vision inspection can extract accurate (x, z) coordinates without distortion.
"""

import argparse
import json
import math
import os
import sys
from PIL import Image, ImageDraw, ImageFont


def load_font(size: int) -> ImageFont.ImageFont:
    candidates = [
        "/System/Library/Fonts/Menlo.ttc",
        "/System/Library/Fonts/SFNSMono.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size=size)
            except Exception:
                pass
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def overlay_grid(input_path: str, output_path: str, major_cols: int = 12, unit_label: str = "m") -> dict:
    if major_cols <= 0:
        raise ValueError("--major-cols must be positive")

    src = Image.open(input_path).convert("RGBA")
    img_w, img_h = src.size

    margin = 44
    canvas_w = img_w + margin * 2
    canvas_h = img_h + margin * 2

    # Dark architectural slate frame so coordinate ticks stay high-contrast and never obscure drawing
    canvas = Image.new("RGBA", (canvas_w, canvas_h), (13, 19, 33, 255))
    canvas.paste(src, (margin, margin))

    overlay = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    cell_px = img_w / float(major_cols)
    major_rows_exact = img_h / cell_px
    major_rows = math.ceil(major_rows_exact)

    minor_color = (56, 189, 248, 70)
    major_color = (56, 189, 248, 150)
    emphasis_color = (251, 146, 60, 190)
    border_color = (148, 163, 184, 210)
    tick_text_major = (226, 232, 240, 240)
    tick_text_even = (253, 186, 116, 255)

    # Vertical grid lines (X axis)
    total_half_cols = major_cols * 2
    for step in range(1, total_half_cols):
        x = margin + round(step * 0.5 * cell_px)
        if step % 2 == 1:
            draw.line([(x, margin), (x, margin + img_h)], fill=minor_color, width=1)

    for col in range(0, major_cols + 1):
        x = margin + round(col * cell_px)
        is_even = (col % 2 == 0)
        color = emphasis_color if is_even else major_color
        width = 2 if is_even else 1
        draw.line([(x, margin), (x, margin + img_h)], fill=color, width=width)
        # Margin tick marks
        draw.line([(x, margin - 6), (x, margin)], fill=color, width=width)
        draw.line([(x, margin + img_h), (x, margin + img_h + 6)], fill=color, width=width)

    # Horizontal grid lines (Z axis)
    total_half_rows = math.floor(major_rows_exact * 2)
    for step in range(1, total_half_rows + 1):
        y = margin + round(step * 0.5 * cell_px)
        if y <= margin + img_h and step % 2 == 1:
            draw.line([(margin, y), (margin + img_w, y)], fill=minor_color, width=1)

    for row in range(0, major_rows + 1):
        y = margin + round(row * cell_px)
        if y > margin + img_h:
            # Draw final edge tick at exact bottom if close
            continue
        is_even = (row % 2 == 0)
        color = emphasis_color if is_even else major_color
        width = 2 if is_even else 1
        draw.line([(margin, y), (margin + img_w, y)], fill=color, width=width)
        draw.line([(margin - 6, y), (margin, y)], fill=color, width=width)
        draw.line([(margin + img_w, y), (margin + img_w + 6, y)], fill=color, width=width)

    # Outer border around drawing
    draw.rectangle(
        [(margin, margin), (margin + img_w, margin + img_h)],
        outline=border_color,
        width=2,
    )

    font = load_font(12)
    axis_font = load_font(11)

    # X axis labels along top and bottom margins
    for col in range(0, major_cols + 1):
        x = margin + round(col * cell_px)
        label = str(col)
        color = tick_text_even if (col % 2 == 0) else tick_text_major
        bbox = draw.textbbox((0, 0), label, font=font)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]
        draw.text((x - tw / 2, margin - 12 - th), label, fill=color, font=font)
        draw.text((x - tw / 2, margin + img_h + 10), label, fill=color, font=font)

    # Z axis labels along left and right margins
    for row in range(0, major_rows + 1):
        y = margin + round(row * cell_px)
        if y > margin + img_h + 2:
            continue
        label = str(row)
        color = tick_text_even if (row % 2 == 0) else tick_text_major
        bbox = draw.textbbox((0, 0), label, font=font)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]
        draw.text((margin - 12 - tw, y - th / 2 - 1), label, fill=color, font=font)
        draw.text((margin + img_w + 11, y - th / 2 - 1), label, fill=color, font=font)

    # Corner origin & axis badges
    draw.text((8, 6), f"X→ / Z↓ ({unit_label})", fill=(148, 163, 184, 230), font=axis_font)
    legend = f"1 cell = 1 {unit_label} | orange = 2 {unit_label} | grid = {major_cols} x {major_rows_exact:.2f}"
    lb = draw.textbbox((0, 0), legend, font=axis_font)
    draw.text((canvas_w - (lb[2] - lb[0]) - 10, canvas_h - 18), legend, fill=(148, 163, 184, 220), font=axis_font)

    combined = Image.alpha_composite(canvas, overlay).convert("RGB")
    out_dir = os.path.dirname(os.path.abspath(output_path))
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
    combined.save(output_path, format="PNG")

    return {
        "input": os.path.abspath(input_path),
        "output": os.path.abspath(output_path),
        "widthPx": img_w,
        "heightPx": img_h,
        "gridWidthUnits": round(float(major_cols), 4),
        "gridHeightUnits": round(major_rows_exact, 4),
        "majorCols": major_cols,
        "majorRows": major_rows,
        "pixelsPerUnit": round(cell_px, 4),
        "unitLabel": unit_label,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Overlay a calibrated square coordinate grid onto a floorplan image."
    )
    parser.add_argument("input_image", help="Path to source 2D floorplan image")
    parser.add_argument("output_image", help="Path to write gridded PNG image")
    parser.add_argument("--major-cols", type=int, default=12, help="Number of major grid columns across image width (default: 12)")
    parser.add_argument("--unit-label", default="m", help="Coordinate unit label shown in corner legend (default: m)")
    args = parser.parse_args()

    try:
        summary = overlay_grid(args.input_image, args.output_image, args.major_cols, args.unit_label)
        print(json.dumps(summary, ensure_ascii=False, indent=2))
        return 0
    except Exception as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
