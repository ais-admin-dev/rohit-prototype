#!/usr/bin/env python3
import argparse
import html
import re
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    Flowable,
    PageBreak,
    Paragraph,
    Preformatted,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


ACCENT = colors.HexColor("#ef7b41")
INK = colors.HexColor("#1f1c1a")
SOFT = colors.HexColor("#6b625e")
LINE = colors.HexColor("#d9d1cc")
FILL = colors.HexColor("#f8f3ef")
HEADER_FILL = colors.HexColor("#332d2a")
SANS = "Helvetica"
SANS_BOLD = "Helvetica-Bold"


def register_fonts():
    global SANS, SANS_BOLD

    regular = Path("/System/Library/Fonts/Supplemental/Arial.ttf")
    bold = Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf")
    if not regular.exists() or not bold.exists():
        return

    pdfmetrics.registerFont(TTFont("DocSans", str(regular)))
    pdfmetrics.registerFont(TTFont("DocSans-Bold", str(bold)))
    SANS = "DocSans"
    SANS_BOLD = "DocSans-Bold"


class CoverRule(Flowable):
    def __init__(self, width=5.8 * inch, height=0.08 * inch):
        super().__init__()
        self.width = width
        self.height = height

    def draw(self):
        self.canv.setFillColor(ACCENT)
        self.canv.roundRect(0, 0, self.width, self.height, 3, fill=1, stroke=0)


class CoverPage(Flowable):
    def __init__(self, title, width, height=8.75 * inch):
        super().__init__()
        self.title = title
        self.width = width
        self.height = height

    def wrap(self, _available_width, _available_height):
        return self.width, self.height

    def draw(self):
        canvas = self.canv
        center = self.width / 2

        canvas.saveState()
        canvas.setFillColor(INK)
        canvas.setFont(SANS_BOLD, 24)
        title_lines = ["AIS Studio Old And New Project Flow", "Backend Documentation"]
        y = self.height - 1.65 * inch
        for line in title_lines:
            canvas.drawCentredString(center, y, line)
            y -= 0.38 * inch

        canvas.setFillColor(ACCENT)
        canvas.roundRect(0.48 * inch, y - 0.08 * inch, self.width - 0.96 * inch, 0.08 * inch, 3, fill=1, stroke=0)

        canvas.setFillColor(SOFT)
        canvas.setFont(SANS, 10.5)
        y -= 0.42 * inch
        subtitles = [
            "Full flow and backend documentation for the original root app",
            "and the standalone new UI.",
            "Generated from repository source on 2026-06-06.",
            "/Users/ais2/Desktop/Rohit/Dev/ai-music-video",
        ]
        for index, line in enumerate(subtitles):
            canvas.drawCentredString(center, y, line)
            y -= 0.2 * inch if index == 1 else 0.26 * inch

        canvas.setFont(SANS_BOLD, 8.5)
        canvas.setFillColor(ACCENT)
        canvas.drawCentredString(center, 1.05 * inch, "Old project flow, old backend, new UI flow, transfer status, and migration gaps")
        canvas.restoreState()


def styles():
    base = getSampleStyleSheet()
    base.add(ParagraphStyle(
        name="CoverTitle",
        parent=base["Title"],
        fontName=SANS_BOLD,
        fontSize=28,
        leading=34,
        alignment=TA_CENTER,
        textColor=INK,
        spaceAfter=18,
    ))
    base.add(ParagraphStyle(
        name="CoverSub",
        parent=base["Normal"],
        fontName=SANS,
        fontSize=10.5,
        leading=15,
        alignment=TA_CENTER,
        textColor=SOFT,
    ))
    base.add(ParagraphStyle(
        name="H1Doc",
        parent=base["Heading1"],
        fontName=SANS_BOLD,
        fontSize=18,
        leading=23,
        textColor=INK,
        spaceBefore=10,
        spaceAfter=9,
    ))
    base.add(ParagraphStyle(
        name="H2Doc",
        parent=base["Heading2"],
        fontName=SANS_BOLD,
        fontSize=13.5,
        leading=17,
        textColor=ACCENT,
        spaceBefore=13,
        spaceAfter=6,
    ))
    base.add(ParagraphStyle(
        name="H3Doc",
        parent=base["Heading3"],
        fontName=SANS_BOLD,
        fontSize=11.2,
        leading=14,
        textColor=INK,
        spaceBefore=9,
        spaceAfter=4,
    ))
    base.add(ParagraphStyle(
        name="BodyDoc",
        parent=base["BodyText"],
        fontName=SANS,
        fontSize=9.2,
        leading=13.1,
        textColor=INK,
        spaceAfter=5.5,
        wordWrap="CJK",
    ))
    base.add(ParagraphStyle(
        name="BulletDoc",
        parent=base["BodyText"],
        fontName=SANS,
        fontSize=9.0,
        leading=12.4,
        leftIndent=18,
        firstLineIndent=0,
        bulletIndent=6,
        textColor=INK,
        spaceAfter=3.2,
        wordWrap="CJK",
    ))
    base.add(ParagraphStyle(
        name="TableHead",
        parent=base["BodyText"],
        fontName=SANS_BOLD,
        fontSize=7.7,
        leading=9.3,
        textColor=colors.white,
        wordWrap="CJK",
    ))
    base.add(ParagraphStyle(
        name="TableCell",
        parent=base["BodyText"],
        fontName=SANS,
        fontSize=7.4,
        leading=9.2,
        textColor=INK,
        wordWrap="CJK",
    ))
    base.add(ParagraphStyle(
        name="CodeDoc",
        parent=base["Code"],
        fontName="Courier",
        fontSize=7.6,
        leading=9.2,
        backColor=FILL,
        borderColor=LINE,
        borderWidth=0.4,
        borderPadding=6,
        textColor=INK,
        spaceBefore=4,
        spaceAfter=7,
    ))
    return base


