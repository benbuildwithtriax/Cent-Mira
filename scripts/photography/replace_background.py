"""Replace the background of selected phone photographs with a studio backdrop.

    python scripts/photography/replace_background.py                        # all jobs
    python scripts/photography/replace_background.py polo-knit-sunglasses   # one job

The person and the clothes are not repainted: the subject's pixels are kept exactly as
photographed and only the pixels behind them change. The steps are

  1. a matting model that runs on this machine (rembg, BiRefNet) finds the subject; no photograph
     is sent to any outside service,
  2. the matte is tightened and the old background's colour is removed from the soft edge,
  3. a backdrop is drawn (brand colour, soft studio falloff, slight paper texture),
  4. a soft shadow and matching film grain tie the subject to it.

Masters are written to photography/retouched/ as JPEG; build_library.py turns them into WebP.
Needs: pip install "rembg[cpu]" opencv-python-headless pillow-heif
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps
import pillow_heif
from rembg import new_session, remove

pillow_heif.register_heif_opener()

ROOT = Path(__file__).resolve().parents[2]
ORIGINALS = ROOT / "Cent Mira IMGs"
OUT = ROOT / "photography" / "retouched"

JOBS = {
    # Stone knit on earthy green. Daylight from above and slightly right, so the shadow falls down-left.
    "polo-knit-sunglasses": dict(
        source="IMG_8393.HEIC", crop=(0.0, 0.12, 1.0, 1.0), long_edge=2600,
        centre=(104, 112, 70), edge=(50, 58, 30), light=(0.52, 0.30), shadow=(-0.018, 0.022, 0.20), grain=2.2,
    ),
    # Mint singlet on muted clay. Window light from the left, so the shadow falls to the right.
    "mint-singlet-clay": dict(
        source="IMG_6334.JPG.jpeg", crop=(0.0, 0.02, 1.0, 0.90), long_edge=1900,
        centre=(178, 138, 96), edge=(112, 78, 44), light=(0.42, 0.28), shadow=(0.022, 0.018, 0.22), grain=2.6,
    ),
}


def matte(image, session):
    mask = remove(image, session=session, only_mask=True, post_process_mask=False)
    alpha = np.asarray(mask.convert("L"), dtype=np.float32) / 255
    # Tighten: a slightly blurred matte, re-stretched, pulls the edge in by about a pixel and
    # removes the faint halo of old background that a raw matte carries.
    alpha = cv2.GaussianBlur(alpha, (0, 0), 1.1)
    return np.clip((alpha - 0.22) / (0.92 - 0.22), 0, 1)


def decontaminate(rgb, alpha):
    """On the soft edge, swap the colour (subject mixed with old background) for the colour
    of the subject just inside the edge, so no sky- or wall-coloured fringe survives."""
    solid = (alpha > 0.96).astype(np.float32)
    solid = cv2.erode(solid, np.ones((3, 3), np.uint8))
    spread_colour = cv2.GaussianBlur(rgb * solid[..., None], (0, 0), 6)
    spread_weight = cv2.GaussianBlur(solid, (0, 0), 6)[..., None]
    inside = spread_colour / np.maximum(spread_weight, 1e-4)
    inside = np.where(spread_weight > 0.02, inside, rgb)
    keep = np.clip(alpha, 0, 1)[..., None] ** 1.5  # opaque pixels keep their own colour
    return rgb * keep + inside * (1 - keep)


def backdrop(height, width, centre, edge, light, rng):
    ys, xs = np.mgrid[0:height, 0:width].astype(np.float32)
    distance = np.sqrt(((xs / width - light[0]) * 1.15) ** 2 + ((ys / height - light[1]) * 0.9) ** 2)
    falloff = np.clip(distance / 0.95, 0, 1)[..., None] ** 1.35
    base = np.array(centre, np.float32) * (1 - falloff) + np.array(edge, np.float32) * falloff
    # Paper texture: large soft mottling, far below the level where it would read as a pattern.
    coarse = rng.normal(0, 1, (height // 48 + 2, width // 48 + 2)).astype(np.float32)
    coarse = cv2.resize(coarse, (width, height), interpolation=cv2.INTER_CUBIC)
    coarse = cv2.GaussianBlur(coarse, (0, 0), 30)
    return base * (1 + coarse[..., None] * 0.035)


def replace(name, session):
    job = JOBS[name]
    image = ImageOps.exif_transpose(Image.open(ORIGINALS / job["source"])).convert("RGB")
    left, top, right, bottom = job["crop"]
    image = image.crop((round(left * image.width), round(top * image.height),
                        round(right * image.width), round(bottom * image.height)))
    scale = job["long_edge"] / max(image.size)
    if scale < 1:
        image = image.resize((round(image.width * scale), round(image.height * scale)), Image.LANCZOS)

    rgb = np.asarray(image, dtype=np.float32)
    height, width = rgb.shape[:2]
    alpha = matte(image, session)
    subject = decontaminate(rgb, alpha)

    rng = np.random.default_rng(7)
    back = backdrop(height, width, job["centre"], job["edge"], job["light"], rng)

    # Soft shadow of the subject on the backdrop, as if standing a step in front of it.
    dx, dy, strength = job["shadow"]
    shifted = cv2.warpAffine(alpha, np.float32([[1, 0, dx * width], [0, 1, dy * height]]), (width, height))
    shadow = cv2.GaussianBlur(shifted, (0, 0), width * 0.035)
    back = back * (1 - shadow[..., None] * strength)

    # Grain on the backdrop only, so it has the same texture as the photographed subject.
    grain = rng.normal(0, job["grain"], (height, width, 1)).astype(np.float32)
    back = back + grain

    # Light wrap: a little backdrop colour bleeds onto the outermost edge of the subject.
    wrap = cv2.GaussianBlur(1 - alpha, (0, 0), 5)[..., None] * alpha[..., None] * 0.18
    subject = subject * (1 - wrap) + cv2.GaussianBlur(back, (0, 0), 12) * wrap

    out = subject * alpha[..., None] + back * (1 - alpha[..., None])
    OUT.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(OUT / f"{name}.jpg", quality=95, subsampling=0)
    print(f"{name}: {width}x{height}, subject covers {alpha.mean():.0%}")


if __name__ == "__main__":
    # BiRefNet separates pale clothing from a pale sky, where the smaller ISNet model failed.
    names = sys.argv[1:] or list(JOBS)
    session = new_session("birefnet-general-lite")
    for job_name in names:
        replace(job_name, session)
