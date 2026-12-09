import base64
import hashlib
import io
import logging
import os
import re
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

# Ensure transformers runs on PyTorch without initializing heavy TensorFlow runtime
os.environ.setdefault("USE_TF", "0")
os.environ.setdefault("TRANSFORMERS_NO_TF", "1")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

import numpy as np
import torch
from PIL import Image, ImageOps, UnidentifiedImageError
from transformers import CLIPModel, CLIPProcessor

logger = logging.getLogger("agrimach.ai_verifier")

MODEL_NAME = os.environ.get("CLIP_MODEL_NAME", "openai/clip-vit-large-patch14")


def _env_float(name: str, default: float) -> float:
    raw = os.environ.get(name)
    if raw is None or not raw.strip():
        return default
    try:
        return float(raw)
    except ValueError:
        logger.warning("Invalid float for %s=%r; using default %s", name, raw, default)
        return default


def get_thresholds() -> Dict[str, float]:
    """Configurable verification thresholds (can be overridden via environment variables)."""
    return {
        "agri_approve_prob": _env_float("AI_AGRI_APPROVE_PROB", 0.72),
        "agri_approve_min_cos": _env_float("AI_AGRI_APPROVE_MIN_COS", 0.195),
        "other_approve_prob": _env_float("AI_OTHER_APPROVE_PROB", 0.76),
        "other_approve_min_cos": _env_float("AI_OTHER_APPROVE_MIN_COS", 0.205),
        "listing_align_approve_prob": _env_float("AI_LISTING_ALIGN_APPROVE_PROB", 0.55),
        "agri_reject_max_cos": _env_float("AI_AGRI_REJECT_MAX_COS", 0.172),
        "reject_unrelated_prob": _env_float("AI_REJECT_UNRELATED_PROB", 0.55),
        "reject_top_unrelated_prob": _env_float("AI_REJECT_TOP_UNRELATED_PROB", 0.42),
        "category_match_min_prob": _env_float("AI_CATEGORY_MATCH_MIN_PROB", 0.14),
        "text_agri_approve_prob": _env_float("AI_TEXT_AGRI_APPROVE_PROB", 0.52),
        "text_reject_unrelated_prob": _env_float("AI_TEXT_REJECT_UNRELATED_PROB", 0.78),
        "min_image_dim": _env_float("AI_MIN_IMAGE_DIM", 48),
        "min_image_std": _env_float("AI_MIN_IMAGE_STD", 4.5),
    }


# Maps normalized frontend/backend category names to canonical AgriMachConnect category labels
CATEGORY_ALIASES: Dict[str, str] = {
    "tractor": "Tractor",
    "mini tractor": "Tractor",
    "harvester": "Harvester",
    "combine harvester": "Harvester",
    "rice harvester": "Harvester",
    "tiller / rotavator": "Tiller / Rotavator",
    "tiller/rotavator": "Tiller / Rotavator",
    "rotavator": "Tiller / Rotavator",
    "tiller": "Tiller / Rotavator",
    "power tiller": "Power Tiller",
    "power-tiller": "Power Tiller",
    "adike (arecanut) sprayer": "Adike (Arecanut) Sprayer",
    "adike sprayer": "Adike (Arecanut) Sprayer",
    "adike-sprayer": "Adike (Arecanut) Sprayer",
    "arecanut sprayer": "Adike (Arecanut) Sprayer",
    "power sprayer": "Adike (Arecanut) Sprayer",
    "sprayer": "Adike (Arecanut) Sprayer",
    "agricultural drone": "Agricultural Drone",
    "drone": "Agricultural Drone",
    "trailer": "Trailer",
    "grass cutter": "Other Machinery",
    "brush cutter": "Other Machinery",
    "water pump": "Other Machinery",
    "irrigation pump": "Other Machinery",
    "seed drill": "Other Machinery",
    "other machinery": "Other Machinery",
    "other": "Other Machinery",
}

# Canonical agricultural prototypes: (proto_key, canonical_category, prompts)
# Splitting "Other Machinery" into concrete farm tool sub-prototypes avoids diluting cosine signals.
AGRI_PROTOTYPES: List[Tuple[str, str, List[str]]] = [
    (
        "agri_tractor",
        "Tractor",
        [
            "a photograph of a real agricultural farm tractor with large rear lug tires working on a farm",
            "a utility diesel farm tractor such as Mahindra, John Deere, Sonalika, Swaraj, or Kubota",
        ],
    ),
    (
        "agri_harvester",
        "Harvester",
        [
            "a photograph of a combine harvester machine harvesting grain, wheat, or paddy crops in a field",
            "an agricultural crop harvesting combine machine with header reel on farmland",
        ],
    ),
    (
        "agri_rotavator_tillage",
        "Tiller / Rotavator",
        [
            "a photograph of a tractor-mounted rotary tiller rotavator farm implement with steel blades",
            "an agricultural cultivator, disc plough, mouldboard plough, or disc harrow soil tillage implement",
        ],
    ),
    (
        "agri_power_tiller",
        "Power Tiller",
        [
            "a photograph of a walk-behind two-wheel power tiller hand tractor for farming",
            "a pedestrian rotary power tiller machine used in paddy fields or orchards",
        ],
    ),
    (
        "agri_sprayer",
        "Adike (Arecanut) Sprayer",
        [
            "a photograph of an agricultural high-pressure crop sprayer pump or orchard mist sprayer",
            "a portable agricultural pesticide sprayer engine, knapsack power sprayer, or hose reel in a plantation",
        ],
    ),
    (
        "agri_drone",
        "Agricultural Drone",
        [
            "a photograph of a large agricultural crop spraying UAV drone with pesticide tank and spray nozzles",
            "a multi-rotor agricultural spraying drone flying over green farm crops",
        ],
    ),
    (
        "agri_trailer",
        "Trailer",
        [
            "a photograph of a heavy agricultural tractor trolley hydraulic dump trailer for farm haulage",
            "an open-bed metal farm transport trailer attached to a farm tractor",
        ],
    ),
    (
        "other_seed_drill",
        "Other Machinery",
        [
            "a photograph of an agricultural seed drill, crop planter, or paddy transplanter farm machine",
            "farm seeding and planting machinery hitched for agricultural field sowing",
        ],
    ),
    (
        "other_irrigation_pump",
        "Other Machinery",
        [
            "a photograph of an agricultural irrigation water pump set, diesel farm pump, or sprinkler system on farmland",
            "heavy duty agricultural water pumping engine used to irrigate farm crops",
        ],
    ),
    (
        "other_thresher_mill",
        "Other Machinery",
        [
            "a photograph of an agricultural grain thresher machine, chaff cutter, fodder cutter, or paddy winnower",
            "motorized post-harvest farm processing machinery such as a tractor-driven thresher or hay baler",
        ],
    ),
    (
        "other_brush_cutter_tools",
        "Other Machinery",
        [
            "a photograph of an agricultural brush cutter, farm weed trimmer, earth auger, or metal farming tools and sickles",
            "heavy duty motorized agricultural brush cutter or farming hand implements used in orchards and fields",
        ],
    ),
    (
        "other_farm_lineup",
        "Other Machinery",
        [
            "a photograph of a lineup of real agricultural farm machinery and motorized farming implements",
            "genuine agricultural equipment and farming machinery working outdoors on farmland",
        ],
    ),
]

