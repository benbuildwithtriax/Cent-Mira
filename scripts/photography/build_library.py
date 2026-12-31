"""Build the web photography library from the founder's original photographs.

    python scripts/photography/build_library.py

Reads the originals in `Cent Mira IMGs/` (never modified) and the retouched masters in
`photography/retouched/`, and writes:

  frontend/public/brand/library/<category>/<name>-<width>.webp   responsive WebP files
  frontend/public/brand/library/manifest.json                    the asset manifest
  frontend/src/brandPhotos.ts                                    the typed list the storefront imports

Every entry in LIBRARY states where the photograph is used and exactly what was done to it.
Nothing is upscaled: a width is only written when the (cropped) source is at least that wide.

Needs: pip install -r scripts/photography/requirements.txt   (not part of the application).
"""
import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

try:
    import pillow_heif

    pillow_heif.register_heif_opener()
except ImportError:  # HEIC originals cannot be read without it
    sys.exit("pillow-heif is required: pip install -r scripts/photography/requirements.txt")

Image.MAX_IMAGE_PIXELS = 200_000_000  # one original is a 145 MP artwork export

ROOT = Path(__file__).resolve().parents[2]
ORIGINALS = ROOT / "Cent Mira IMGs"
RETOUCHED = ROOT / "photography" / "retouched"
OUT = ROOT / "frontend" / "public" / "brand" / "library"
LEGACY_MANIFEST = ROOT / "frontend" / "public" / "brand" / "photos" / "manifest.json"
TS_OUT = ROOT / "frontend" / "src" / "brandPhotos.ts"
WIDTHS = (640, 1200, 1800)

A, B, C = "A: excellent original", "B: background replaced", "C: corrected"


def entry(name, category, source, alt, use, *, tier=A, crop=None, neutralise=None, levels=None,
          retouched=None, treatment="Crop and format optimisation only", background="Original", focus=None):
    return dict(name=name, category=category, source=source, alt=alt, use=use, tier=tier, crop=crop,
                neutralise=neutralise, levels=levels, retouched=retouched, treatment=treatment,
                background=background, focus=focus)


