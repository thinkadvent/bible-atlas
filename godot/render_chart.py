"""Optional: rebuild the local chart using the cache prepared by scripts/relief.py."""
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw
import shapefile
from scipy.ndimage import distance_transform_edt

cache = Path(sys.argv[1])
source = Path(__file__).with_name(".source")
bounds = json.loads((source / "bounds.json").read_text())
west, east, north, south = (bounds[key] for key in ("west", "east", "north", "south"))
w, h = 1720, 1600
Image.MAX_IMAGE_PIXELS = 240_000_000


def point(x, y):
    return round((x-west)*w/(east-west)), round((north-y)*h/(north-south))


def channels(path):
    with Image.open(cache / path) as image:
        crop = image.crop(tuple(round(c*60) for c in
                                (180+west, 90-north, 180+east, 90-south)))
        return np.asarray(crop.resize((w, h), Image.Resampling.BICUBIC), dtype='f')


def polygons(layer):
    with shapefile.Reader(str(cache / f'ne_10m_{layer}.zip')) as reader:
        for shape in reader.iterShapes(bbox=(west, south, east, north)):
            ends = list(shape.parts) + [len(shape.points)]
            for start, end in zip(ends, ends[1:]):
                path = shape.points[start:end]
                if any(west <= x <= east and south <= y <= north for x, y in path):
                    yield [point(x, y) for x, y in path]


mask = Image.new("L", (w, h))
draw = ImageDraw.Draw(mask)
for coast in polygons("land"):
    draw.polygon(coast, 255)
for lake in polygons("lakes"):
    draw.polygon(lake, 0)
land = np.asarray(mask) > 0
distance = distance_transform_edt(~land)
water = np.exp(-distance/100)
etch = sum(np.exp(-((distance-i)/1.2)**2) for i in (9, 18, 31, 48))
relief = channels("SR_HR.tif")
earth = channels("NE2_HR_LC_SR_W_DR.tif")
green = np.clip((earth[:, :, 1]-earth[:, :, 0]+20)/42, 0, 1)
grain = np.random.default_rng(12).normal(0, 6, (h, w))
plate = np.empty((h, w, 3), dtype="uint8")
for j in range(3):
    paper = [250, 228, 185][j] - green*[58, 34, 34][j]
    paper = .72*paper + .28*earth[:, :, j] + np.clip((relief-206)*.65, -75, 45)
    sea = [102, 159, 170][j] + [94, 61, 40][j]*water - 22*etch
    plate[:, :, j] = np.clip(np.where(land, paper, sea) + grain, 0, 255)
image = Image.fromarray(plate)
draw = ImageDraw.Draw(image, 'RGBA')
for path in polygons("land"):
    draw.line(path, fill=(54, 76, 67, 195), width=2)
image.save(source / "aegean.webp", quality=93, method=6)