# Strictly prohibited non-agricultural subjects (with crisp individual prototypes so each scores sharply)
PROHIBITED_GROUPS: Dict[str, Tuple[str, List[str]]] = {
    "unrelated_car": (
        "passenger car or road vehicle",
        [
            "a photograph of a passenger car, sedan, SUV, hatchback, or personal road vehicle",
            "an automobile parked on a street or showroom unrelated to farming",
        ],
    ),
    "unrelated_motorcycle": (
        "motorcycle, scooter, or bicycle",
        [
            "a photograph of a motorcycle, sportbike, commuter motorbike, scooter, or bicycle",
            "a two-wheeler street bike or moped on a road or indoors",
        ],
    ),
    "unrelated_phone_computer": (
        "mobile phone, tablet, or computer",
        [
            "a photograph of a smartphone, iPhone, Android mobile phone, tablet, or laptop computer",
            "a desktop computer monitor, keyboard, or mobile phone screen",
        ],
    ),
    "unrelated_tv_appliance": (
        "television or home appliance",
        [
            "a photograph of a flat-screen television TV, home refrigerator, washing machine, or microwave oven",
            "indoor kitchen or living room home appliance",
        ],
    ),
    "unrelated_furniture": (
        "furniture item",
        [
            "a photograph of indoor furniture such as a sofa, couch, armchair, bed, wooden dining table, or wardrobe",
            "modern living room or bedroom home furniture",
        ],
    ),
    "unrelated_clothing": (
        "clothing, footwear, or fashion accessory",
        [
            "a photograph of sneakers, shoes, shirt, jeans, dress, jacket, wristwatch, or handbag",
            "apparel and fashion merchandise",
        ],
    ),
    "unrelated_toy_decor": (
        "toy, miniature model, or decorative object",
        [
            "a photograph of a plastic child's toy, die-cast miniature scale model tractor toy, LEGO set, or stuffed teddy bear",
            "home decor ornament, flower vase, wall painting, or children's plastic plaything",
        ],
    ),
    "unrelated_food": (
        "food, meal, or grocery product",
        [
            "a photograph of a cooked meal on a plate, burger, pizza, packaged snacks, drink bottle, or grocery items",
            "food and beverage retail products",
        ],
    ),
    "unrelated_construction": (
        "non-agricultural urban construction equipment",
        [
            "a photograph of an urban building construction crane, concrete cement mixer truck, or asphalt road roller",
            "civil engineering building construction machinery on a city construction site",
        ],
    ),
    "unrelated_electronics": (
        "general electronics or consumer gadget",
        [
            "a photograph of headphones, camera, Bluetooth speaker, smartwatch, Wi-Fi router, or gaming console",
            "portable consumer electronics accessories",
        ],
    ),
    "unrelated_person_animal": (
        "person portrait, selfie, or animal",
        [
            "a selfie or close-up portrait photograph of a person indoors or outdoors",
            "a photograph of a dog, cat, pet, or wildlife animal",
        ],
    ),
    "unrelated_graphic_screenshot": (
        "screenshot, text document, QR code, logo, or graphic",
        [
            "a screenshot of a phone app, webpage, invoice document, QR code, or plain text graphic",
            "a digital vector logo icon, cartoon illustration, abstract wallpaper, or internet meme",
        ],
    ),
}

# Closely compatible agricultural categories where an implement co-appears
# (e.g., tractor pulling a rotavator or trailer in the same photograph)
RELATED_CATEGORY_GROUPS: List[set] = [
    {"Tractor", "Tiller / Rotavator", "Trailer"},
    {"Tiller / Rotavator", "Power Tiller"},
]

# Keywords in title/description identifying a distinct machinery category
DISTINCT_TYPE_KEYWORDS: Dict[str, List[str]] = {
    "Agricultural Drone": ["drone", "uav", "quadcopter", "hexacopter", "aerial spray"],
    "Tractor": ["tractor"],
    "Harvester": ["harvester", "combine"],
    "Power Tiller": ["power tiller", "hand tractor", "walk-behind", "walking tractor"],
    "Tiller / Rotavator": ["rotavator", "rotary tiller", "cultivator", "plough", "plow", "harrow"],
    "Adike (Arecanut) Sprayer": ["sprayer", "mist", "adike", "arecanut", "areca", "nozzle"],
    "Trailer": ["trailer", "trolley", "tipping trolley", "dumper"],
}

# Explicitly prohibited consumer product phrases in title/description
PROHIBITED_TEXT_PATTERNS: List[Tuple[str, str]] = [
    (r"\b(?:iphone|samsung galaxy|redmi note|oneplus|realme|vivo|oppo|pixel \d|smartphone|mobile phone|cell phone|android phone)\b", "mobile phone / smartphone"),
    (r"\b(?:macbook|thinkpad|laptop|gaming pc|desktop computer|playstation|ps5|xbox|ipad|tablet)\b", "computer / electronics"),
    (r"\b(?:smart tv|oled tv|qled tv|led tv|television|refrigerator|fridge|washing machine|microwave oven|air conditioner|ac unit)\b", "TV / home appliance"),
    (r"\b(?:sofa set|recliner|dining table|office chair|wardrobe|almira|double bed|mattress|curtain|bookshelf)\b", "furniture / household item"),
    (r"\b(?:sneakers|running shoes|t-shirt|tshirt|hoodie|jacket|jeans|trousers|saree|kurta|handbag|lipstick|perfume|wristwatch)\b", "clothing / fashion accessory"),
    (r"\b(?:royal enfield|pulsar|splendor|apache|activa|jupiter|ktm duke|yamaha r15|sportbike|scooty|scooter|motorbike|motorcycle)\b", "motorcycle / two-wheeler"),
    (r"\b(?:maruti|suzuki swift|wagon r|hyundai i20|creta|honda city|civic|bmw|audi|mercedes|sedan|hatchback|passenger car)\b", "passenger car"),
    (r"\b(?:toy car|toy tractor|plastic toy|scale model|diecast|die-cast|teddy bear|lego|dollhouse|board game|action figure)\b", "toy / decorative product"),
    (r"\b(?:pizza|burger|biryani|chocolate|biscuit|chips|cold drink|grocery)\b", "food / grocery item"),
    (r"\b(?:tower crane|cement mixer|concrete mixer truck|road roller|asphalt paver)\b", "unrelated construction equipment"),
]

