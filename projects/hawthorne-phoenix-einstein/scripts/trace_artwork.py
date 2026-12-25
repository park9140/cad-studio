#!/usr/bin/env python3
"""
Trace the Hawthorne Elementary Phoenix artwork (JPG) into clean, disjoint,
Y-up normalized vector MultiPolygons exported to src/cad/artworkVectors.ts.
Also writes a side-by-side visual verification PNG for manual inspection.
"""
import json
import os
import cv2
import numpy as np

IMG_PATH = '/Users/jonathan/AntigravityAlt/.gemini/antigravity/brain/f9f31330-defd-4e9c-b147-f7fa2da7f6c9/.user_uploaded/media_1797624988216_75fa169f.jpg'
OUT_TS = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'src', 'cad', 'artworkVectors.ts'))
OUT_PNG = '/Users/jonathan/AntigravityAlt/.gemini/antigravity/brain/f9f31330-defd-4e9c-b147-f7fa2da7f6c9/scratch/hawthorne_trace_verify.png'

SCALE = 4
img_orig = cv2.imread(IMG_PATH)
if img_orig is None:
    raise FileNotFoundError(IMG_PATH)
img = cv2.resize(img_orig, None, fx=SCALE, fy=SCALE, interpolation=cv2.INTER_LANCZOS4)
H_px, W_px = img.shape[:2]

hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)

Hue = hsv[:, :, 0].astype(np.int32)
Sat = hsv[:, :, 1].astype(np.int32)
Val = hsv[:, :, 2].astype(np.int32)

# Sample pure interior median LAB prototypes
blue_seed = (Hue >= 95) & (Hue <= 115) & (Sat > 150) & (Val > 100)
yellow_seed = (Hue >= 20) & (Hue <= 28) & (Sat > 180) & (Val > 180)
orange_seed = (Hue >= 8) & (Hue <= 12) & (Sat > 180) & (Val > 160)
red_seed = ((Hue <= 3) | (Hue >= 175)) & (Sat > 180) & (Val > 160)

proto_blue = np.median(lab[blue_seed], axis=0)
proto_yellow = np.median(lab[yellow_seed], axis=0)
proto_orange = np.median(lab[orange_seed], axis=0)
proto_red = np.median(lab[red_seed], axis=0)

print('Prototypes (LAB):')
print('  blue  :', proto_blue.round(1))
print('  yellow:', proto_yellow.round(1))
print('  orange:', proto_orange.round(1))
print('  red   :', proto_red.round(1))

# Euclidean distance in CIELAB to each prototype
flat_lab = lab.reshape(-1, 3)
d_blue = np.linalg.norm(flat_lab - proto_blue, axis=1)
d_yellow = np.linalg.norm(flat_lab - proto_yellow, axis=1)
d_orange = np.linalg.norm(flat_lab - proto_orange, axis=1)
d_red = np.linalg.norm(flat_lab - proto_red, axis=1)

# Foreground = CIELAB b* opponent channel > 126 (Blue bg ~ 83, warm yellow/orange/red ~ 174-209)
# Preserves full curved "U" and thin "RISE UP" strokes even under JPEG 4:2:0 chroma subsampling
fg_mask = (lab[:, :, 2] > 126.0).astype(np.uint8) * 255

# Assign each foreground pixel to its nearest warm prototype
warm_stack = np.stack([d_yellow, d_orange, d_red], axis=1)
warm_cls = np.argmin(warm_stack, axis=1).reshape(H_px, W_px)

# Separate masks (use gentler close-only on yellow so thin "RISE UP" bars stay solid & full-width)
k3 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
k5 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
mask_yellow = ((fg_mask > 0) & (warm_cls == 0)).astype(np.uint8) * 255
mask_yellow = cv2.morphologyEx(mask_yellow, cv2.MORPH_CLOSE, k3)
mask_orange = ((fg_mask > 0) & (warm_cls == 1)).astype(np.uint8) * 255
mask_orange = cv2.morphologyEx(mask_orange, cv2.MORPH_OPEN, k5)
mask_red = ((fg_mask > 0) & (warm_cls == 2)).astype(np.uint8) * 255
mask_red = cv2.morphologyEx(mask_red, cv2.MORPH_OPEN, k5)

def remove_tiny_specks(mask, min_area):
    num, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    out = np.zeros_like(mask)
    for i in range(1, num):
        if stats[i, cv2.CC_STAT_AREA] >= min_area:
            out[labels == i] = 255
    return out

mask_yellow = remove_tiny_specks(mask_yellow, 120)
mask_orange = remove_tiny_specks(mask_orange, 800)
mask_red = remove_tiny_specks(mask_red, 1000)

