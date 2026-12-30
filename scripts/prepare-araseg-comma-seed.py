#!/usr/bin/env python3
"""Create a deterministic multi-label comma annotation pilot from AraSeg PA train."""
from __future__ import annotations

import argparse
import collections
import csv
import json
import random
from pathlib import Path

EXCLUDED_SOURCES = {
    "ArabicMMLU", "BTEC", "Quran", "Hanging Odes",
    "Hanada Final Poems", "My Language Sings", "Spacetoon Songs",
}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--parquet", required=True, type=Path,
                        help="AraSeg PA train parquet file; never pass dev/test for training annotation.")
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--seed", type=int, default=20261230)
    parser.add_argument("--positive", type=int, default=120,
                        help="Comma events followed by an AraSeg sentence boundary.")
    parser.add_argument("--negative", type=int, default=240,
                        help="Comma events not followed by an AraSeg sentence boundary.")
    parser.add_argument("--context-window", type=int, default=28)
    args = parser.parse_args()

    try:
        import pyarrow.parquet as pq
    except ImportError as exc:
        raise SystemExit("Install the optional reader first: python -m pip install pyarrow") from exc

    rng = random.Random(args.seed)
    rows = pq.read_table(args.parquet).to_pylist()
    candidates: list[dict] = []

    for row in rows:
        if row["source"] in EXCLUDED_SOURCES:
            continue
        tokens = row["tokens"]
        labels = row["labels"]
        paragraph_ids = row["paragraph_ids"]
        sentence_ids = row["sent_ids"]
        for index, token in enumerate(tokens):
            if token not in {",", "،"}:
                continue
            lo = max(0, index - args.context_window)
            hi = min(len(tokens), index + args.context_window + 1)
            while lo < index and (paragraph_ids[lo] != paragraph_ids[index] or tokens[lo] == "\n"):
                lo += 1
            while hi > index + 1 and (paragraph_ids[hi - 1] != paragraph_ids[index] or tokens[hi - 1] == "\n"):
                hi -= 1
            left, right = tokens[lo:index], tokens[index + 1:hi]
            if not left or not right:
                continue
            candidates.append({
                "doc_id": row["doc_id"],
                "doc_name": row["doc_name"],
                "source": row["source"],
                "genre": row["genre"],
                "token_index": index,
                "sentence_id": sentence_ids[index],
                "gold_sentence_boundary_after": int(labels[index] == 1),
                "left_tokens": left,
                "right_tokens": right,
                "target_comma": token,
                "context": " ".join(left + [token] + right),
            })

    selected: list[dict] = []
    for label, target in ((1, args.positive), (0, args.negative)):
        by_genre: dict[str, list[dict]] = collections.defaultdict(list)
        for item in candidates:
            if item["gold_sentence_boundary_after"] == label:
                by_genre[item["genre"]].append(item)
        genres = sorted(by_genre)
        rng.shuffle(genres)
        chosen: list[dict] = []
        while len(chosen) < target:
            available = [genre for genre in genres if by_genre[genre]]
            if not available:
                break
            genre = available[len(chosen) % len(available)]
            chosen.append(by_genre[genre].pop(rng.randrange(len(by_genre[genre]))))
        selected.extend(chosen)

    rng.shuffle(selected)
    seen: set[tuple[str, int]] = set()
    unique: list[dict] = []
    for item in selected:
        key = (item["doc_id"], item["token_index"])
        if key in seen:
            continue
        seen.add(key)
        item["sample_id"] = f"ARACOMMA-{len(unique) + 1:04d}"
        unique.append(item)

    args.output_dir.mkdir(parents=True, exist_ok=True)
    jsonl_path = args.output_dir / "comma-annotation-seed.jsonl"
    csv_path = args.output_dir / "comma-annotation-template.csv"
    with jsonl_path.open("w", encoding="utf-8") as stream:
        for item in unique:
            stream.write(json.dumps(item, ensure_ascii=False) + "\n")

    columns = [
        "sample_id", "doc_id", "doc_name", "source", "genre",
        "gold_sentence_boundary_after", "context", "target_comma",
        "manual_roles", "confidence", "notes",
    ]
    with csv_path.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=columns)
        writer.writeheader()
        for item in unique:
            writer.writerow({column: item.get(column, "") for column in columns})

    print(json.dumps({
        "eligible_comma_events": len(candidates),
        "selected": len(unique),
        "gold_boundary_positive": sum(x["gold_sentence_boundary_after"] for x in unique),
        "gold_boundary_negative": sum(not x["gold_sentence_boundary_after"] for x in unique),
        "by_genre": dict(collections.Counter(x["genre"] for x in unique)),
        "by_source": dict(collections.Counter(x["source"] for x in unique)),
        "jsonl": str(jsonl_path),
        "csv": str(csv_path),
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
