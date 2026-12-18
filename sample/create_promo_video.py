"""
Render a ~55-60s 1080p 30fps story-driven SaaS promo video (sample/pitchdeck_ai_promo.mp4)
with Kokoro-82M voice narration, kinetic text animations, and 3D website screen-open animations.
"""

import math
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import List, Tuple

import numpy as np
import soundfile as sf
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from app.services.voice_service import VoiceService  # noqa: E402


WIDTH, HEIGHT = 1920, 1080
FPS = 30

# Design system palette
BG_MAIN = (250, 249, 246)       # #FAF9F6
BG_SECONDARY = (243, 240, 233)  # #F3F0E9
BG_CARD = (255, 255, 255)       # #FFFFFF
INK_PRIMARY = (37, 37, 37)      # #252525
INK_SECONDARY = (119, 115, 108) # #77736C
BORDER = (234, 231, 224)        # #EAE7E0
ACCENT = (155, 130, 101)        # #9B8265
ACCENT_SOFT = (239, 233, 224)   # #EFE9E0
SUCCESS = (71, 133, 104)        # #478568
DANGER = (196, 95, 95)          # #C45F5F
DANGER_SOFT = (250, 238, 238)


SCENES = [
    {
        "tag": "THE PROBLEM",
        "title": "Pitch Decks Hide Crucial Risks",
        "subtitle": "Founders and investors spend hours hunting through dense slides for real numbers and hidden contradictions.",
        "narration": (
            "Investors and analysts review dozens of startup pitch decks every week. "
            "Hidden inside dense slides are buried metrics, missing financials, and conflicting revenue claims "
            "that take hours to spot manually."
        ),
    },
    {
        "tag": "STEP 01  ·  DROP & CONFIRM",
        "title": "Start Due Diligence in Seconds",
        "subtitle": "Drop any startup PDF onto the workspace, confirm, and let PitchDeck AI read every slide for you.",
        "narration": (
            "With PitchDeck AI, due diligence starts in seconds. "
            "Simply drop any startup PDF onto the workspace, confirm your analysis, "
            "and let the platform read every slide for you automatically."
        ),
    },
    {
        "tag": "STEP 02  ·  INSTANT AUDIT",
        "title": "Surface Metrics & Spot Conflicts",
        "subtitle": "Revenue, active users, funding asks, and cross-slide discrepancies are highlighted before your first call.",
        "narration": (
            "Instead of skimming forty pages, PitchDeck AI automatically highlights revenue, active users, "
            "and funding asks, while flagging contradictory numbers across slides before you ever take a meeting."
        ),
    },
    {
        "tag": "STEP 03  ·  ASK ANYTHING",
        "title": "Plain-English Answers With Citations",
        "subtitle": "Ask about burn rate, runway, or missing details and get grounded answers tied to exact slides.",
        "narration": (
            "Need clarity on burn rate, runway, or missing financials? "
            "Just ask a question in plain English and get instant answers backed by exact slide citations."
        ),
    },
    {
        "tag": "STEP 04  ·  SHARE WITH CLIENTS",
        "title": "One Link. Clear Decisions.",
        "subtitle": "Share a live, interactive client dashboard with partners or founders in a single click.",
        "narration": (
            "When you are ready, copy a single client link to share a clean, interactive dashboard "
            "with your partners or founders. PitchDeck AI. Turn every pitch deck into clear, verifiable decisions."
        ),
    },
]


def _load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    candidates = (
        ["C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf"]
        if bold
        else ["C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"]
    )
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


FONT_TAG = _load_font(22, bold=True)
FONT_TITLE = _load_font(54, bold=True)
FONT_SUB = _load_font(27, bold=False)
FONT_CARD_TITLE = _load_font(28, bold=True)
FONT_CARD_BODY = _load_font(22, bold=False)
FONT_KPI = _load_font(48, bold=True)
FONT_SMALL = _load_font(19, bold=False)