# Strictly disjoint masks (priority: yellow > orange > red so eye & H border stay crisp)
mask_orange = cv2.bitwise_and(mask_orange, cv2.bitwise_not(mask_yellow))
mask_red = cv2.bitwise_and(mask_red, cv2.bitwise_not(cv2.bitwise_or(mask_yellow, mask_orange)))

# Second pass cleanup after subtracting yellow (drops any thin sliver pinched between yellow & red)
mask_orange = remove_tiny_specks(mask_orange, 800)
mask_red = remove_tiny_specks(mask_red, 1000)

# Check the foreground bounding box in pixel coords
ys_fg, xs_fg = np.where((mask_yellow | mask_orange | mask_red) > 0)
min_x, max_x = int(xs_fg.min()), int(xs_fg.max())
min_y, max_y = int(ys_fg.min()), int(ys_fg.max())
fg_w = max_x - min_x
fg_h = max_y - min_y
cx = (min_x + max_x) * 0.5
cy = (min_y + max_y) * 0.5
aspect = fg_w / fg_h
print(f'Foreground bbox (4x px): x=[{min_x}..{max_x}] ({fg_w}), y=[{min_y}..{max_y}] ({fg_h}), aspect={aspect:.4f}')

# Inspect yellow connected components to split textYellow vs emblemYellow cleanly
num_y, labels_y, stats_y, cents_y = cv2.connectedComponentsWithStats(mask_yellow, connectivity=8)
text_yellow = np.zeros_like(mask_yellow)
emblem_yellow = np.zeros_like(mask_yellow)

print(f'\nYellow connected components ({num_y - 1}):')
for i in range(1, num_y):
    x0 = stats_y[i, cv2.CC_STAT_LEFT]
    y0 = stats_y[i, cv2.CC_STAT_TOP]
    cw = stats_y[i, cv2.CC_STAT_WIDTH]
    ch = stats_y[i, cv2.CC_STAT_HEIGHT]
    area = stats_y[i, cv2.CC_STAT_AREA]
    # Normalized positions relative to fg bbox (y=0 top, y=1 bottom)
    ny0 = (y0 - min_y) / fg_h
    ny1 = (y0 + ch - min_y) / fg_h
    nx0 = (x0 - min_x) / fg_w
    nx1 = (x0 + cw - min_x) / fg_w
    # Top text ("HAWTHORNE ELEMENTARY"): entirely above ny1 < 0.235
    # Bottom-right text ("RISE UP"): lower right nx0 > 0.54 and ny0 > 0.58 and smaller than wing/H
    is_top_text = ny1 < 0.235
    is_rise_up = (nx0 > 0.54) and (ny0 > 0.58)
    label_grp = 'TEXT' if (is_top_text or is_rise_up) else 'EMBLEM'
    print(f'  #{i:2d} {label_grp:6s} area={area:7d} nx=[{nx0:.3f}..{nx1:.3f}] ny=[{ny0:.3f}..{ny1:.3f}]')
    if is_top_text or is_rise_up:
        text_yellow[labels_y == i] = 255
    else:
        emblem_yellow[labels_y == i] = 255

# Also check orange & red component counts
for name, m in [('orange', mask_orange), ('red', mask_red)]:
    n, _, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    print(f'\n{name} components ({n-1}):')
    for i in range(1, n):
        print(f'  #{i:2d} area={st[i, cv2.CC_STAT_AREA]:7d} w={st[i, cv2.CC_STAT_WIDTH]} h={st[i, cv2.CC_STAT_HEIGHT]}')

def signed_area(pts):
    x = pts[:, 0]
    y = pts[:, 1]
    return 0.5 * float(np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y))

def extract_multipolygon(mask, eps_px=1.25):
    contours, hier = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    if hier is None:
        return []
    hier = hier[0]
    polys = []
    for i, h in enumerate(hier):
        if h[3] != -1:
            continue  # only top-level outer contours
        outer_c = cv2.approxPolyDP(contours[i], eps_px, True).reshape(-1, 2).astype(np.float64)
        if len(outer_c) < 3:
            continue
        # Convert to Y-up normalized coordinates (height = 1.0, centered at 0,0)
        outer_norm = np.column_stack([
            (outer_c[:, 0] - cx) / fg_h,
            -(outer_c[:, 1] - cy) / fg_h,
        ])
        if abs(signed_area(outer_norm)) < 1e-6:
            continue
        # Enforce CCW for outer ring
        if signed_area(outer_norm) < 0:
            outer_norm = outer_norm[::-1]
        ring_outer = [[round(float(p[0]), 4), round(float(p[1]), 4)] for p in outer_norm]
        ring_outer.append(ring_outer[0])

        rings = [ring_outer]
        child = h[2]
        while child != -1:
            hc = cv2.approxPolyDP(contours[child], eps_px, True).reshape(-1, 2).astype(np.float64)
            if len(hc) >= 3:
                h_norm = np.column_stack([
                    (hc[:, 0] - cx) / fg_h,
                    -(hc[:, 1] - cy) / fg_h,
                ])
                if abs(signed_area(h_norm)) >= 1e-6:
                    # Enforce CW for hole ring
                    if signed_area(h_norm) > 0:
                        h_norm = h_norm[::-1]
                    ring_h = [[round(float(p[0]), 4), round(float(p[1]), 4)] for p in h_norm]
                    ring_h.append(ring_h[0])
                    rings.append(ring_h)
            child = hier[child][0]
        polys.append(rings)
    return polys