# crop = (left, top, right, bottom) as fractions of the upright original.
# neutralise = (sample box as fractions, strength 0..1): removes a colour cast measured on a
#              surface that is white or grey in life (the cloth under a flat lay).
LIBRARY = [
    # ------------------------------------------------------------------ editorial / campaign
    entry("mailers-seated", "editorial", "IMG_9840.jpg.jpeg",
          "Model in a black Cent Mira tee, beanie and dark denim, seated among black and gold Cent Mira mailers",
          "Home: hero"),
    entry("mailers-reclined", "editorial", "IMG_9842.jpg.jpeg",
          "Model resting among black and gold Cent Mira mailers, in a black Cent Mira vest and dark denim",
          "Our story: Abundance chapter"),
    entry("bags-portrait", "campaign", "IMG_3747.jpg.jpeg",
          "Portrait of a model in a sand beanie and black tee, hands to his face, with two Cent Mira paper bags on his arms",
          "Home: editorial spread (large image)", crop=(0.0, 0.02, 1.0, 1.0),
          treatment="Trimmed 2% from the top; format optimisation"),
    entry("beanie-portrait", "editorial", "IMG_7130.heic",
          "Close portrait of a model in a grey Cent Mira beanie with ears and a brown denim jacket",
          "Home: closing section", focus="50% 35%"),
    # ------------------------------------------------------------------ studio lookbook
    entry("denim-jacket-front", "studio", "IMG_9839.jpg.jpeg",
          "Model in a denim Cent Mira jacket with leather pockets and hood, worn with a Cent Mira cap",
          "Home: hero (small second image)", focus="50% 30%"),
    entry("denim-set-front", "studio", "IMG_9844.jpg.jpeg",
          "Full denim Cent Mira set with leather pockets and contrast stitching, front view",
          "Free Lifestyle collection: lookbook (lead image)"),
    entry("denim-hood-back", "studio", "IMG_9705.jpg.jpeg",
          "Back of a denim Cent Mira jacket with a leather hood and an iridescent monogram",
          "Home: gallery; Free Lifestyle collection: lookbook"),
    entry("silver-vest-profile", "studio", "IMG_9829.jpg.jpeg",
          "Model in profile wearing a silver Cent Mira vest, black leather shorts and a Cent Mira cap",
          "Home: gallery; Our story: frames"),
    entry("tee-held-back-print", "studio", "IMG_9835.jpg.jpeg",
          "Model holding up the black Cent Mira tee to show its back print, with a Cent Mira mailer under his arm",
          "Shop: header; Look 01 product gallery (third image)"),
    entry("brown-denim-jacket", "studio", "IMG_7199.heic",
          "Model in a brown denim Cent Mira jacket with contrast stitching, black shorts and a black beanie",
          "Free Lifestyle collection: lookbook"),
    entry("look-02-monogram-detail", "products", "IMG_9836.jpg.jpeg",
          "Look 02, detail: the Cent Mira monogram at the centre of the ash signature singlet, with black trim at the neck",
          "Look 02 product gallery (second image, hover image)", crop=(0.27, 0.37, 0.73, 0.77),
          treatment="Detail crop of the Look 02 studio photograph; nothing else changed"),
    entry("singlet-with-mailer", "packaging", "IMG_9857.jpg.jpeg",
          "Sage Cent Mira singlet laid above a black and gold Cent Mira mailer",
          "Home: nationwide delivery section", crop=(0.14, 0.06, 0.86, 0.96),
          treatment="Cropped closer to the subject; format optimisation"),
    # ------------------------------------------------------------------ street / lifestyle (phone)
    entry("duo-white-wall", "street", "1002091313.JPG.jpeg",
          "Two friends laughing by a white wall, in a white Cent Mira tee and a washed blue Cent Mira tee",
          "Our story: Freedom chapter", crop=(0.02, 0.10, 0.98, 1.0),
          treatment="Cropped to remove empty wall above the subjects"),
    entry("shacket-courtyard", "street", "1001939754.JPG.jpeg",
          "Model in a Cent Mira beanie, navy monogram singlet, shorts and a pale overshirt, standing in a courtyard",
          "Our story: frames"),
    entry("terrace-bags", "street", "IMG_7802.heic",
          "Model resting on a terrace in a Cent Mira beanie and singlet, with a Cent Mira paper bag and tote",
          "Home: gallery"),
    entry("cream-set-paper-bag", "street", "IMG_3366.jpg.jpeg",
          "Model crouching in a cream Cent Mira set and an eared beanie, holding a Cent Mira paper bag",
          "Our story: frames", crop=(0.09, 0.0, 1.0, 0.985), tier=C,
          treatment="Cropped to remove a door handle and tassel at the left edge"),
    entry("night-beanie-satin-bag", "street", "IMG_0151.heic",
          "Model at night in a pink Cent Mira beanie with a leather patch, holding a green satin Cent Mira bag",
          "Home: gallery"),
    entry("polo-knit-sunglasses", "street", "IMG_8393.HEIC",
          "Model in a stone Cent Mira knit polo and eared beanie, adjusting orange sunglasses",
          "Home: gallery", retouched="polo-knit-sunglasses.jpg", tier=B,
          treatment="Subject isolated with a matting model run locally; old background colour removed from the edges; soft shadow and matching grain added. The person and clothing are untouched",
          background="Replaced: street scene with passers-by and parked cars -> earthy green studio backdrop"),
    entry("mint-singlet-clay", "street", "IMG_6334.JPG.jpeg",
          "Model in a mint Cent Mira singlet, grey printed beanie and white sunglasses",
          "Free Lifestyle collection: lookbook", retouched="mint-singlet-clay.jpg", tier=B,
          treatment="Subject isolated with a matting model run locally; old background colour removed from the edges; soft shadow and matching grain added. The person and clothing are untouched",
          background="Replaced: cluttered balcony doorway -> muted clay studio backdrop"),
    # ------------------------------------------------------------------ runway
    entry("denim-set-runway", "runway", "IMG_3585.jpg.jpeg",
          "Model walking a red runway at night in a full denim Cent Mira set and a mint beanie",
          "Our story: Ambition chapter (desktop and tablet)", crop=(0.0, 0.04, 1.0, 0.98)),
    entry("denim-set-runway-tall", "runway", "IMG_3585.jpg.jpeg",
          "Model walking a red runway at night in a full denim Cent Mira set and a mint beanie",
          "Our story: Ambition chapter (mobile crop)", crop=(0.17, 0.0, 0.85, 1.0),
          treatment="Portrait crop for small screens, so the model stays large"),
    # ------------------------------------------------------------------ craft and details
    entry("sewing-denim", "craft", "IMG_9529.heic",
          "Hands guiding dark denim with contrast stitching under a sewing machine",
          "Our story: Growth chapter; product pages: details strip"),
    entry("leather-label-denim", "details", "IMG_1125.jpg.jpeg",
          "Leather Cent Mira Free Lifestyle label stitched onto dark denim",
          "Product pages: details strip", crop=(0.0, 0.22, 1.0, 0.97),
          treatment="Cropped to the label"),
    entry("leather-patch-cherubs", "details", "IMG_2811.jpg.jpeg",
          "Leather patch embossed with the Cent Mira cherubs and monogram, on grey ribbed knit",
          "Product pages: details strip; Home: gallery", crop=(0.0, 0.30, 1.0, 0.95),
          neutralise=((0.05, 0.84, 0.95, 0.99), 0.6), tier=C,
          treatment="Cropped to the patch; blue colour cast reduced (measured on the grey knit)"),
    entry("beanie-stack", "details", "IMG_2835.jpg.jpeg",
          "Six Cent Mira beanies in black, grey, blue, cream, pink and sand, laid in a row",
          "Our story: Growth chapter (small image)", crop=(0.10, 0.0, 0.90, 1.0),
          neutralise=((0.0, 0.3, 0.08, 0.9), 0.75), tier=C,
          treatment="Blue colour cast reduced (measured on the white cloth); cropped closer"),
    # ------------------------------------------------------------------ packaging
    entry("satin-bags-pair", "packaging", "IMG_4886 2.heic",
          "Green and clay satin Cent Mira drawstring bags side by side",
          "Home: editorial spread (small image)", crop=(0.0, 0.14, 1.0, 0.94)),
    entry("satin-bag-in-hands", "packaging", "IMG_2040.jpg.jpeg",
          "Hands holding a green satin Cent Mira drawstring bag",
          "Home: gallery", focus="50% 55%"),
    entry("paper-bag-planter", "packaging", "IMG_0115.JPG.jpeg",
          "A Cent Mira paper bag resting in a stone planter",
          "Empty bag page", focus="55% 60%"),
    entry("walking-away-mono", "editorial", "IMG_0952.jpg.jpeg",
          "Black and white photograph of a figure walking away in a hooded jacket with the Cent Mira monogram on the back",
          "Page-not-found page", crop=(0.04, 0.24, 0.96, 1.0),
          treatment="Cropped closer to the figure"),
]