def ease_out_cubic(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 1.0 - (1.0 - t) ** 3


def wrap_text(text: str, max_chars: int = 44) -> List[str]:
    words = text.split()
    lines: List[str] = []
    cur = ""
    for w in words:
        if len(cur + " " + w) <= max_chars:
            cur = (cur + " " + w).strip()
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def draw_browser_frame(
    draw: ImageDraw.ImageDraw,
    box: Tuple[int, int, int, int],
    url_text: str,
) -> Tuple[int, int, int, int]:
    x1, y1, x2, y2 = box
    # 3D shadow
    draw.rounded_rectangle(
        (x1 + 14, y1 + 18, x2 + 14, y2 + 18),
        radius=26,
        fill=(228, 223, 214),
    )
    draw.rounded_rectangle(box, radius=26, fill=BG_CARD, outline=BORDER, width=2)
    # Top browser chrome
    draw.rounded_rectangle((x1, y1, x2, y1 + 54), radius=26, fill=BG_SECONDARY)
    draw.rectangle((x1, y1 + 28, x2, y1 + 54), fill=BG_SECONDARY)
    draw.line((x1, y1 + 54, x2, y1 + 54), fill=BORDER, width=2)
    # Traffic dots
    for i, c in enumerate([(215, 130, 125), (218, 178, 110), (125, 170, 140)]):
        cx = x1 + 28 + i * 22
        cy = y1 + 27
        draw.ellipse((cx - 6, cy - 6, cx + 6, cy + 6), fill=c)
    # URL pill
    draw.rounded_rectangle((x1 + 120, y1 + 12, x2 - 40, y1 + 42), radius=12, fill=BG_CARD, outline=BORDER, width=1)
    draw.text((x1 + 138, y1 + 16), url_text, font=FONT_SMALL, fill=INK_SECONDARY)
    return (x1 + 32, y1 + 76, x2 - 32, y2 - 28)


def render_scene_frame(
    scene_idx: int,
    local_t: float,
    scene_dur: float,
    global_progress: float,
) -> Image.Image:
    img = Image.new("RGB", (WIDTH, HEIGHT), BG_MAIN)
    draw = ImageDraw.Draw(img)

    # Smooth screen-open animation
    open_e = ease_out_cubic(min(local_t / 0.75, 1.0))
    float_y = int(math.sin(local_t * 2.0) * 7)

    # Subtle dot matrix
    for gx in range(80, WIDTH, 120):
        for gy in range(80, HEIGHT, 120):
            draw.ellipse((gx - 1, gy - 1, gx + 1, gy + 1), fill=(228, 223, 214))

    # Top progress bar
    draw.rectangle((0, 0, WIDTH, 6), fill=BG_SECONDARY)
    draw.rectangle((0, 0, int(WIDTH * global_progress), 6), fill=ACCENT)

    scene = SCENES[scene_idx]

    # Left column: Kinetic text animation (word/line reveal + slide)
    lx = 100
    slide_x = int((1.0 - open_e) * -50)
    draw.text((lx + slide_x, 210), scene["tag"], font=FONT_TAG, fill=ACCENT)

    title_lines = wrap_text(scene["title"], max_chars=24)
    ty = 258
    for idx_l, tline in enumerate(title_lines):
        line_e = ease_out_cubic(min(max(local_t - idx_l * 0.12, 0.0) / 0.6, 1.0))
        off_y = int((1.0 - line_e) * 18)
        draw.text((lx + slide_x, ty + off_y), tline, font=FONT_TITLE, fill=INK_PRIMARY)
        ty += 66

    sub_lines = wrap_text(scene["subtitle"], max_chars=42)
    sy = ty + 18
    for idx_s, sline in enumerate(sub_lines):
        sub_e = ease_out_cubic(min(max(local_t - 0.25 - idx_s * 0.1, 0.0) / 0.6, 1.0))
        off_y = int((1.0 - sub_e) * 14)
        draw.text((lx + slide_x, sy + off_y), sline, font=FONT_SUB, fill=INK_SECONDARY)
        sy += 38

    # Step indicator pills
    for idx in range(len(SCENES)):
        px = lx + idx * 48
        py = 560
        col = ACCENT if idx == scene_idx else BORDER
        w_pill = 38 if idx == scene_idx else 22
        draw.rounded_rectangle((px, py, px + w_pill, py + 8), radius=4, fill=col)

    # Right column: 3D Website Screen Opening Animation
    win_x1 = 920 + int((1.0 - open_e) * 90)
    win_y1 = 165 + float_y + int((1.0 - open_e) * 35)
    win_x2 = win_x1 + 880
    win_y2 = win_y1 + 650

    url_map = [
        "Messy_Pitch_Decks.pdf",
        "https://pd.inducodes.tech",
        "https://pd.inducodes.tech/share/veltrix",
        "https://pd.inducodes.tech/share/veltrix",
        "https://pd.inducodes.tech/share/veltrix",
    ]
    cx1, cy1, cx2, cy2 = draw_browser_frame(draw, (win_x1, win_y1, win_x2, win_y2), url_map[scene_idx])

    if scene_idx == 0:
        # Stacked confusing slides with pulsing red alerts
        for i in range(3):
            ox = cx1 + 40 + i * 28
            oy = cy1 + 30 + i * 28
            draw.rounded_rectangle((ox, oy, ox + 640, oy + 380), radius=18, fill=BG_MAIN, outline=BORDER, width=2)
        fx, fy = cx1 + 96, cy1 + 86
        draw.text((fx + 32, fy + 28), "42 Slides  ·  Unaudited Summary", font=FONT_CARD_TITLE, fill=INK_PRIMARY)
        draw.text((fx + 32, fy + 76), "Where is the real annual revenue?", font=FONT_CARD_BODY, fill=INK_SECONDARY)

        alerts = [
            ("Slide 4 says: $500,000 ARR", DANGER, DANGER_SOFT),
            ("Slide 9 says: $300,000 Revenue", DANGER, DANGER_SOFT),
            ("Burn rate & runway missing?", ACCENT, ACCENT_SOFT),
        ]
        for idx_a, (txt, fg, bg) in enumerate(alerts):
            ae = ease_out_cubic(min(max(local_t - 0.8 - idx_a * 0.45, 0.0) / 0.5, 1.0))
            if ae > 0.05:
                ay = fy + 140 + idx_a * 74
                draw.rounded_rectangle((fx + 32, ay, fx + 580, ay + 56), radius=12, fill=bg)
                draw.text((fx + 54, ay + 14), txt, font=FONT_CARD_BODY, fill=fg)

    elif scene_idx == 1:
        # Drag & drop PDF + Confirm modal popping open
        draw.rounded_rectangle((cx1 + 20, cy1 + 20, cx2 - 20, cy2 - 20), radius=18, fill=BG_MAIN, outline=ACCENT, width=2)
        draw.text((cx1 + 210, cy1 + 120), "Drop Startup Pitch Deck PDF", font=FONT_CARD_TITLE, fill=INK_PRIMARY)
        draw.text((cx1 + 235, cy1 + 165), "Series_A_Deck.pdf  (12 Slides)", font=FONT_CARD_BODY, fill=INK_SECONDARY)

        # Confirmation modal pops in after 1.6s
        modal_e = ease_out_cubic(min(max(local_t - 1.4, 0.0) / 0.55, 1.0))
        if modal_e > 0.05:
            mx1 = cx1 + 150
            my1 = cy1 + 220 + int((1.0 - modal_e) * 24)
            mx2 = cx2 - 150
            my2 = my1 + 210
            draw.rounded_rectangle((mx1 + 6, my1 + 10, mx2 + 6, my2 + 10), radius=18, fill=(225, 220, 212))
            draw.rounded_rectangle((mx1, my1, mx2, my2), radius=18, fill=BG_CARD, outline=BORDER, width=2)
            draw.text((mx1 + 30, my1 + 26), "Confirm Analysis", font=FONT_CARD_TITLE, fill=INK_PRIMARY)
            draw.text((mx1 + 30, my1 + 72), "Process and build dashboard?", font=FONT_CARD_BODY, fill=INK_SECONDARY)
            draw.rounded_rectangle((mx1 + 280, my1 + 138, mx2 - 24, my1 + 184), radius=10, fill=ACCENT)
            draw.text((mx1 + 300, my1 + 148), "Confirm & Process", font=FONT_SMALL, fill=BG_CARD)

    elif scene_idx == 2:
        # Animated KPI count-ups + Conflict callout
        count_e = ease_out_cubic(min(local_t / 2.2, 1.0))
        rev_val = int(500000 * count_e)
        usr_val = int(25000 * count_e)
        ask_val = int(2000000 * count_e)

        kpis = [
            ("ANNUAL REVENUE", f"${rev_val:,}", INK_PRIMARY),
            ("ACTIVE USERS", f"{usr_val:,} MAU", INK_PRIMARY),
            ("FUNDING ASK", f"${ask_val:,}", ACCENT),
        ]
        for i, (lbl, val, col) in enumerate(kpis):
            kx1 = cx1 + 10 + i * 265
            draw.rounded_rectangle((kx1, cy1 + 16, kx1 + 248, cy1 + 152), radius=16, fill=BG_MAIN, outline=BORDER, width=2)
            draw.text((kx1 + 20, cy1 + 34), lbl, font=FONT_SMALL, fill=INK_SECONDARY)
            draw.text((kx1 + 20, cy1 + 76), val, font=FONT_CARD_TITLE, fill=col)

        # Conflict comparison card
        conf_e = ease_out_cubic(min(max(local_t - 1.2, 0.0) / 0.6, 1.0))
        if conf_e > 0.05:
            cy_box = cy1 + 188 + int((1.0 - conf_e) * 20)
            draw.rounded_rectangle((cx1 + 10, cy_box, cx2 - 10, cy_box + 290), radius=18, fill=DANGER_SOFT, outline=DANGER, width=2)
            draw.text((cx1 + 36, cy_box + 24), "CONFLICT DETECTED  ·  Annual Revenue", font=FONT_CARD_TITLE, fill=DANGER)
            draw.rounded_rectangle((cx1 + 36, cy_box + 84, cx1 + 380, cy_box + 246), radius=14, fill=BG_CARD)
            draw.text((cx1 + 58, cy_box + 106), "Slide 4 (2025)", font=FONT_CARD_BODY, fill=INK_SECONDARY)
            draw.text((cx1 + 58, cy_box + 154), "$500,000", font=FONT_KPI, fill=INK_PRIMARY)

            draw.rounded_rectangle((cx1 + 410, cy_box + 84, cx2 - 36, cy_box + 246), radius=14, fill=BG_CARD)
            draw.text((cx1 + 432, cy_box + 106), "Slide 9 (2025)", font=FONT_CARD_BODY, fill=DANGER)
            draw.text((cx1 + 432, cy_box + 154), "$300,000", font=FONT_KPI, fill=DANGER)

    elif scene_idx == 3:
        # Animated typing question + grounded AI response with bold & slide pills
        full_q = "Which slides have conflicting revenue figures?"
        chars = int(len(full_q) * min(local_t / 1.8, 1.0))
        draw.rounded_rectangle((cx1 + 20, cy1 + 24, cx2 - 20, cy1 + 94), radius=16, fill=BG_SECONDARY)
        draw.text((cx1 + 44, cy1 + 46), full_q[:chars], font=FONT_CARD_BODY, fill=INK_PRIMARY)

        ans_e = ease_out_cubic(min(max(local_t - 2.0, 0.0) / 0.6, 1.0))
        if ans_e > 0.05:
            ay1 = cy1 + 128 + int((1.0 - ans_e) * 20)
            draw.rounded_rectangle((cx1 + 20, ay1, cx2 - 20, ay1 + 330), radius=18, fill=BG_MAIN, outline=BORDER, width=2)
            draw.text((cx1 + 44, ay1 + 28), "PitchDeck AI  ·  Verified Answer", font=FONT_CARD_TITLE, fill=ACCENT)
            draw.text((cx1 + 44, ay1 + 84), "2025 annual revenue conflicts between two slides:", font=FONT_CARD_BODY, fill=INK_PRIMARY)
            draw.text((cx1 + 44, ay1 + 132), "• Slide 4 reports $500,000 USD across 42 customers", font=FONT_CARD_BODY, fill=INK_PRIMARY)
            draw.text((cx1 + 44, ay1 + 174), "• Slide 9 reports $300,000 USD (unaudited)", font=FONT_CARD_BODY, fill=DANGER)

            for idx_p, pill in enumerate(["Slide 4", "Slide 9", "Slide 10"]):
                px1 = cx1 + 44 + idx_p * 124
                draw.rounded_rectangle((px1, ay1 + 244, px1 + 108, ay1 + 284), radius=10, fill=BG_CARD, outline=BORDER, width=1)
                draw.text((px1 + 20, ay1 + 252), pill, font=FONT_SMALL, fill=INK_PRIMARY)

    else:
        # Shareable client link + animated bars + closing brand badge
        draw.text((cx1 + 20, cy1 + 20), "Veltrix Cloud — Client Dashboard", font=FONT_CARD_TITLE, fill=INK_PRIMARY)
        draw.rounded_rectangle((cx1 + 540, cy1 + 16, cx2 - 20, cy1 + 62), radius=12, fill=ACCENT)
        draw.text((cx1 + 570, cy1 + 26), "Share Client Link", font=FONT_SMALL, fill=BG_CARD)

        bars = [(170, "2025 ARR", ACCENT), (50, "MRR", SUCCESS), (115, "Summary", ACCENT), (290, "2026E", SUCCESS)]
        bar_e = ease_out_cubic(min(local_t / 1.4, 1.0))
        for i, (bh, bl, bcol) in enumerate(bars):
            bx = cx1 + 60 + i * 185
            cur_h = int(bh * bar_e)
            by_base = cy1 + 430
            if cur_h > 8:
                draw.rounded_rectangle((bx, by_base - cur_h, bx + 110, by_base), radius=12, fill=bcol)
            draw.text((bx + 8, by_base + 16), bl, font=FONT_SMALL, fill=INK_SECONDARY)

        # Fade-in closing tag on final seconds
        if local_t > scene_dur - 3.5:
            draw.rounded_rectangle((cx1 + 20, cy1 + 485, cx2 - 20, cy1 + 530), radius=12, fill=ACCENT_SOFT)
            draw.text((cx1 + 170, cy1 + 494), "Created by PitchDeck AI  ·  pd.inducodes.tech", font=FONT_SMALL, fill=ACCENT)

    # Subtle lower-left watermark
    draw.text((48, HEIGHT - 50), "Created by PitchDeck AI", font=FONT_SMALL, fill=INK_SECONDARY)
    return img


def main() -> None:
    voice = VoiceService()
    out_mp4 = ROOT / "sample" / "pitchdeck_ai_promo.mp4"
    out_public_mp4 = ROOT / "frontend" / "public" / "pitchdeck_ai_promo.mp4"
    out_public_mp4.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmpdir:
        tmp = Path(tmpdir)
        scene_wavs: List[Tuple[np.ndarray, int, float]] = []
        total_duration = 0.0

        for idx, sc in enumerate(SCENES):
            wav_bytes = voice.synthesize_wav(sc["narration"], voice="af_sarah", speed=0.98)
            wav_path = tmp / f"scene_{idx}.wav"
            wav_path.write_bytes(wav_bytes)
            samples, sr = sf.read(str(wav_path), dtype="float32")
            # 0.7s breathing pause between scenes so total video lands ~55-60s
            pad = np.zeros(int(sr * 0.7), dtype=np.float32)
            full_samples = np.concatenate([samples, pad])
            dur = len(full_samples) / sr
            scene_wavs.append((full_samples, sr, dur))
            total_duration += dur

        print(f"Total narration duration: {total_duration:.2f}s")
        combined_audio = np.concatenate([s[0] for s in scene_wavs])
        audio_path = tmp / "narration.wav"
        sf.write(str(audio_path), combined_audio, scene_wavs[0][1])

        ffmpeg_cmd = [
            "ffmpeg",
            "-y",
            "-f", "rawvideo",
            "-vcodec", "rawvideo",
            "-pix_fmt", "rgb24",
            "-s", f"{WIDTH}x{HEIGHT}",
            "-r", str(FPS),
            "-i", "-",
            "-i", str(audio_path),
            "-c:v", "libx264",
            "-preset", "medium",
            "-crf", "20",
            "-pix_fmt", "yuv420p",
            "-c:a", "aac",
            "-b:a", "192k",
            "-movflags", "+faststart",
            "-shortest",
            str(out_mp4),
        ]

        proc = subprocess.Popen(ffmpeg_cmd, stdin=subprocess.PIPE)
        assert proc.stdin is not None

        elapsed = 0.0
        for idx, (_, _, dur) in enumerate(scene_wavs):
            n_frames = max(1, int(round(dur * FPS)))
            for f_idx in range(n_frames):
                local_t = f_idx / FPS
                global_p = min((elapsed + local_t) / total_duration, 1.0)
                frame_img = render_scene_frame(idx, local_t, dur, global_p)
                proc.stdin.write(frame_img.tobytes())
            elapsed += dur

        proc.stdin.close()
        ret = proc.wait()
        if ret != 0:
            raise RuntimeError(f"ffmpeg failed with exit code {ret}")

        out_public_mp4.write_bytes(out_mp4.read_bytes())
        print(
            f"Created {total_duration:.1f}s 1080p promo video: {out_mp4} "
            f"({out_mp4.stat().st_size / 1024 / 1024:.2f} MB)"
        )


if __name__ == "__main__":
    main()