regions = {
    'textYellow': extract_multipolygon(text_yellow, eps_px=1.2),
    'emblemYellow': extract_multipolygon(emblem_yellow, eps_px=1.2),
    'phoenixOrange': extract_multipolygon(mask_orange, eps_px=1.25),
    'phoenixRed': extract_multipolygon(mask_red, eps_px=1.25),
}

print('\nPolygon & vertex counts:')
for k, mp in regions.items():
    holes = sum(len(p) - 1 for p in mp)
    verts = sum(sum(len(r) - 1 for r in p) for p in mp)
    print(f'  {k:14s}: {len(mp):3d} polys, {holes:2d} holes, {verts:4d} verts')

os.makedirs(os.path.dirname(OUT_TS), exist_ok=True)
with open(OUT_TS, 'w', encoding='utf-8') as f:
    f.write('// Auto-generated by scripts/trace_artwork.py from uploaded Hawthorne Elementary Phoenix artwork.\n')
    f.write('// Coordinates are normalized Y-up with total artwork height = 1.0 (y in [-0.5, +0.5]), centered at x = 0.\n')
    f.write("import type { MultiPolygon } from 'polygon-clipping';\n\n")
    f.write(f'export const ARTWORK_ASPECT = {aspect:.5f};\n\n')
    f.write('export interface ArtworkRegions {\n')
    f.write('  textYellow: MultiPolygon;\n')
    f.write('  emblemYellow: MultiPolygon;\n')
    f.write('  phoenixOrange: MultiPolygon;\n')
    f.write('  phoenixRed: MultiPolygon;\n')
    f.write('}\n\n')
    f.write('export const ARTWORK_REGIONS: ArtworkRegions = {\n')
    for k, mp in regions.items():
        f.write(f'  {k}: {json.dumps(mp)},\n')
    f.write('};\n')

print(f'\nWrote {OUT_TS} ({os.path.getsize(OUT_TS)} bytes)')

# Render side-by-side visual verification PNG (original vs traced vector polygons)
canvas_h = 800
canvas_w = int(round(canvas_h * aspect)) + 60
orig_resized = cv2.resize(img_orig, (canvas_w, canvas_h), interpolation=cv2.INTER_AREA)

vec_canvas = np.full((canvas_h, canvas_w, 3), (38, 28, 18), dtype=np.uint8)  # dark slate backdrop
draw_scale = canvas_h * 0.92
ox = canvas_w * 0.5
oy = canvas_h * 0.5

def draw_mp(canvas, mp, bgr):
    for poly in mp:
        outer = np.array([[int(round(ox + p[0] * draw_scale)), int(round(oy - p[1] * draw_scale))] for p in poly[0][:-1]], dtype=np.int32)
        cv2.fillPoly(canvas, [outer], bgr)
        for hole in poly[1:]:
            hp = np.array([[int(round(ox + p[0] * draw_scale)), int(round(oy - p[1] * draw_scale))] for p in hole[:-1]], dtype=np.int32)
            cv2.fillPoly(canvas, [hp], (38, 28, 18))

# Draw back-to-front
draw_mp(vec_canvas, regions['phoenixRed'], (29, 47, 231))       # Red (#E72F1D)
draw_mp(vec_canvas, regions['phoenixOrange'], (22, 115, 249))   # Orange (#F97316)
draw_mp(vec_canvas, regions['emblemYellow'], (50, 192, 244))    # Yellow (#F4C032)
draw_mp(vec_canvas, regions['textYellow'], (80, 232, 255))      # Slightly brighter yellow to confirm text split

# Labels
cv2.putText(orig_resized, 'Original JPG', (16, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2)
cv2.putText(vec_canvas, 'Traced Vectors (Red/Orange/Yellow/Text)', (16, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.68, (255, 255, 255), 2)

combined = np.hstack([orig_resized, vec_canvas])
cv2.imwrite(OUT_PNG, combined)
print(f'Wrote {OUT_PNG}')