def load(spec):
    if spec["retouched"]:
        return Image.open(RETOUCHED / spec["retouched"]).convert("RGB")
    return ImageOps.exif_transpose(Image.open(ORIGINALS / spec["source"])).convert("RGB")


def neutralise(image, box, strength):
    """Scale the channels so the sampled surface loses its colour cast. Brightness is kept."""
    pixels = np.asarray(image, dtype=np.float32)
    height, width = pixels.shape[:2]
    left, top, right, bottom = box
    sample = pixels[int(top * height):int(bottom * height), int(left * width):int(right * width)].reshape(-1, 3)
    mean = np.median(sample, axis=0)
    gains = 1 + (mean.mean() / mean - 1) * strength
    return Image.fromarray(np.clip(pixels * gains, 0, 255).astype(np.uint8)), [round(float(g), 3) for g in gains]


def build():
    if OUT.exists():
        shutil.rmtree(OUT)
    manifest, total = {}, 0
    for spec in LIBRARY:
        if spec["retouched"] and not (RETOUCHED / spec["retouched"]).is_file():
            print(f"SKIPPED {spec['name']}: run replace_background.py first to make its retouched master")
            continue
        image = load(spec)
        if spec["crop"] and not spec["retouched"]:
            left, top, right, bottom = spec["crop"]
            image = image.crop((round(left * image.width), round(top * image.height),
                                round(right * image.width), round(bottom * image.height)))
        gains = None
        if spec["neutralise"]:
            image, gains = neutralise(image, *spec["neutralise"])
        folder = OUT / spec["category"]
        folder.mkdir(parents=True, exist_ok=True)
        widths = [w for w in WIDTHS if w <= image.width] or [image.width]
        if image.width < WIDTHS[-1] and image.width not in widths and image.width > widths[-1] * 1.15:
            widths.append(image.width)  # keep the full resolution of sources between two steps
        sizes = {}
        for width in widths:
            resized = image if width == image.width else image.resize(
                (width, round(image.height * width / image.width)), Image.LANCZOS)
            path = folder / f"{spec['name']}-{width}.webp"
            resized.save(path, "WEBP", quality=80 if width <= 1200 else 76, method=6)
            total += path.stat().st_size
            sizes[str(width)] = f"/brand/library/{spec['category']}/{path.name}"
        manifest[spec["name"]] = {
            "original": spec["source"],
            "files": sizes,
            "category": spec["category"],
            "tier": spec["tier"],
            "derivative": "edited" if spec["tier"] != A or spec["crop"] else "original (resized)",
            "enhancement": spec["treatment"] + (f" (channel gains {gains})" if gains else ""),
            "background": spec["background"],
            "retouched_master": f"photography/retouched/{spec['retouched']}" if spec["retouched"] else None,
            "placement": spec["use"],
            "alt": spec["alt"],
            "width": image.width,
            "height": image.height,
            "focus": spec["focus"],
        }
        print(f"{spec['category']}/{spec['name']}: {image.width}x{image.height} -> {', '.join(sizes)}")
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1), encoding="utf-8")
    print(f"{len(manifest)} photographs, {total / 1e6:.1f} MB of WebP")
    return manifest