# Text filler words when submitted alone as title
MEANINGLESS_STUB_TITLES = {
    "test", "testing", "sample", "demo", "abc", "abcd", "xyz", "asdf", "qwer",
    "qwerty", "item", "product", "thing", "stuff", "none", "null", "na", "n/a",
    "ok", "hi", "hello", "photo", "image", "pic", "picture", "123", "1234", "12345",
}


def canonicalize_category(raw_category: Optional[str]) -> str:
    if not raw_category or not isinstance(raw_category, str):
        return "Other Machinery"
    cleaned = re.sub(r"\s+", " ", raw_category.strip()).lower()
    return CATEGORY_ALIASES.get(cleaned, raw_category.strip())


def are_categories_compatible(cat_a: str, cat_b: str) -> bool:
    if cat_a == cat_b:
        return True
    if cat_a == "Other Machinery" or cat_b == "Other Machinery":
        return True
    return any(cat_a in group and cat_b in group for group in RELATED_CATEGORY_GROUPS)


def compute_image_hashes(image: Image.Image) -> Dict[str, Any]:
    """Computes perceptual 64-bit difference hash (dHash) and fast pixel statistics."""
    w, h = image.size
    sample = image
    if max(w, h) > 512:
        sample = image.copy()
        sample.thumbnail((512, 512), Image.Resampling.BILINEAR)
    arr = np.asarray(sample, dtype=np.float32)
    pixel_std = float(np.std(arr))

    # Standard 9x8 grayscale dHash for robust duplicate/recompression matching
    gray = ImageOps.grayscale(sample).resize((9, 8), Image.Resampling.BILINEAR)
    g_arr = np.asarray(gray, dtype=np.int16)
    diff = g_arr[:, 1:] > g_arr[:, :-1]
    bits = "".join("1" if bit else "0" for bit in diff.flatten())
    dhash = f"{int(bits, 2):016x}"

    # Hash normalized downsampled RGB signature + dimensions cleanly in <2ms
    sig_rgb = sample.convert("RGB")
    if max(sig_rgb.size) > 256:
        sig_rgb = sig_rgb.resize((256, 256), Image.Resampling.BILINEAR)
    normalized_sha = hashlib.sha256(f"{w}x{h}:".encode("ascii") + sig_rgb.tobytes()).hexdigest()

    return {
        "width": w,
        "height": h,
        "pixel_std": round(pixel_std, 2),
        "dhash": dhash,
        "sha256": normalized_sha,
    }


def analyze_listing_text(title: str, description: str) -> Dict[str, Any]:
    """
    Validates title & description for prohibited consumer keywords, gibberish,
    random keyboard mash, or meaningless filler text (preserving English, Kannada, Hindi, and model numbers).
    """
    title_clean = re.sub(r"\s+", " ", (title or "").strip())
    desc_clean = re.sub(r"\s+", " ", (description or "").strip())
    combined = f"{title_clean} {desc_clean}".strip()
    lower = combined.lower()

    # 1. Explicit prohibited product mention in title or description
    for pattern, label in PROHIBITED_TEXT_PATTERNS:
        if re.search(pattern, lower, flags=re.IGNORECASE):
            return {
                "valid": False,
                "issue": "prohibited_text",
                "prohibited_label": label,
                "reason": f"Listing text references a prohibited non-agricultural product ({label}).",
            }

    # 2. Meaningless single stub title
    title_lower = title_clean.lower()
    if title_lower in MEANINGLESS_STUB_TITLES or len(re.findall(r"[A-Za-z0-9\u0900-\u097F\u0C80-\u0CFF]", title_clean)) < 2:
        return {
            "valid": False,
            "issue": "gibberish",
            "reason": "Listing title appears meaningless or incomplete. Provide a real agricultural equipment name.",
        }

    # 3. Repeated character spam (e.g., "aaaaaa", "xxxxxx", "!!!!!!")
    if re.search(r"(.)\1{4,}", title_clean) or (desc_clean and re.search(r"(.)\1{6,}", desc_clean)):
        return {
            "valid": False,
            "issue": "gibberish",
            "reason": "Listing text contains repeated gibberish characters.",
        }

    # 4. Keyboard mash / extreme consonant-only runs in Latin words (ignoring short model numbers & Indic scripts)
    # Remove Indic characters when checking Latin keyboard-mash tokens
    latin_tokens = re.findall(r"[A-Za-z]{4,}", combined)
    gibberish_hits = 0
    for tok in latin_tokens:
        tl = tok.lower()
        # Allow known domain abbreviations or uppercase model codes like HPDI/CRDI/MPFI
        if tok.isupper() and len(tok) <= 6:
            continue
        vowels = sum(1 for ch in tl if ch in "aeiouy")
        # Long word (>= 6 chars) with 0 vowels OR >= 6 consecutive consonants is keyboard mash (e.g. "asdfghj", "bcdfgh")
        if (len(tl) >= 6 and vowels == 0) or re.search(r"[bcdfghjklmnpqrstvwxz]{6,}", tl):
            gibberish_hits += 1
        elif tl in {"asdf", "asdfg", "asdfgh", "qwert", "qwerty", "zxcv", "zxcvb", "zxcvbn", "hjkl"}:
            gibberish_hits += 1

    # Also check title specifically if all meaningful alphabetic tokens look like mash
    title_alpha_tokens = re.findall(r"[A-Za-z]{2,}", title_clean)
    has_non_ascii_letters = bool(re.search(r"[\u0900-\u097F\u0C80-\u0CFF]", title_clean))
    if not has_non_ascii_letters and title_alpha_tokens:
        all_title_mash = all(
            (len(t) >= 5 and sum(1 for c in t.lower() if c in "aeiouy") == 0)
            or bool(re.search(r"[bcdfghjklmnpqrstvwxz]{5,}", t.lower()))
            or t.lower() in MEANINGLESS_STUB_TITLES
            for t in title_alpha_tokens
        )
        if all_title_mash:
            gibberish_hits += 2

    if gibberish_hits >= 1:
        return {
            "valid": False,
            "issue": "gibberish",
            "reason": "Listing title or description contains random/gibberish text instead of valid agricultural details.",
        }

    # 5. Excessive punctuation/symbol ratio
    alpha_num_count = len(re.findall(r"[A-Za-z0-9\u0900-\u097F\u0C80-\u0CFF]", combined))
    non_space_count = len(re.sub(r"\s+", "", combined))
    if non_space_count >= 8 and (alpha_num_count / non_space_count) < 0.45:
        return {
            "valid": False,
            "issue": "gibberish",
            "reason": "Listing text contains excessive non-alphanumeric symbols or meaningless characters.",
        }

    return {"valid": True, "issue": None, "reason": "Text metadata appears valid."}