def inline_markup(text):
    safe = html.escape(text)
    safe = re.sub(r"`([^`]+)`", lambda m: f'<font name="Courier">{m.group(1)}</font>', safe)
    safe = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", safe)
    return safe


def split_row(line):
    raw = line.strip()
    if raw.startswith("|"):
        raw = raw[1:]
    if raw.endswith("|"):
        raw = raw[:-1]
    return [cell.strip() for cell in raw.split("|")]


def is_separator(row):
    return all(re.match(r"^:?-{3,}:?$", cell.strip()) for cell in row)


def column_widths(rows, total_width):
    count = max(len(r) for r in rows)
    weights = []
    for index in range(count):
        max_len = max((len(r[index]) if index < len(r) else 0) for r in rows)
        weights.append(max(0.75, min(3.1, max_len / 24)))
    total = sum(weights) or 1
    return [total_width * weight / total for weight in weights]


def make_table(rows, doc_width, sty):
    normalized = []
    for row_index, row in enumerate(rows):
        cells = []
        for cell in row:
            style_name = "TableHead" if row_index == 0 else "TableCell"
            cells.append(Paragraph(inline_markup(cell), sty[style_name]))
        normalized.append(cells)

    widths = column_widths(rows, doc_width)
    table = Table(normalized, colWidths=widths, repeatRows=1, hAlign="LEFT")
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), HEADER_FILL),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("BACKGROUND", (0, 1), (-1, -1), colors.white),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#fbf8f5")]),
        ("GRID", (0, 0), (-1, -1), 0.35, LINE),
        ("BOX", (0, 0), (-1, -1), 0.65, LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    return [Spacer(1, 3), table, Spacer(1, 8)]


def parse_markdown(path, sty, doc_width):
    lines = Path(path).read_text(encoding="utf-8").splitlines()
    story = []
    first_title = None
    i = 0

    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        if not stripped:
            i += 1
            continue

        if stripped.startswith("# ") and first_title is None:
            first_title = stripped[2:].strip()
            i += 1
            continue

        if stripped.startswith("```"):
            code = []
            i += 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code.append(lines[i])
                i += 1
            story.append(Preformatted("\n".join(code), sty["CodeDoc"]))
            i += 1
            continue

        if stripped.startswith("|"):
            table_lines = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                row = split_row(lines[i])
                if not is_separator(row):
                    table_lines.append(row)
                i += 1
            if table_lines:
                story.extend(make_table(table_lines, doc_width, sty))
            continue

        if stripped.startswith("# "):
            if story:
                story.append(PageBreak())
            story.append(Paragraph(inline_markup(stripped[2:].strip()), sty["H1Doc"]))
            i += 1
            continue

        if stripped.startswith("## "):
            story.append(Paragraph(inline_markup(stripped[3:].strip()), sty["H2Doc"]))
            i += 1
            continue

        if stripped.startswith("### "):
            story.append(Paragraph(inline_markup(stripped[4:].strip()), sty["H3Doc"]))
            i += 1
            continue

        if stripped.startswith("- "):
            text = stripped[2:].strip()
            story.append(Paragraph(inline_markup(text), sty["BulletDoc"], bulletText="-"))
            i += 1
            continue

        if re.match(r"^\d+\. ", stripped):
            number, text = stripped.split(". ", 1)
            story.append(Paragraph(inline_markup(text), sty["BulletDoc"], bulletText=f"{number}."))
            i += 1
            continue

        para = [stripped]
        i += 1
        while i < len(lines):
            nxt = lines[i].strip()
            if not nxt or nxt.startswith(("#", "|", "```", "- ")) or re.match(r"^\d+\. ", nxt):
                break
            para.append(nxt)
            i += 1
        story.append(Paragraph(inline_markup(" ".join(para)), sty["BodyDoc"]))

    return first_title or "AIS Studio Documentation", story


def add_cover(story, title, doc_width):
    cover = [CoverPage(title, doc_width), PageBreak()]
    return cover + story


def footer(canvas, doc):
    canvas.saveState()
    width, _height = LETTER
    canvas.setFont(SANS, 7.5)
    canvas.setFillColor(SOFT)
    canvas.drawString(doc.leftMargin, 0.42 * inch, "AIS Studio project flow/backend documentation")
    canvas.drawRightString(width - doc.rightMargin, 0.42 * inch, f"Page {doc.page}")
    canvas.setStrokeColor(LINE)
    canvas.setLineWidth(0.4)
    canvas.line(doc.leftMargin, 0.58 * inch, width - doc.rightMargin, 0.58 * inch)
    canvas.restoreState()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source")
    parser.add_argument("output")
    args = parser.parse_args()

    register_fonts()
    sty = styles()
    doc = SimpleDocTemplate(
        args.output,
        pagesize=LETTER,
        rightMargin=0.62 * inch,
        leftMargin=0.62 * inch,
        topMargin=0.64 * inch,
        bottomMargin=0.72 * inch,
        title="AIS Studio Old And New Project Flow Backend Documentation",
        author="Codex",
    )
    title, story = parse_markdown(args.source, sty, doc.width)
    doc.build(add_cover(story, title, doc.width), onFirstPage=footer, onLaterPages=footer)


if __name__ == "__main__":
    main()
