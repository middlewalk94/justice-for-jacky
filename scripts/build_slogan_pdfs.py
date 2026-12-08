#!/usr/bin/env python3
"""Build one-page, English-only rally signs; requires reportlab and Pillow."""
import argparse
import hashlib
import itertools
import json
import re
from pathlib import Path

from PIL import ImageFont
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parents[1]
PAGE_WIDTH, PAGE_HEIGHT = landscape(A4)
MARGIN = 10 * mm
INK_WIDTH, INK_HEIGHT = PAGE_WIDTH - 2 * MARGIN, PAGE_HEIGHT - 2 * MARGIN
FONT = 'RallyCondensed'

# Break at phrases, retain every word and punctuation mark from the source.
LAYOUTS = {
    "WHAT ABOUT VICTIMS' RIGHTS?": ['WHAT ABOUT', "VICTIMS'", 'RIGHTS?'],
    'SHOW A LITTLE COMPASSION FOR THE VICTIM!': ['SHOW A LITTLE', 'COMPASSION', 'FOR THE VICTIM!'],
    'JUSTICE FOR JACKY JIE CAI LIANG': ['JUSTICE FOR', 'JACKY JIE CAI', 'LIANG'],
    'NO JUSTICE NO PEACE': ['NO JUSTICE', 'NO PEACE'],
    'STOP ASIAN HATE!!': ['STOP', 'ASIAN', 'HATE!!'],
    'STAND AGAINST RACISM!': ['STAND', 'AGAINST', 'RACISM!'],
    'PREVENT THE NEXT ATTACK, PROTECT OUR CITY': ['PREVENT THE', 'NEXT ATTACK,', 'PROTECT', 'OUR CITY'],
    'ASIAN LIVES MATTER': ['ASIAN', 'LIVES', 'MATTER'],
    'TRY THEM AS ADULTS': ['TRY THEM', 'AS ADULTS'],
    'ADULT CRIME. ADULT TIME.': ['ADULT CRIME.', 'ADULT TIME.'],
    'OLD ENOUGH TO KILL. OLD ENOUGH TO BE TRIED AS AN ADULT.': ['OLD ENOUGH', 'TO KILL.', 'OLD ENOUGH', 'TO BE TRIED', 'AS AN ADULT.'],
    'NO MORE SOFT-ON-CRIME POLICIES.': ['NO MORE', 'SOFT-ON-CRIME', 'POLICIES.'],
    'END CATCH-AND-RELEASE FOR VIOLENT REPEAT OFFENDERS.': ['END', 'CATCH-AND-RELEASE', 'FOR VIOLENT', 'REPEAT OFFENDERS.'],
    'LENIENCY IS IGNORING LIVES!': ['LENIENCY', 'IS IGNORING', 'LIVES!'],
    'THE BUCK STOPS WITH YOU.': ['THE BUCK', 'STOPS WITH', 'YOU.'],
    'NO MORE SILENCE. NO MORE VIOLENCE.': ['NO MORE', 'SILENCE.', 'NO MORE', 'VIOLENCE.'],
    'SAFE RIDE HOME!': ['SAFE RIDE', 'HOME!'],
    'PREVENT THE NEXT ATTACK. PROTECT OUR CITY.': ['PREVENT THE', 'NEXT ATTACK.', 'PROTECT', 'OUR CITY.'],
    'STOP ASIAN HATE!': ['STOP', 'ASIAN', 'HATE!'],
    'ALL LIVES MATTER!': ['ALL', 'LIVES', 'MATTER!'],
}

# A dense five-line sign needs extra vertical clearance on home printers.
SIZE_LIMITS = {
    'OLD ENOUGH TO KILL. OLD ENOUGH TO BE TRIED AS AN ADULT.': 107,
}


def normalize(text):
    return ' '.join(text.upper().split())


def dimensions(lines, raster_font):
    # Baseline-relative glyph bounds keep capitals visually centered, including commas.
    boxes = [tuple(v / 1000 for v in raster_font.getbbox(line, anchor='ls')) for line in lines]
    widths = [pdfmetrics.stringWidth(line, FONT, 1) for line in lines]
    heights = [box[3] - box[1] for box in boxes]
    height = sum(heights) + .12 * (len(lines) - 1)
    size = min(INK_WIDTH / max(widths), INK_HEIGHT / height) * .985
    return size, boxes, heights, height


def choose_lines(text, raster_font):
    if text in LAYOUTS:
        return LAYOUTS[text]
    # Future signs get a fitted word wrap, never split in the middle of a word.
    words = text.split()
    options = []
    for count in range(1, min(len(words), 6) + 1):
        for cuts in itertools.combinations(range(1, len(words)), count - 1):
            boundaries = (0,) + cuts + (len(words),)
            lines = [' '.join(words[a:b]) for a, b in zip(boundaries, boundaries[1:])]
            size, *_ = dimensions(lines, raster_font)
            options.append((size, lines))
    return max(options, key=lambda option: option[0])[1]


def build(font_path):
    pdfmetrics.registerFont(TTFont(FONT, str(font_path)))
    raster_font = ImageFont.truetype(str(font_path), 1000)
    source = ROOT / 'toolkit-data.json'
    data = json.loads(source.read_text())
    output = ROOT / 'assets/toolkit/signs'
    output.mkdir(parents=True, exist_ok=True)
    entries = [(entry, entry['text']) for entry in data['nyc_slogans']]
    entries += [(pair, pair['en']) for group in data['slogan_groups'] for pair in group['pairs']]
    created = set()
    for entry, raw in entries:
        text = normalize(raw)
        digest = hashlib.sha256(text.encode()).hexdigest()[:8]
        slug = re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-')
        path = output / (slug + '-' + digest + '.pdf')
        entry['print_url'] = path.relative_to(ROOT).as_posix()
        if path in created:
            continue
        lines = choose_lines(text, raster_font)
        assert ' '.join(lines) == text, 'Print layout changed source wording'
        size, boxes, heights, height = dimensions(lines, raster_font)
        size = min(size, SIZE_LIMITS.get(text, size))
        doc = canvas.Canvas(str(path), pagesize=(PAGE_WIDTH, PAGE_HEIGHT),
                            pageCompression=1, invariant=1)
        doc.setTitle(text)
        doc.setAuthor('')
        doc.setSubject('')
        doc.setCreator('')
        doc.setFillColorRGB(0, 0, 0)
        doc.setFont(FONT, size)
        top = (PAGE_HEIGHT + height * size) / 2
        for line, box, ink_height in zip(lines, boxes, heights):
            # Center the visible glyphs, rather than the font's unequal side bearings.
            baseline = top + box[1] * size
            x = PAGE_WIDTH / 2 - (box[0] + box[2]) * size / 2
            doc.drawString(x, baseline, line)
            top -= (ink_height + .12) * size
        doc.showPage()
        doc.save()
        created.add(path)
        print(f'{path.name}: 1 page, {size:.0f} pt, {len(lines)} lines')
    source.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    print(f'{len(created)} PDFs for {len(entries)} print buttons')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--font', type=Path, default=Path('/System/Library/Fonts/Supplemental/Impact.ttf'))
    args = parser.parse_args()
    if not args.font.is_file():
        parser.error('Provide an installed, embeddable heavy condensed TTF with --font')
    build(args.font)