def write_typescript(manifest):
    legacy = json.loads(LEGACY_MANIFEST.read_text(encoding="utf-8"))
    lines = [
        "/**",
        " * The founder-supplied Cent Mira photography. Generated by scripts/photography/build_library.py",
        " * from /public/brand/photos (the first set) and /public/brand/library (the photography library).",
        " * Do not edit by hand: change the script's LIBRARY list and run it again.",
        " */",
        'import type { ImageData } from "./lib/types";',
        "",
        "export interface BrandPhoto extends ImageData {",
        "  alt: string;",
        "  width: number;",
        "  height: number;",
        "  /** CSS object-position that keeps the subject in frame when the photo is cropped by its box. */",
        "  focus?: string;",
        "}",
        "",
        "const PHOTOS = {",
    ]

    def row(name, sizes, alt, width, height, focus=None):
        largest = sizes[max(sizes, key=int)]
        size_text = ", ".join(f'"{w}": "{url}"' for w, url in sorted(sizes.items(), key=lambda kv: int(kv[0])))
        extra = f', focus: "{focus}"' if focus else ""
        return (f'  "{name}": {{ url: "{largest}", sizes: {{{size_text}}}, alt: {json.dumps(alt, ensure_ascii=False)}, '
                f"width: {width}, height: {height}{extra} }},")

    for name, item in legacy.items():
        lines.append(row(name, item["sizes"], item["alt"], item["width"], item["height"]))
    lines.append("  // The photography library (second delivery).")
    for name, item in manifest.items():
        lines.append(row(name, item["files"], item["alt"], item["width"], item["height"], item["focus"]))
    lines += [
        "} satisfies Record<string, BrandPhoto>;",
        "",
        "export type BrandPhotoName = keyof typeof PHOTOS;",
        "",
        "export function photo(name: BrandPhotoName): BrandPhoto {",
        "  return PHOTOS[name];",
        "}",
        "",
    ]
    TS_OUT.write_text("\n".join(lines), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    write_typescript(build())
