"""Render a paper atlas plate from Natural Earth 1:10m. Run from the project root.

pip install Pillow numpy scipy pyshp
python scripts/relief.py /path/to/cached/zips
"""
from pathlib import Path
import sys
from urllib.request import urlretrieve
from zipfile import ZipFile

from PIL import Image, ImageDraw
import numpy as np
import shapefile
from scipy.ndimage import distance_transform_edt, gaussian_filter

cache = Path(sys.argv[1])
cache.mkdir(parents=True, exist_ok=True)
Image.MAX_IMAGE_PIXELS = 240_000_000
scale = 60
width, height = scale * 65, scale * 43
size = (width, height)


def source(folder, name, alias=None):
    archive = cache / ((alias or name) + '.zip')
    if not archive.exists():
        urlretrieve(f'https://naturalearth.s3.amazonaws.com/10m_{folder}/{name}.zip', archive)
    return archive


def raster(name, alias=None):
    with ZipFile(source('raster', name, alias)) as z:
        plate = cache / (name + '.tif')
        if not plate.exists():
            z.extract(plate.name, cache)
        with Image.open(plate) as img:
            crop = img.crop((180*scale, 37*scale, 245*scale, 80*scale))
            return np.asarray(crop, dtype='f')


def paths(name):
    with shapefile.Reader(str(source('physical', 'ne_10m_' + name))) as reader:
        for item in reader.iterShapeRecords(bbox=(0, 10, 65, 53)):
            shape = item.shape
            starts = list(shape.parts) + [len(shape.points)]
            for i, start in enumerate(starts[:-1]):
                yield item.record, [(round(x*scale), round((53-y)*scale))
                                    for x, y in shape.points[start:starts[i+1]]]


def noise(radius):
    tiny = rng.normal(size=(height//radius, width//radius)).astype('f')
    return np.asarray(Image.fromarray(tiny).resize(size, Image.Resampling.BICUBIC))


relief = raster('SR_HR')
earth = raster('NE2_HR_LC_SR_W_DR', 'NE2')
mask = Image.new('L', size)
draw = ImageDraw.Draw(mask)
for _, path in paths('land'):
    draw.polygon(path, 255)
for rec, path in paths('lakes'):
    if rec.scalerank <= 6 and rec.featurecla != 'Reservoir':
        draw.polygon(path, 0)
land = np.asarray(mask) > 0
distance = distance_transform_edt(~land).astype('f')
rng = np.random.default_rng(12)
grain = noise(1)*6 + noise(4)*2 + noise(15)*2.5 + noise(60)*2
shade = np.clip((relief-206)*.76, -90, 55)
green = np.clip((earth[:,:,1]-earth[:,:,0]+20) / 42, 0, 1)
water = np.exp(-distance / 22)
etch = sum(np.exp(-((distance-k)/.83)**2) for k in [3, 7, 12])
plate = np.empty_like(earth, dtype='uint8')
for j in range(3):
    paper = [247, 226, 182][j] - green*[62, 34, 34][j]
    paper = .72*paper + .28*earth[:,:,j] + shade
    blue = [118, 171, 181][j] + [71, 44, 25][j]*water - 22*etch
    rgb = np.where(land, paper, blue) + grain
    plate[:,:,j] = np.clip(rgb, 0, 255)
img = Image.fromarray(plate)
draw = ImageDraw.Draw(img, 'RGBA')
for _, path in paths('land'):
    draw.line(path, fill=(72, 92, 79, 180), width=1)
for rec, path in paths('rivers_lake_centerlines'):
    if rec.featurecla == 'Canal' or rec.scalerank > 7:
        continue
    primary = rec.name in ('Nile', 'Tigris', 'Euphrates', 'Jordan', 'Orontes')
    draw.line(path, fill=(58, 129, 156, 220 if primary else 135), width=2 if primary else 1)
img.save('data/maps/relief.webp', quality=91, method=6)