def decode_image_input(image_data: str, allowed_root: Optional[Path] = None) -> Image.Image:
    """Decodes base64 data URI, raw base64, or a safe local workspace asset path into an RGB PIL Image."""
    if not image_data or not isinstance(image_data, str):
        raise ValueError("No image data provided.")

    raw = image_data.strip()

    # 1. Handle data URL: data:image/png;base64,...
    if raw.startswith("data:image/"):
        if ";base64," not in raw:
            raise ValueError("Unsupported data URL encoding; base64 is required.")
        _, b64_part = raw.split(";base64,", 1)
        try:
            image_bytes = base64.b64decode(b64_part, validate=True)
        except Exception as exc:
            raise ValueError(f"Invalid base64 image payload: {exc}") from exc
        return _open_pil_rgb(image_bytes)

    # 2. Handle relative workspace frontend image path (e.g. "images/Mahindra Tractor...")
    if not raw.startswith(("http://", "https://")) and len(raw) < 512:
        candidate_rel = raw.lstrip("/").replace("\\", "/")
        if ".." in Path(candidate_rel).parts:
            raise ValueError("Directory traversal is not permitted in image paths.")
        search_roots = [allowed_root] if allowed_root else []
        default_frontend = Path(__file__).resolve().parent.parent / "frontend"
        default_smartfarm = Path(__file__).resolve().parent.parent / "smartfarm" / "public"
        search_roots.extend([default_frontend, default_smartfarm])

        for root in search_roots:
            if not root:
                continue
            target = (root / candidate_rel).resolve()
            if root.resolve() in target.parents and target.is_file():
                return _open_pil_rgb(target.read_bytes())

    # 3. Try raw base64 string (without data URL prefix)
    if len(raw) > 128 and not raw.startswith(("http://", "https://")):
        try:
            image_bytes = base64.b64decode(raw, validate=True)
            return _open_pil_rgb(image_bytes)
        except Exception as exc:
            raise ValueError(f"Unrecognized image format or unreadable path: {exc}") from exc

    raise ValueError(
        "Unsupported image source. Upload PNG, JPEG, or WebP image data directly for local AI verification."
    )


def _open_pil_rgb(image_bytes: bytes) -> Image.Image:
    if not image_bytes:
        raise ValueError("Uploaded image file is empty.")
    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            img.load()
            if img.mode in ("RGBA", "LA", "P"):
                background = Image.new("RGB", img.size, (255, 255, 255))
                converted = img.convert("RGBA")
                background.paste(converted, mask=converted.split()[-1])
                return background
            return img.convert("RGB")
    except (UnidentifiedImageError, OSError, SyntaxError) as exc:
        raise ValueError(f"Uploaded file is not a valid readable image: {exc}") from exc


@dataclass
class VerificationResult:
    status: str  # "approved" | "rejected" | "manual_review"
    confidence: float
    detected_category: str
    reason: str
    model: str = MODEL_NAME
    scores: Dict[str, Any] = field(default_factory=dict)
    inference_ms: int = 0
    image_hashes: List[Dict[str, Any]] = field(default_factory=list)
    duplicate_within_upload: bool = False


