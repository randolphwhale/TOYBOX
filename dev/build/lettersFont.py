#!/usr/bin/env python3
"""The interface's own lettering (src/ui/handheld/letters.js) as a web font, so that page layout (line breaks, widths, scrolling) knows the
same letters that ui/handheld/mirror.js then draws on the picture's pixels. Run it again after changing a letter:
Needs the Python packages fonttools, brotli, shapely and svgpathtools; then: python3 dev/build/lettersFont.py
Writes src/ui/handheld/font.js. One em is 18 units: capitals 14 high, the line 18 high, so 18 CSS units of font-size are size 1 in letters.js."""
import base64, io, json, os, subprocess
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from shapely.geometry import LineString, Point, MultiPolygon
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from svgpathtools import parse_path, Line

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
js = "import('./src/ui/handheld/letters.js').then((m) => { const a = [...new Set([...m.LETTERS, ...Array.from({ length: 0x17f - 0xa0 }, (_, i) => String.fromCharCode(0xa1 + i)), '\\u2018', '\\u2019', '\\u201c', '\\u201d', '\\u2013', '\\u2014', '\\u2212'])]; console.log(JSON.stringify(m.glyphs(a))); })"
data = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', js], cwd=ROOT, text=True).strip().splitlines()[-1])
S = 100  # font units per drawing unit
WEIGHT, SHIFT = 2.0, 0.5  # finish.js LETTERS

def ink(d, w, dx=0.0, dy=0.0):
    out = []
    for sub in parse_path(d).continuous_subpaths():
        pts = []
        for seg in sub:
            n = 1 if isinstance(seg, Line) else max(6, int(seg.length() * 3))
            for i in range(n + 1):
                p = seg.point(i / n); q = (p.real + dx, p.imag + dy)
                if not pts or q != pts[-1]: pts.append(q)
        out.append((LineString(pts) if len(pts) > 1 else Point(pts[0])).buffer(w / 2, quad_segs=6))
    return out

order, cmap, metrics, glyf = ['.notdef', 'space'], {32: 'space', 160: 'space'}, {'.notdef': (900, 0), 'space': (650, 0)}, {'.notdef': TTGlyphPen(None).glyph(), 'space': TTGlyphPen(None).glyph()}
for c, l in data:
    if len(c) != 1: continue
    shapes = ink(l['d'], WEIGHT) if l['d'] else []
    for d, mx, my in l.get('marks', []): shapes += ink(d, 2.2 * WEIGHT / 3, mx, my)
    g = unary_union(shapes).simplify(0.015); name = 'u%04X' % ord(c); pen = TTGlyphPen(None)
    for poly in (g.geoms if isinstance(g, MultiPolygon) else [g]):
        poly = orient(poly, -1)
        for ring in [poly.exterior, *poly.interiors]:
            pts = [(round((x - SHIFT) * S), round((13 - (y - SHIFT)) * S)) for x, y in list(ring.coords)[:-1]]
            pts = [p for p in pts]; pts.reverse(); pen.moveTo(pts[0]); [pen.lineTo(p) for p in pts[1:]]; pen.closePath()
    order.append(name); cmap[ord(c)] = name; glyf[name] = pen.glyph(); metrics[name] = (round((l['w'] + 1) * S), 0)
fb = FontBuilder(18 * S, isTTF=True); fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap); fb.setupGlyf(glyf); fb.setupHorizontalMetrics({k: (w, glyf[k].xMin if glyf[k].numberOfContours else 0) for k, (w, _) in metrics.items()})
fb.setupHorizontalHeader(ascent=14 * S, descent=-4 * S); fb.setupNameTable({'familyName': 'Toybox', 'styleName': 'Regular'}); fb.setupOS2(sTypoAscender=14 * S, sTypoDescender=-4 * S, sTypoLineGap=0, usWinAscent=14 * S, usWinDescent=4 * S); fb.setupPost()
fb.font.flavor = 'woff2'; buf = io.BytesIO(); fb.save(buf); b64 = base64.b64encode(buf.getvalue()).decode()
with open(os.path.join(ROOT, 'src/ui/handheld/font.js'), 'w') as f:
    f.write("// Made by dev/build/lettersFont.py from letters.js: do not edit. The lettering as a web font, for page layout.\nexport const FAMILY = 'Toybox';\nexport const FONT = 'data:font/woff2;base64," + b64 + "';\n")
print(len(cmap), 'letters,', len(b64) // 1024, 'KB')
