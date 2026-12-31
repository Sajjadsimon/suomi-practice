"""
Validate or inspect content.json for Suomi Practice PWA.
When you share your Text / Word / Markdown file with ~500 exchanges,
we can adapt or run a parser to output data/content.json matching this schema.
"""

import json
import sys
from pathlib import Path


def validate(path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    assert isinstance(data.get("points"), list), "Missing 'points' list"
    assert isinstance(data.get("exchanges"), list), "Missing 'exchanges' list"

    point_ids = {p["id"] for p in data["points"]}
    missing_refs = []
    for ex in data["exchanges"]:
        for key in ("id", "category", "subject", "question", "answer"):
            assert key in ex, f"Exchange missing '{key}': {ex}"
        for pid in ex.get("pointIds", []):
            if pid not in point_ids:
                missing_refs.append((ex["id"], pid))

    print(f"Valid! {len(data['exchanges'])} exchanges, {len(data['points'])} key points.")
    if missing_refs:
        print(f"Warning: {len(missing_refs)} missing pointId references: {missing_refs[:5]}")


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "data" / "content.json"
    validate(target)
