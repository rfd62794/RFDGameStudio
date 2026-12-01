"""Speech boxes, name tags and title cards for scene previews."""

from PIL import ImageDraw

from .fonts import bold

INK = "#1a0e22"
TEXT_SIZE = 25
NAME_SIZE = 18
LINE_SIZE = 25


def talk(img, who, lines, theme=None):
    """Draw the measured story text box near the bottom of a 640x480 frame."""
    d = ImageDraw.Draw(img)
    text_font = bold(TEXT_SIZE)
    name_font = bold(22)
    d.rectangle([12, 356, 627, 470], fill="#f8f4e8", outline=INK, width=6)
    d.rectangle([22, 366, 617, 460], outline="#8a7a9a", width=2)
    if who:
        w = int(d.textlength(who, font=name_font)) + 34
        d.rectangle([26, 328, 26 + w, 364], fill="#2e1c4a", outline="#f8f4e8", width=3)
        d.text((43, 334), who, font=name_font, fill="#ffdb85")
    for k, line in enumerate(lines):
        d.text((40, 374 + k * 29), line, font=text_font, fill=INK)
    d.polygon([(590, 440), (606, 440), (598, 451)], fill="#d0453a")


def title_card(img, lines):
    """Draw the closing card used by text-only scene data."""
    d = ImageDraw.Draw(img)
    big = bold(58)
    name = bold(22)
    if not lines:
        return
    d.text((320, 70), lines[0], font=big, fill="#fff0b8", anchor="mm", stroke_width=6, stroke_fill=INK)
    for k, line in enumerate(lines[1:]):
        d.text((320, 132 + k * 32), line, font=name, fill="#b8f7ff", anchor="mm", stroke_width=3, stroke_fill=INK)
