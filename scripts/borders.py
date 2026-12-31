"""Rebuild the optional modern overlay with pyshp from the Natural Earth archive.

https://naturalearth.s3.amazonaws.com/50m_cultural/ne_50m_admin_0_boundary_lines_land.zip
Run from the project root: python scripts/borders.py /path/to/archive.zip
"""
import json
import sys
from pathlib import Path
from zipfile import ZipFile

import shapefile


# As on the historical plates, captions are placed manually, not city coordinates.
labels = [
    ("伊拉克", 43.8, 33.1), ("叙利亚", 38.5, 34.9), ("土耳其", 33.7, 39.0),
    ("伊朗", 51.6, 33.0), ("约旦", 36.65, 31.3), ("黎巴嫩", 35.94, 33.94),
    ("以色列", 34.77, 31.23), ("约旦河西岸", 35.27, 32.08),
    ("加沙地带", 34.37, 31.43), ("埃及", 29.9, 28.5), ("沙特阿拉伯", 42.6, 26.4),
    ("科威特", 47.57, 29.41), ("塞浦路斯", 33.3, 35.0), ("希腊", 22.1, 39.4),
    ("意大利", 13.4, 42.4), ("马耳他", 14.43, 35.9), ("保加利亚", 25.1, 42.9),
    ("阿尔巴尼亚", 20.1, 41.1), ("北马其顿", 21.65, 41.6), ("罗马尼亚", 24.8, 45.9),
    ("亚美尼亚", 44.9, 40.27), ("格鲁吉亚", 43.5, 42.24), ("阿塞拜疆", 47.8, 40.4),
    ("利比亚", 17.3, 27.4), ("突尼斯", 9.45, 34.64), ("苏丹", 30.8, 16.1),
]


def visible_parts(points):
    """Never connect disjoint pieces across the edge of the plate."""
    segment = []
    for lon, lat in points:
        if 0 <= lon <= 65 and 10 <= lat <= 53:
            segment.append((round(lon, 4), round(lat, 4)))
        else:
            if len(segment) > 1:
                yield segment
            segment = []
    if len(segment) > 1:
        yield segment


archive = sys.argv[1]
with ZipFile(archive) as z:
    version = z.read("ne_50m_admin_0_boundary_lines_land.VERSION.txt").decode().strip()
lines = []
with shapefile.Reader(archive) as reader:
    for item in reader.iterShapeRecords(bbox=(0, 10, 65, 53)):
        disputed = not item.record.FEATURECLA.startswith("International boundary")
        starts = list(item.shape.parts) + [len(item.shape.points)]
        for start, end in zip(starts, starts[1:]):
            for points in visible_parts(item.shape.points[start:end]):
                lines.append(dict(disputed=disputed, points=points))

overlay = dict(source=f"Natural Earth · Admin 0 Boundary Lines Land 1:50m v{version}",
               lines=lines, labels=labels)
Path("data/maps/modern-borders.json").write_text(
    json.dumps(overlay, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8"
)
