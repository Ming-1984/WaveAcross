"""Rebuild the WaveAcross release from two vector masters. Run from any directory."""
from io import BytesIO
from copy import deepcopy
from pathlib import Path
import re
import struct
from xml.etree import ElementTree as ET

from fontTools.misc.transform import Transform
from fontTools.pens.reportLabPen import ReportLabPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path
from reportlab.pdfgen.canvas import Canvas
from reportlab.graphics import renderPDF
from reportlab.graphics.shapes import Drawing
from reportlab.lib.colors import CMYKColor
from resvg_py import svg_to_bytes

ROOT = Path(__file__).resolve().parent
BLACK, WHITE = "#000000", "#FFFFFF"
MASTER = ET.parse(ROOT / "source/WaveAcross.svg").getroot()
SMALL = ET.parse(ROOT / "source/WaveAcross-small.svg").getroot()


def put(file, content):
    path = ROOT / file
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content.encode("utf-8") if isinstance(content, str) else content)


def fmt(value):
    return f"{value:.6f}".rstrip("0").rstrip(".") or "0"


def elements(node, transform=Transform(), refs=()):
    """Expand a local symbol once and flatten master layer coordinates for consumers."""
    for kind, args in re.findall(r"(\w+)\(([^)]*)\)", node.get("transform", "")):
        values = list(map(float, args.replace(",", " ").split()))
        if kind == "matrix":
            transform = transform.transform(Transform(*values))
        elif kind in ("translate", "scale"):
            transform = getattr(transform, kind)(*values)
        else:
            raise ValueError("Unsupported transform " + kind)
    tag = node.tag.split("}")[-1]
    if tag == "use":
        target = node.get("{http://www.w3.org/1999/xlink}href", node.get("href"))
        if target != "#W" or target in refs:
            raise ValueError("Use the master W for the initial")
        yield from elements(MASTER.find(".//*[@id='W']"), transform, refs + (target,))
    elif tag == "path":
        pen = SVGPathPen(None, ntos=fmt)
        parse_path(node.attrib["d"], TransformPen(pen, transform))
        yield pen.getCommands()
    elif tag in ("svg", "g"):
        for child in node:
            yield from elements(child, transform, refs)
    elif tag not in ("title", "desc", "metadata"):
        raise ValueError("Outline master artwork, unsupported element " + tag)


def artwork():
    symbol = MASTER.find(".//*[@id='W']")
    word = deepcopy(MASTER.find("./*[@id='wordmark']"))
    # The master sheet places the wordmark at (35, 548). Strip only its sheet offset.
    word.attrib.pop("transform", None)
    lettering = list(elements(word))
    # Optical alignment of the two outlines in the approved horizontal lockup.
    mark_at = Transform().translate(14, 78).scale(115.5649675).translate(0, -.575).scale(.0115)
    text_at = (Transform().translate(14, 78).scale(115.5649675).translate(1.276, .352)
               .scale(.001 / .11614358203345236).translate(-14.374, -94.8953))
    horizontal = list(elements(symbol, mark_at)) + list(elements(word, text_at))
    return {
        "symbol": (100, 100, list(elements(symbol))),
        "wordmark": (650, 110, lettering),
        "horizontal": (792, 156, horizontal),
        "stacked": (720, 720, list(elements(MASTER))),
        "micro": (100, 100, list(elements(SMALL))),
    }


def svg(art, color=BLACK, extra="", header=""):
    w, h, paths = art
    body = "\n".join(f'  <path d="{part}"/>' for part in paths)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" '
            f'viewBox="0 0 {w} {h}" fill="{color}" role="img" aria-label="WaveAcross">\n'
            f'  <title>WaveAcross</title>\n{header}{extra}{body}\n</svg>\n')


def png(data, width):
    return svg_to_bytes(svg_string=data, width=width, skip_system_fonts=True)


def icons(assets):
    put("icons/favicon.svg", svg(assets["micro"], header=(
        '  <style>@media (prefers-color-scheme: dark){svg{fill:#FFFFFF}}</style>\n')))
    sizes = (16, 24, 32, 48, 64)
    images = []
    for px in sizes:
        image = png(svg(assets["micro" if px <= 24 else "symbol"]), px)
        put(f"icons/favicon-{px}.png", image)
        images.append(image)
    # Keep the optically corrected small PNGs in the ICO, without resampling them.
    directory = struct.pack("<HHH", 0, 1, len(sizes))
    offset = 6 + 16 * len(sizes)
    for px, image in zip(sizes, images):
        directory += struct.pack("<BBBBHHII", px, px, 0, 0, 1, 32, len(image), offset)
        offset += len(image)
    put("icons/favicon.ico", directory + b"".join(images))
    symbol = MASTER.find(".//*[@id='W']")
    tile = (1024, 1024, list(elements(symbol, Transform().translate(136.704, 136.704).scale(7.50592))))
    for key, radius in [("app", 0), ("tile", 228.352)]:
        art = svg(tile, WHITE, f'  <rect width="1024" height="1024" rx="{radius}" fill="{BLACK}"/>\n')
        put(f"icons/{key}.svg", art)
        for size in ([180, 192, 512, 1024] if not radius else [60, 512]):
            put(f"icons/{key}-{size}.png", png(art, size))


def print_file(assets):
    """One transparent, K-only vector plate per PDF page, with no bitmap or live type."""
    stream = BytesIO()
    pdf = Canvas(stream, invariant=1, pageCompression=1)
    pdf.setTitle("WaveAcross")
    pdf.setAuthor("WaveAcross")
    for key, width_mm in [("symbol", 50), ("wordmark", 120), ("horizontal", 150), ("stacked", 120)]:
        w, h, parts = assets[key]
        k = width_mm * 72 / (25.4 * w)
        pdf.setPageSize((w*k, h*k))
        pdf.bookmarkPage(key)
        pdf.addOutlineEntry(key.title(), key)
        drawing = Drawing(w*k, h*k)
        for part in parts:
            pen = ReportLabPen(None)
            parse_path(part, TransformPen(pen, (k, 0, 0, -k, 0, h*k)))
            pen.path.fillColor = CMYKColor(0, 0, 0, 1)
            pen.path.fillMode = 1  # Nonzero winding, matching the outlined SVG glyphs.
            pen.path.strokeColor = None
            drawing.add(pen.path)
        renderPDF.draw(drawing, pdf, 0, 0)
        pdf.showPage()
    pdf.save()
    put("WaveAcross.pdf", stream.getvalue())


if __name__ == "__main__":
    shapes = artwork()
    widths = {"symbol": 1024, "wordmark": 2600, "horizontal": 3168, "stacked": 2160, "micro": 24}
    for name, piece in shapes.items():
        for tone, color in [("black", BLACK), ("white", WHITE)]:
            content = svg(piece, color)
            put(f"svg/{name}-{tone}.svg", content)
            put(f"png/{name}-{tone}.png", png(content, widths[name]))
    icons(shapes)
    print_file(shapes)