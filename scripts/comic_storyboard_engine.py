#!/usr/bin/env python3
"""
Autonomous Comic Storyboard Engine (BlunderLab Studio)
Derived from:
- manhua-comic-studio (Automatic panel layouts & speech bubble composition)
- mangstoon_ai (Storyline-to-panel narrative pacing)
- oniichan-ai (Strict character design & visual DNA continuity)
- lemo-opuscar (Code-driven animated comic panel staging)

Takes screenplay scene beats and composites a multi-panel graphic novel / comic page
featuring our engine's exact 3D cel-shaded StikMan character rig.
"""

import os
import sys
import json
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps

WORKSPACE = Path(__file__).resolve().parent.parent

# Color Palette (Classic 20th-Century Graphic Novel / Vintage Newsprint)
COLOR_BG = (248, 244, 233)           # Aged off-white paper
COLOR_BORDER = (20, 20, 25)          # Deep black ink
COLOR_CAPTION_BG = (254, 243, 199)   # Warm vintage yellow caption box
COLOR_CAPTION_BORDER = (217, 119, 6) # Amber border
COLOR_CAPTION_TEXT = (25, 25, 25)
COLOR_BUBBLE_BG = (255, 255, 255)    # Clean white speech balloon
COLOR_BUBBLE_TEXT = (15, 15, 20)
COLOR_SFX_RED = (220, 38, 38)
COLOR_SFX_YELLOW = (245, 158, 11)

def get_font(size: int, bold: bool = False, impact: bool = False):
    font_paths = []
    if impact:
        font_paths = ["C:/Windows/Fonts/impact.ttf", "impact.ttf"]
    elif bold:
        font_paths = ["C:/Windows/Fonts/comicbd.ttf", "C:/Windows/Fonts/arialbd.ttf", "arialbd.ttf"]
    else:
        font_paths = ["C:/Windows/Fonts/comic.ttf", "C:/Windows/Fonts/arial.ttf", "arial.ttf"]
        
    for p in font_paths:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()

