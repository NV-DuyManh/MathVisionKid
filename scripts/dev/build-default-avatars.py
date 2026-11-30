"""Build Student avatar assets from the ten verified source PNGs (Pillow required)."""

import argparse
import hashlib
import io
import json
from pathlib import Path

from PIL import Image


IDS = ("star", "planet", "leaf", "rocket", "moon", "sun", "robot", "owl", "cat", "rabbit")
SIZE = 384
PADDING = 12
DESTINATION = Path(__file__).resolve().parents[2] / "apps/student-mobile/assets/default-avatars"


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def convert(source, entry):
    avatar_id = entry["id"]
    png = (source / f"{avatar_id}.png").read_bytes()
    if len(png) != entry["bytes"] or sha256(png) != entry["sha256"]:
        raise ValueError(f"Source checksum mismatch: {avatar_id}")
    with Image.open(io.BytesIO(png)) as original:
        if original.format != "PNG" or original.mode != "RGBA" or original.size != (1254, 1254):
            raise ValueError(f"Unexpected source image format or size: {avatar_id}")
        if original.getchannel("A").getextrema() != (0, 255):
            raise ValueError(f"Source alpha missing: {avatar_id}")
        original.thumbnail((SIZE - 2 * PADDING,) * 2, Image.Resampling.LANCZOS)
        framed = Image.new("RGBA", (SIZE, SIZE))
        framed.paste(original, ((SIZE - original.width) // 2, (SIZE - original.height) // 2))
        output = io.BytesIO()
        framed.save(output, "WEBP", quality=90, alpha_quality=100, method=6)
    return output.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Directory with the ten source PNGs and manifest.json")
    args = parser.parse_args()
    entries = json.loads((args.source / "manifest.json").read_text(encoding="utf-8"))["assets"]
    by_id = {entry["id"]: entry for entry in entries}
    if len(entries) != len(IDS) or set(by_id) != set(IDS):
        raise ValueError("The source manifest must contain the ten default avatar IDs")

    outputs = {}
    assets = []
    for avatar_id in IDS:
        source = by_id[avatar_id]
        name = f"avatar-{avatar_id}.webp"
        data = convert(args.source, source)
        outputs[name] = data
        assets.append({"id": avatar_id, "file": name, "bytes": len(data),
                       "sha256": sha256(data), "sourceSha256": source["sha256"]})
    DESTINATION.mkdir(parents=True, exist_ok=True)
    for name, data in outputs.items():
        (DESTINATION / name).write_bytes(data)
    manifest = {"size": SIZE, "format": "WebP with alpha", "assets": assets}
    (DESTINATION / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"Wrote {len(assets)} avatars ({sum(entry['bytes'] for entry in assets):,} bytes)")


if __name__ == "__main__":
    main()