class ClipMachineryVerifier:
    def __init__(self, model_name: str = MODEL_NAME):
        self.model_name = model_name
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        if self.device == "cpu":
            raw_threads = os.environ.get("AI_TORCH_THREADS", "").strip()
            target_threads = int(raw_threads) if raw_threads.isdigit() else min(8, max(2, os.cpu_count() or 4))
            try:
                torch.set_num_threads(target_threads)
            except Exception:
                pass
        self.model: Optional[CLIPModel] = None
        self.processor: Optional[CLIPProcessor] = None
        self.proto_keys: List[str] = []
        self.proto_canonical: List[str] = []
        self.proto_is_agri: List[bool] = []
        self.proto_descriptions: Dict[str, str] = {}
        self.text_features: Optional[torch.Tensor] = None
        self.domain_text_features: Optional[torch.Tensor] = None
        self.generic_unrelated_feature: Optional[torch.Tensor] = None
        self.logit_scale: float = 100.0
        self.loaded: bool = False
        self.load_error: Optional[str] = None

    def load(self) -> None:
        started = time.perf_counter()
        logger.info("Loading local CLIP model %s on device=%s...", self.model_name, self.device)
        try:
            # Prefer offline local cache first so service runs cleanly with zero external calls
            try:
                self.processor = CLIPProcessor.from_pretrained(self.model_name, local_files_only=True)
                self.model = CLIPModel.from_pretrained(
                    self.model_name,
                    local_files_only=True,
                    low_cpu_mem_usage=True,
                )
            except Exception as local_exc:
                logger.warning(
                    "Local CLIP cache incomplete (%s); downloading model into local Hugging Face cache...",
                    local_exc,
                )
                self.processor = CLIPProcessor.from_pretrained(self.model_name)
                self.model = CLIPModel.from_pretrained(
                    self.model_name,
                    low_cpu_mem_usage=True,
                )

            self.model.to(self.device)
            self.model.eval()
            with torch.no_grad():
                self.logit_scale = float(self.model.logit_scale.exp().item())
            self._precompute_category_embeddings()
            self.loaded = True
            self.load_error = None
            logger.info(
                "CLIP model %s loaded and ready in %.2fs.",
                self.model_name,
                time.perf_counter() - started,
            )
        except Exception as exc:
            self.loaded = False
            self.load_error = str(exc)
            logger.exception("Failed to load CLIP model %s: %s", self.model_name, exc)
            raise

    def _encode_texts(self, prompts: List[str]) -> torch.Tensor:
        inputs = self.processor(
            text=prompts,
            return_tensors="pt",
            padding=True,
            truncation=True,
            max_length=77,
        )
        inputs = {k: v.to(self.device) for k, v in inputs.items()}
        with torch.no_grad():
            features = self.model.get_text_features(**inputs)
            features = features / features.norm(dim=-1, keepdim=True)
        return features

    def _precompute_category_embeddings(self) -> None:
        proto_keys: List[str] = []
        proto_canonical: List[str] = []
        proto_is_agri: List[bool] = []
        proto_descriptions: Dict[str, str] = {}
        averaged_embeddings: List[torch.Tensor] = []

        for proto_key, canonical_cat, prompts in AGRI_PROTOTYPES:
            emb = self._encode_texts(prompts).mean(dim=0)
            emb = emb / emb.norm()
            proto_keys.append(proto_key)
            proto_canonical.append(canonical_cat)
            proto_is_agri.append(True)
            proto_descriptions[proto_key] = canonical_cat
            averaged_embeddings.append(emb)

        for neg_key, (readable_desc, prompts) in PROHIBITED_GROUPS.items():
            emb = self._encode_texts(prompts).mean(dim=0)
            emb = emb / emb.norm()
            proto_keys.append(neg_key)
            proto_canonical.append(neg_key)
            proto_is_agri.append(False)
            proto_descriptions[neg_key] = readable_desc
            averaged_embeddings.append(emb)

        self.proto_keys = proto_keys
        self.proto_canonical = proto_canonical
        self.proto_is_agri = proto_is_agri
        self.proto_descriptions = proto_descriptions
        self.text_features = torch.stack(averaged_embeddings, dim=0)

        # Text-domain embeddings for checking metadata ("Other Machinery" anti-bypass & spam check)
        agri_domain_emb = self._encode_texts([
            "agricultural farm machinery, tractor, harvester, sprayer, irrigation water pump, cultivator, plough, or farming equipment",
            "farming implement or agriculture equipment rented by farmers for crop cultivation and harvesting",
        ]).mean(dim=0)
        agri_domain_emb = agri_domain_emb / agri_domain_emb.norm()

        non_agri_domain_emb = self._encode_texts([
            "consumer electronics, mobile smartphone, laptop, television, home appliance, sofa, clothing, or toy",
            "passenger road car, commuter motorcycle, restaurant food, grocery, or non-agricultural product",
        ]).mean(dim=0)
        non_agri_domain_emb = non_agri_domain_emb / non_agri_domain_emb.norm()

        self.domain_text_features = torch.stack([agri_domain_emb, non_agri_domain_emb], dim=0)
        self.generic_unrelated_feature = self._encode_texts([
            "a photograph of a consumer product, phone, motorcycle, car, furniture, indoor room, toy, or person unrelated to farming"
        ])[0]

    def _encode_images_batch(self, images: List[Image.Image]) -> torch.Tensor:
        if not images:
            return torch.empty((0, 0), device=self.device)
        resized = []
        for image in images:
            w, h = image.size
            if max(w, h) > 640:
                copy_img = image.copy()
                copy_img.thumbnail((640, 640), Image.Resampling.BILINEAR)
                resized.append(copy_img)
            else:
                resized.append(image)
        inputs = self.processor(images=resized, return_tensors="pt")
        inputs = {k: v.to(self.device) for k, v in inputs.items()}
        with torch.no_grad():
            features = self.model.get_image_features(**inputs)
            features = features / features.norm(dim=-1, keepdim=True)
        return features

    def _encode_image(self, image: Image.Image) -> torch.Tensor:
        return self._encode_images_batch([image])[0]

    def _detect_claimed_text_categories(self, title: str, description: str) -> List[str]:
        haystack = f"{title} {description}".lower()
        found: List[str] = []
        for cat_name, keywords in DISTINCT_TYPE_KEYWORDS.items():
            if any(re.search(rf"\b{re.escape(kw)}\b", haystack) for kw in keywords):
                found.append(cat_name)
        return found

    def _encode_listing_text_bundle(
        self, title: str, description: str, canonical_selected: str
    ) -> Tuple[float, float, torch.Tensor]:
        """Encodes domain check prompt & listing alignment prompt together in one CLIP text pass."""
        snippet = f"{title.strip()}. {(description or '').strip()[:220]}".strip(". ")
        domain_prompt = f"product listing description: {snippet}"
        listing_prompt = f"a photograph of {canonical_selected} agricultural equipment: {title.strip()}"
        if description and description.strip():
            listing_prompt += f". {description.strip()[:180]}"

        text_feats = self._encode_texts([domain_prompt, listing_prompt])
        cos_pair = (text_feats[0] @ self.domain_text_features.T).cpu()
        probs = (cos_pair * 22.0).softmax(dim=0).tolist()
        return float(probs[0]), float(cos_pair[0].item()), text_feats[1]

    def _check_text_domain_clip(self, title: str, description: str) -> Tuple[float, float]:
        """Uses CLIP text embeddings to judge whether listing text describes agriculture vs consumer goods."""
        snippet = f"{title.strip()}. {(description or '').strip()[:220]}".strip(". ")
        txt_feat = self._encode_texts([f"product listing description: {snippet}"])[0]
        cos_pair = (txt_feat @ self.domain_text_features.T).cpu()
        probs = (cos_pair * 22.0).softmax(dim=0).tolist()
        return float(probs[0]), float(cos_pair[0].item())

    def _verify_single_image(
        self,
        image: Image.Image,
        img_stats: Dict[str, Any],
        title: str,
        description: str,
        canonical_selected: str,
        thresholds: Dict[str, float],
        claimed_from_text: List[str],
        text_agri_prob: float,
        precomputed_image_feat: Optional[torch.Tensor] = None,
        listing_prompt_feat: Optional[torch.Tensor] = None,
    ) -> VerificationResult:
        started = time.perf_counter()

        # Check invalid dimensions or blank solid-color images first
        if min(img_stats["width"], img_stats["height"]) < thresholds["min_image_dim"]:
            return VerificationResult(
                status="rejected",
                confidence=0.95,
                detected_category="invalid small image",
                reason=(
                    f"Image rejected: uploaded photo resolution ({img_stats['width']}x{img_stats['height']}) "
                    "is too small to verify agricultural machinery."
                ),
                scores={
                    "image_stats": img_stats,
                    "score_explanation": "Rejected by minimum resolution check before CLIP similarity scoring.",
                },
                inference_ms=int((time.perf_counter() - started) * 1000),
            )

        if img_stats["pixel_std"] < thresholds["min_image_std"]:
            return VerificationResult(
                status="rejected",
                confidence=0.96,
                detected_category="blank or solid-color image",
                reason="Image rejected: uploaded file appears to be blank, solid color, or lacks visible equipment.",
                scores={
                    "image_stats": img_stats,
                    "score_explanation": "Rejected because image pixel variance is too low (blank/solid frame).",
                },
                inference_ms=int((time.perf_counter() - started) * 1000),
            )

        # Encode image via CLIP ViT-L/14 (or reuse batched embedding)
        image_feat = precomputed_image_feat if precomputed_image_feat is not None else self._encode_image(image)
        cos_sims = (image_feat @ self.text_features.T).cpu().tolist()

        # Max-pool cosine similarity per canonical category before softmax
        # so multi-prototype categories (e.g. Other Machinery) don't artificially inflate probability!
        canon_cos: Dict[str, float] = {}
        canon_is_agri: Dict[str, bool] = {}
        canon_desc: Dict[str, str] = {}
        for idx, canon_cat in enumerate(self.proto_canonical):
            c = float(cos_sims[idx])
            if canon_cat not in canon_cos or c > canon_cos[canon_cat]:
                canon_cos[canon_cat] = c
                canon_is_agri[canon_cat] = self.proto_is_agri[idx]
                canon_desc[canon_cat] = self.proto_descriptions[self.proto_keys[idx]]

        ordered_canons = list(canon_cos.keys())
        cos_tensor = torch.tensor([canon_cos[c] for c in ordered_canons], dtype=torch.float32)
        probs = (cos_tensor * self.logit_scale).softmax(dim=0).tolist()

        agri_scores: Dict[str, float] = {}
        unrelated_scores: Dict[str, float] = {}
        for i, canon_cat in enumerate(ordered_canons):
            p = float(probs[i])
            if canon_is_agri[canon_cat]:
                agri_scores[canon_cat] = p
            else:
                unrelated_scores[canon_cat] = p

        total_agri_prob = sum(agri_scores.values())
        total_unrelated_prob = sum(unrelated_scores.values())

        top_agri_cat, top_agri_prob = max(agri_scores.items(), key=lambda kv: kv[1])
        top_unrel_key, top_unrel_prob = max(unrelated_scores.items(), key=lambda kv: kv[1])
        top_unrel_desc = canon_desc.get(top_unrel_key, "non-agricultural product")

        selected_cat_prob = agri_scores.get(canonical_selected, 0.0)
        max_agri_cos = max(canon_cos[c] for c in agri_scores)
        top_unrel_cos = max(canon_cos[c] for c in unrelated_scores)

        # Listing metadata vs image semantic alignment (reuse listing prompt + precomputed generic unrelated embedding)
        if listing_prompt_feat is None:
            listing_prompt = f"a photograph of {canonical_selected} agricultural equipment: {title.strip()}"
            if description and description.strip():
                listing_prompt += f". {description.strip()[:180]}"
            listing_prompt_feat = self._encode_texts([listing_prompt])[0]

        generic_feat = self.generic_unrelated_feature
        if generic_feat is None:
            generic_feat = self._encode_texts([
                "a photograph of a consumer product, phone, motorcycle, car, furniture, indoor room, toy, or person unrelated to farming"
            ])[0]

        meta_features = torch.stack([listing_prompt_feat, generic_feat], dim=0)
        meta_cos = (image_feat @ meta_features.T).cpu()
        listing_cos = float(meta_cos[0].item())
        meta_pair_probs = (meta_cos * self.logit_scale).softmax(dim=0).tolist()
        listing_align_prob = float(meta_pair_probs[0])

        text_contradicts_image = bool(
            claimed_from_text
            and all(not are_categories_compatible(claimed, top_agri_cat) for claimed in claimed_from_text)
            and total_agri_prob >= 0.65
        )
        text_contradicts_selected = bool(
            claimed_from_text
            and canonical_selected != "Other Machinery"
            and all(not are_categories_compatible(claimed, canonical_selected) for claimed in claimed_from_text)
        )

        inference_ms = int((time.perf_counter() - started) * 1000)

        scores_payload = {
            "agricultural_probability": round(total_agri_prob, 4),
            "unrelated_probability": round(total_unrelated_prob, 4),
            "top_agri_category": top_agri_cat,
            "top_agri_probability": round(top_agri_prob, 4),
            "selected_category": canonical_selected,
            "selected_category_probability": round(selected_cat_prob, 4),
            "listing_alignment_probability": round(listing_align_prob, 4),
            "listing_cosine_similarity": round(listing_cos, 4),
            "max_agri_cosine_similarity": round(max_agri_cos, 4),
            "top_unrelated_cosine_similarity": round(top_unrel_cos, 4),
            "top_unrelated_class": top_unrel_key,
            "top_unrelated_probability": round(top_unrel_prob, 4),
            "text_agri_probability": round(text_agri_prob, 4),
            "score_explanation": (
                f"CLIP heuristic similarity indicator (not a guaranteed probability): "
                f"agri max cosine {max_agri_cos:.3f} (threshold {thresholds['agri_approve_min_cos']:.3f}) "
                f"vs unrelated max cosine {top_unrel_cos:.3f}; listing alignment cosine {listing_cos:.3f}; "
                f"normalized agri share {round(total_agri_prob * 100, 1)}%."
            ),
            "thresholds": thresholds,
            "agri_breakdown": {k: round(v, 4) for k, v in sorted(agri_scores.items(), key=lambda x: -x[1])},
        }

        # Case A: Clearly non-agricultural / unrelated product, car/bike, phone, TV, furniture, toy, construction, graphic -> REJECT
        if (
            total_unrelated_prob >= thresholds["reject_unrelated_prob"]
            or (top_unrel_prob >= thresholds["reject_top_unrelated_prob"] and total_agri_prob < 0.50)
            or (max_agri_cos < thresholds["agri_reject_max_cos"] and listing_cos < 0.175)
            or (top_unrel_cos > max_agri_cos + 0.012 and total_unrelated_prob >= 0.45)
        ):
            confidence = round(min(0.99, max(total_unrelated_prob, top_unrel_prob, 1.0 - total_agri_prob)), 4)
            return VerificationResult(
                status="rejected",
                confidence=confidence,
                detected_category=top_unrel_desc,
                reason=(
                    f"Image rejected: visual content appears to be {top_unrel_desc} "
                    f"rather than agricultural machinery ({round(confidence * 100, 1)}% confidence)."
                ),
                scores=scores_payload,
                inference_ms=inference_ms,
            )

        # Case B: Strict "Other Machinery" check (prevent bypass using "Other Machinery")
        if canonical_selected == "Other Machinery":
            other_cos_ok = max_agri_cos >= thresholds["other_approve_min_cos"]
            other_prob_ok = total_agri_prob >= thresholds["other_approve_prob"]
            other_text_ok = text_agri_prob >= thresholds["text_agri_approve_prob"] or bool(claimed_from_text)
            if other_prob_ok and other_cos_ok and listing_align_prob >= thresholds["listing_align_approve_prob"] and other_text_ok:
                confidence = round(min(0.99, 0.60 * total_agri_prob + 0.25 * listing_align_prob + 0.15 * text_agri_prob), 4)
                return VerificationResult(
                    status="approved",
                    confidence=confidence,
                    detected_category=top_agri_cat,
                    reason=(
                        f"Approved: verified genuine agricultural equipment ({top_agri_cat}) under Other Machinery "
                        f"matching '{title.strip()}'."
                    ),
                    scores=scores_payload,
                    inference_ms=inference_ms,
                )
            if total_agri_prob >= 0.48 and text_agri_prob >= 0.35:
                return VerificationResult(
                    status="manual_review",
                    confidence=round(total_agri_prob, 4),
                    detected_category=top_agri_cat,
                    reason=(
                        "Sent for Admin review: listing uses 'Other Machinery' and requires manual verification "
                        f"of visual/text agricultural relevance ({round(total_agri_prob * 100, 1)}% agri score)."
                    ),
                    scores=scores_payload,
                    inference_ms=inference_ms,
                )
            confidence = round(max(1.0 - total_agri_prob, 1.0 - text_agri_prob), 4)
            return VerificationResult(
                status="rejected",
                confidence=min(0.95, confidence),
                detected_category=top_unrel_desc,
                reason=(
                    "Rejected: selecting 'Other Machinery' requires genuine agricultural equipment and clear farming details."
                ),
                scores=scores_payload,
                inference_ms=inference_ms,
            )

        # Case C: Category match check
        category_matches = (
            are_categories_compatible(top_agri_cat, canonical_selected)
            or selected_cat_prob >= thresholds["category_match_min_prob"]
        )

        if total_agri_prob >= 0.65 and not category_matches:
            return VerificationResult(
                status="manual_review",
                confidence=round(top_agri_prob, 4),
                detected_category=top_agri_cat,
                reason=(
                    f"Sent for Admin review: image looks like '{top_agri_cat}' "
                    f"({round(top_agri_prob * 100, 1)}% probability), which does not match "
                    f"the selected category '{canonical_selected}'."
                ),
                scores=scores_payload,
                inference_ms=inference_ms,
            )

        # Case D: Title/description vs image or category contradiction
        if text_contradicts_image or text_contradicts_selected:
            return VerificationResult(
                status="manual_review",
                confidence=round(min(total_agri_prob, listing_align_prob), 4),
                detected_category=top_agri_cat,
                reason=(
                    f"Sent for Admin review: listing title/description keywords ({', '.join(claimed_from_text)}) "
                    f"conflict with the image classification ('{top_agri_cat}') or category ('{canonical_selected}')."
                ),
                scores=scores_payload,
                inference_ms=inference_ms,
            )

        # Case E: High-confidence genuine agricultural machinery matching metadata -> APPROVED
        if (
            total_agri_prob >= thresholds["agri_approve_prob"]
            and max_agri_cos >= thresholds["agri_approve_min_cos"]
            and listing_align_prob >= thresholds["listing_align_approve_prob"]
            and category_matches
        ):
            confidence = round(min(0.99, (0.65 * total_agri_prob + 0.35 * listing_align_prob)), 4)
            matched_label = canonical_selected if selected_cat_prob >= thresholds["category_match_min_prob"] else top_agri_cat
            return VerificationResult(
                status="approved",
                confidence=confidence,
                detected_category=matched_label,
                reason=(
                    f"Approved: image verified as agricultural machinery ({matched_label}) "
                    f"and matches listing '{title.strip()}'."
                ),
                scores=scores_payload,
                inference_ms=inference_ms,
            )

        # Case F: Uncertain / borderline / blurry / unclear agricultural photo -> ADMIN MANUAL REVIEW
        confidence = round(total_agri_prob, 4)
        return VerificationResult(
            status="manual_review",
            confidence=confidence,
            detected_category=top_agri_cat if total_agri_prob >= 0.40 else "Uncertain Equipment",
            reason=(
                f"Sent for Admin manual review: uncertain classification between agricultural machinery "
                f"('{top_agri_cat}', {round(total_agri_prob * 100, 1)}%) and other subjects "
                f"('{top_unrel_desc}', {round(total_unrelated_prob * 100, 1)}%)."
            ),
            scores=scores_payload,
            inference_ms=inference_ms,
        )

    def verify(
        self,
        images: List[Image.Image] | Image.Image,
        title: str,
        description: str,
        selected_category: str,
        brand: str = "",
        model: str = "",
    ) -> VerificationResult:
        if not self.loaded or self.model is None or self.text_features is None:
            raise RuntimeError("CLIP model is not loaded.")

        started = time.perf_counter()
        thresholds = get_thresholds()
        canonical_selected = canonicalize_category(selected_category)
        enriched_title = " ".join(part for part in [brand.strip(), model.strip(), title.strip()] if part)

        image_list = images if isinstance(images, list) else [images]
        if not image_list:
            return VerificationResult(
                status="rejected",
                confidence=0.99,
                detected_category="missing image",
                reason="Listing blocked: at least one real product image is required for AI verification.",
                inference_ms=0,
            )

        # Compute hashes and check for duplicate images inside the multi-photo submission
        image_hashes: List[Dict[str, Any]] = []
        seen_shas = set()
        duplicate_within_upload = False
        for img in image_list:
            stats = compute_image_hashes(img)
            if stats["sha256"] in seen_shas:
                duplicate_within_upload = True
            seen_shas.add(stats["sha256"])
            image_hashes.append(stats)

        # 1. Text validation + batched domain & listing alignment text encoding (single text pass)
        text_check = analyze_listing_text(title, description)
        text_agri_prob, text_agri_cos, listing_prompt_feat = self._encode_listing_text_bundle(
            enriched_title or title, description, canonical_selected
        )
        claimed_from_text = self._detect_claimed_text_categories(enriched_title, description)

        # Batch-encode all non-blank/valid-dimension images in a single CLIP vision forward pass
        valid_indices = [
            idx for idx, stats in enumerate(image_hashes)
            if min(stats["width"], stats["height"]) >= thresholds["min_image_dim"]
            and stats["pixel_std"] >= thresholds["min_image_std"]
        ]
        batched_image_feats: Dict[int, torch.Tensor] = {}
        if valid_indices:
            batch_tensors = self._encode_images_batch([image_list[idx] for idx in valid_indices])
            for pos, orig_idx in enumerate(valid_indices):
                batched_image_feats[orig_idx] = batch_tensors[pos]

        # Inspect first image so we have image diagnostics even when rejecting text/mismatch
        primary_res = self._verify_single_image(
            image_list[0],
            image_hashes[0],
            enriched_title or title,
            description,
            canonical_selected,
            thresholds,
            claimed_from_text,
            text_agri_prob,
            precomputed_image_feat=batched_image_feats.get(0),
            listing_prompt_feat=listing_prompt_feat,
        )

        if not text_check["valid"]:
            return VerificationResult(
                status="rejected",
                confidence=0.95,
                detected_category=text_check.get("prohibited_label") or primary_res.detected_category,
                reason=text_check["reason"],
                scores={
                    **primary_res.scores,
                    "text_validation": text_check,
                    "text_agri_cosine": round(text_agri_cos, 4),
                    "score_explanation": primary_res.scores.get("score_explanation")
                        or "Rejected due to text metadata validation policy.",
                },
                inference_ms=int((time.perf_counter() - started) * 1000),
                image_hashes=image_hashes,
                duplicate_within_upload=duplicate_within_upload,
            )

        # If text strongly looks like a non-agricultural consumer item under CLIP text domain too
        if (1.0 - text_agri_prob) >= thresholds["text_reject_unrelated_prob"] and not claimed_from_text:
            return VerificationResult(
                status="rejected",
                confidence=round(1.0 - text_agri_prob, 4),
                detected_category="misleading or non-agricultural description",
                reason=(
                    "Rejected: listing title and description do not describe genuine agricultural machinery "
                    "or farming equipment."
                ),
                scores={
                    **primary_res.scores,
                    "text_agri_cosine": round(text_agri_cos, 4),
                },
                inference_ms=int((time.perf_counter() - started) * 1000),
                image_hashes=image_hashes,
                duplicate_within_upload=duplicate_within_upload,
            )

        # Verify remaining uploaded images (reusing batched CLIP embeddings)
        all_results: List[VerificationResult] = [primary_res]
        for idx in range(1, len(image_list)):
            all_results.append(
                self._verify_single_image(
                    image_list[idx],
                    image_hashes[idx],
                    enriched_title or title,
                    description,
                    canonical_selected,
                    thresholds,
                    claimed_from_text,
                    text_agri_prob,
                    precomputed_image_feat=batched_image_feats.get(idx),
                    listing_prompt_feat=listing_prompt_feat,
                )
            )

        total_ms = int((time.perf_counter() - started) * 1000)

        # Any rejected image rejects the whole listing
        rejected = [r for r in all_results if r.status == "rejected"]
        if rejected:
            worst = max(rejected, key=lambda r: r.confidence)
            idx = all_results.index(worst) + 1
            prefix = f"Photo #{idx}: " if len(all_results) > 1 else ""
            return VerificationResult(
                status="rejected",
                confidence=worst.confidence,
                detected_category=worst.detected_category,
                reason=f"{prefix}{worst.reason}",
                scores={**worst.scores, "images_checked": len(all_results)},
                inference_ms=total_ms,
                image_hashes=image_hashes,
                duplicate_within_upload=duplicate_within_upload,
            )

        # Any uncertain/mismatch image sends the listing to Admin manual review
        reviews = [r for r in all_results if r.status == "manual_review"]
        if reviews:
            first_review = reviews[0]
            idx = all_results.index(first_review) + 1
            prefix = f"Photo #{idx}: " if len(all_results) > 1 else ""
            return VerificationResult(
                status="manual_review",
                confidence=first_review.confidence,
                detected_category=first_review.detected_category,
                reason=f"{prefix}{first_review.reason}",
                scores={**first_review.scores, "images_checked": len(all_results)},
                inference_ms=total_ms,
                image_hashes=image_hashes,
                duplicate_within_upload=duplicate_within_upload,
            )

        # All images approved
        min_conf = min(r.confidence for r in all_results)
        return VerificationResult(
            status="approved",
            confidence=min_conf,
            detected_category=primary_res.detected_category,
            reason=primary_res.reason,
            scores={**primary_res.scores, "images_checked": len(all_results)},
            inference_ms=total_ms,
            image_hashes=image_hashes,
            duplicate_within_upload=duplicate_within_upload,
        )


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    verifier = ClipMachineryVerifier()
    verifier.load()
    sample_dir = Path(__file__).resolve().parent.parent / "frontend" / "images"
    tests = [
        ("Mahindra Tractor in Sunny Fields.png", "Mahindra 575 DI Tractor", "45 HP diesel tractor for plowing", "Tractor"),
        ("8. Combine Harvester Working, Uses, and Importance-min (1)_0.jpg.jpeg", "Claas Combine Harvester", "Paddy harvester for farm", "Harvester"),
        ("Walk-Behind-Power-Tiller.jpg", "VST Shakti Power Tiller", "Walk behind tiller for paddy", "Power Tiller"),
        ("Tractor-Mounted-Rotavator.jpg", "6ft Rotavator", "Rotary tiller farm implement", "Tiller / Rotavator"),
        ("Areca Palm Orchard Sprayer in Mist.png", "Adike Mist Sprayer", "Areca orchard high pressure sprayer", "Adike (Arecanut) Sprayer"),
        ("Agricultural Drone Spraying Green Crops.png", "16L Spraying Drone", "Agricultural UAV crop spraying drone", "Agricultural Drone"),
        ("trailer.jpg", "Heavy Hydraulic Trailer", "Tractor tipping trolley for farm haulage", "Trailer"),
        ("plough.jpg", "3 Bottom MB Plough", "Heavy duty tractor plough for soil preparation", "Other Machinery"),
        ("harrow.jpg", "Offset Disc Harrow", "Heavy duty farm disc harrow implement", "Other Machinery"),
        ("agrimach-icon.png", "Tractor", "Graphic logo", "Tractor"),
        ("Mahindra Tractor in Sunny Fields.png", "16L Crop Drone", "Aerial spraying drone", "Agricultural Drone"),
        ("Mahindra Tractor in Sunny Fields.png", "asdfghjkl qwert", "xxxxxx zzzzz", "Tractor"),
        ("Mahindra Tractor in Sunny Fields.png", "iPhone 15 Pro Max", "Brand new smartphone 256GB", "Other Machinery"),
    ]
    for filename, title, desc, cat in tests:
        fpath = sample_dir / filename
        if fpath.exists():
            img = _open_pil_rgb(fpath.read_bytes())
            res = verifier.verify(img, title, desc, cat)
            print(f"[{res.status.upper():13}] ({res.confidence:.2f}, {res.inference_ms}ms) {filename} as '{cat}' -> detected='{res.detected_category}' | {res.reason}")