def draw_speech_bubble(draw: ImageDraw.ImageDraw, box: tuple, text: str, tail_pos: tuple, font: ImageFont.FreeTypeFont):
    """Draws a crisp comic speech balloon with outline, drop shadow, and pointer tail."""
    bx0, by0, bx1, by1 = box
    r = 16 # corner radius
    
    # Shadow
    shadow_offset = 4
    draw.rounded_rectangle([bx0 + shadow_offset, by0 + shadow_offset, bx1 + shadow_offset, by1 + shadow_offset], radius=r, fill=(0, 0, 0, 40))
    
    # Bubble body
    draw.rounded_rectangle([bx0, by0, bx1, by1], radius=r, fill=COLOR_BUBBLE_BG, outline=COLOR_BORDER, width=4)
    
    # Pointer tail
    tx, ty = tail_pos
    base_x1 = max(bx0 + 20, min(bx1 - 30, (bx0 + bx1) // 2 - 12))
    base_x2 = base_x1 + 24
    base_y = by1 if ty > by1 else by0
    
    tail_polygon = [(base_x1, base_y - 2 if ty > by1 else base_y + 2), (tx, ty), (base_x2, base_y - 2 if ty > by1 else base_y + 2)]
    draw.polygon(tail_polygon, fill=COLOR_BUBBLE_BG, outline=COLOR_BORDER)
    # Patch overlapping outline between bubble and tail base
    draw.line([(base_x1 + 2, base_y), (base_x2 - 2, base_y)], fill=COLOR_BUBBLE_BG, width=5)
    
    # Text
    draw_wrapped_text(draw, (bx0 + 12, by0 + 10, bx1 - 12, by1 - 10), text, font, COLOR_BUBBLE_TEXT, align="center")

def draw_caption_box(draw: ImageDraw.ImageDraw, box: tuple, header: str, text: str, font_head: ImageFont.FreeTypeFont, font_body: ImageFont.FreeTypeFont):
    """Draws an authentic comic narration caption banner in yellow/gold."""
    x0, y0, x1, y1 = box
    draw.rectangle([x0, y0, x1, y1], fill=COLOR_CAPTION_BG, outline=COLOR_BORDER, width=3)
    
    # Header badge
    if header:
        hw, hh = 120, 22
        draw.rectangle([x0, y0, x0 + hw, y0 + hh], fill=COLOR_CAPTION_BORDER)
        draw.text((x0 + 8, y0 + 3), header.upper(), fill=(255, 255, 255), font=font_head)
        body_y0 = y0 + hh + 6
    else:
        body_y0 = y0 + 6
        
    draw_wrapped_text(draw, (x0 + 8, body_y0, x1 - 8, y1 - 4), text, font_body, COLOR_CAPTION_TEXT, align="left")

def draw_sfx(draw: ImageDraw.ImageDraw, pos: tuple, text: str, font: ImageFont.FreeTypeFont):
    """Draws bold onomatopoeia comic sound effect lettering with double outline."""
    x, y = pos
    # Black shadow/outline
    for dx in range(-4, 5):
        for dy in range(-4, 5):
            draw.text((x + dx, y + dy), text, font=font, fill=COLOR_BORDER)
    # Bright fill
    draw.text((x, y), text, font=font, fill=COLOR_SFX_YELLOW)

def draw_wrapped_text(draw: ImageDraw.ImageDraw, box: tuple, text: str, font: ImageFont.FreeTypeFont, fill: tuple, align: str = "left"):
    bx0, by0, bx1, by1 = box
    max_w = bx1 - bx0
    words = text.split()
    lines = []
    cur_line = []
    
    for w in words:
        test = " ".join(cur_line + [w])
        bbox = draw.textbbox((0, 0), test, font=font)
        if (bbox[2] - bbox[0]) <= max_w:
            cur_line.append(w)
        else:
            if cur_line:
                lines.append(" ".join(cur_line))
            cur_line = [w]
    if cur_line:
        lines.append(" ".join(cur_line))
        
    line_h = font.size + 4
    total_h = len(lines) * line_h
    start_y = by0 + max(0, (by1 - by0 - total_h) // 2)
    
    for i, line in enumerate(lines):
        bbox = draw.textbbox((0, 0), line, font=font)
        lw = bbox[2] - bbox[0]
        if align == "center":
            lx = bx0 + (max_w - lw) // 2
        else:
            lx = bx0
        draw.text((lx, start_y + i * line_h), line, fill=fill, font=font)

def create_comic_storyboard(screenplay_path: str, output_image_path: str):
    """Composites the multi-panel comic storyboard using our engine's character renders."""
    with open(screenplay_path, "r", encoding="utf-8") as f:
        story = json.load(f)
        
    title = story.get("title", "Autonomous 3D Cartoon Short")
    scenes = story.get("scenes", [])
    
    # 8-panel structured grid (2 columns x 4 rows)
    # Page size: 2400 x 3300 (standard 3:4 comic book ratio)
    PAGE_W = 2400
    PAGE_H = 3300
    
    page = Image.new("RGB", (PAGE_W, PAGE_H), COLOR_BG)
    draw = ImageDraw.Draw(page)
    
    # 1. Master Header Banner
    header_h = 180
    draw.rectangle([50, 40, PAGE_W - 50, header_h], fill=(30, 41, 59), outline=COLOR_BORDER, width=6)
    
    font_title = get_font(56, bold=True, impact=True)
    font_sub = get_font(26, bold=True)
    font_panel_head = get_font(18, bold=True)
    font_body = get_font(22, bold=False)
    font_bubble = get_font(24, bold=True)
    font_sfx = get_font(68, bold=True, impact=True)
    
    # Title Text
    t_text = f"BLUNDERLAB STUDIOS  ★  {title.upper()}"
    t_bbox = draw.textbbox((0, 0), t_text, font=font_title)
    draw.text(((PAGE_W - (t_bbox[2] - t_bbox[0])) // 2, 58), t_text, fill=(245, 158, 11), font=font_title)
    
    sub_text = "ORIGINAL 3D ENGINE CHARACTER RIG  •  AES-2.0 HYBRID TOON STAGING  •  EPISODE STORYBOARD"
    s_bbox = draw.textbbox((0, 0), sub_text, font=font_sub)
    draw.text(((PAGE_W - (s_bbox[2] - s_bbox[0])) // 2, 130), sub_text, fill=(241, 245, 249), font=font_sub)
    
    # 2. Panel Grid Coordinates (2 columns x 4 rows = 8 panels)
    grid_top = 210
    grid_left = 50
    grid_right = PAGE_W - 50
    grid_bottom = PAGE_H - 60
    
    cols = 2
    rows = 4
    gutter_x = 35
    gutter_y = 35
    
    panel_w = (grid_right - grid_left - (cols - 1) * gutter_x) // cols
    panel_h = (grid_bottom - grid_top - (rows - 1) * gutter_y) // rows
    
    panel_defs = []
    for idx, sc in enumerate(scenes):
        num = idx + 1
        sc_id = sc.get("id", f"scene_{num}")
        filename = f"{sc_id}.png" if sc_id.startswith(f"scene_{num}") else f"scene_{num}_{sc_id}.png"
        panel_defs.append({
            "num": num,
            "header": sc.get("title", f"SCENE {num}").upper(),
            "caption": sc.get("narrationLine", ""),
            "dialogue": sc.get("spokenLine", ""),
            "tail_dir": "left" if (num % 2 == 1) else "right",
            "sfx": sc.get("sfx", ""),
            "sfx_loc": sc.get("sfx_loc", "top_right"),
            "render_preview": filename
        })
    
    inspect_dir = WORKSPACE / "out" / "inspect"
    
    for idx, pdef in enumerate(panel_defs):
        r = idx // cols
        c = idx % cols
        px0 = grid_left + c * (panel_w + gutter_x)
        py0 = grid_top + r * (panel_h + gutter_y)
        px1 = px0 + panel_w
        py1 = py0 + panel_h
        
        # Panel Background
        draw.rectangle([px0, py0, px1, py1], fill=(230, 225, 215), outline=COLOR_BORDER, width=6)
        
        # Load 3D Engine Character Render Preview
        img_name = pdef.get("render_preview", "")
        img_p = inspect_dir / img_name
        if img_p.exists():
            try:
                frame_img = Image.open(img_p)
                # Crop center 1:1 or panel aspect ratio
                fw, fh = frame_img.size
                target_ar = panel_w / panel_h
                src_ar = fw / fh
                
                if src_ar > target_ar:
                    new_w = int(fh * target_ar)
                    x_off = (fw - new_w) // 2
                    cropped = frame_img.crop((x_off, 0, x_off + new_w, fh))
                else:
                    new_h = int(fw / target_ar)
                    y_off = (fh - new_h) // 2
                    cropped = frame_img.crop((0, y_off, fw, y_off + new_h))
                    
                resized = cropped.resize((panel_w - 12, panel_h - 12), Image.Resampling.LANCZOS)
                page.paste(resized, (px0 + 6, py0 + 6))
            except Exception as e:
                print(f"Frame paste error in panel {idx+1}: {e}")
                
        # Re-stroke Panel Border
        draw.rectangle([px0, py0, px1, py1], outline=COLOR_BORDER, width=6)
        
        # Draw Panel Number Badge (Upper Right)
        num_str = f"#{pdef['num']}"
        draw.rectangle([px1 - 50, py0 + 6, px1 - 6, py0 + 40], fill=COLOR_BORDER)
        draw.text((px1 - 42, py0 + 12), num_str, fill=(255, 255, 255), font=font_panel_head)
        
        # Draw Narration Caption Box (Upper Left)
        cap_w = int(panel_w * 0.78)
        cap_h = 100
        draw_caption_box(
            draw,
            (px0 + 14, py0 + 14, px0 + 14 + cap_w, py0 + 14 + cap_h),
            header=pdef["header"],
            text=pdef["caption"],
            font_head=font_panel_head,
            font_body=font_body
        )
        
        # Draw Dialogue Speech Balloon (Lower Area)
        bub_w = int(panel_w * 0.72)
        bub_h = 95
        if pdef["tail_dir"] == "left":
            bx0 = px0 + 20
            bx1 = bx0 + bub_w
            tail_x = bx0 + 60
        else:
            bx1 = px1 - 20
            bx0 = bx1 - bub_w
            tail_x = bx1 - 60
            
        by1 = py1 - 25
        by0 = by1 - bub_h
        tail_y = py1 - 6
        
        draw_speech_bubble(
            draw,
            (bx0, by0, bx1, by1),
            pdef["dialogue"],
            (tail_x, tail_y),
            font=font_bubble
        )
        
        # Draw Comic SFX with dynamic narrative positioning (never blocking character faces!)
        sfx_text = pdef.get("sfx", "")
        if sfx_text:
            sfx_loc = pdef.get("sfx_loc", "top_right")
            if sfx_loc == "top_right":
                sfx_x = px1 - 320
                sfx_y = py0 + 130
            elif sfx_loc == "top_left":
                sfx_x = px0 + 140
                sfx_y = py0 + 130
            elif sfx_loc == "bottom_right":
                sfx_x = px1 - 300
                sfx_y = py1 - 180
            elif sfx_loc == "bottom_left":
                sfx_x = px0 + 140
                sfx_y = py1 - 180
            else:
                sfx_x = px1 - 340
                sfx_y = py0 + panel_h // 2 - 40
            draw_sfx(draw, (sfx_x, sfx_y), sfx_text, font_sfx)

    # 3. Save Final Composite Comic Sheet
    out_path = Path(output_image_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    page.save(out_path, quality=95)
    print(f"🎉 Comic Storyboard Page successfully compiled: {out_path}")
    return str(out_path)

if __name__ == "__main__":
    screenplay_file = WORKSPACE / "out" / "active_screenplay.json"
    out_file = WORKSPACE / "comic_storyboard_page.jpg"
    out_alt = WORKSPACE / "out" / "comic_storyboard_page.jpg"
    
    created = create_comic_storyboard(str(screenplay_file), str(out_file))
    # Also save to out folder
    Image.open(created).save(str(out_alt), quality=95)
    print(f"✅ Both targets synchronized: {out_file} and {out_alt}")
