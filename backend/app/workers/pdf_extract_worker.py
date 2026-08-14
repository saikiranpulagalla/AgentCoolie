"""Standalone PDF extraction worker. Input is a bounded temporary file."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from pypdf import PdfReader


def main() -> int:
    if len(sys.argv) != 4:
        print("Expected PDF path, max characters, and max pages", file=sys.stderr)
        return 2
    path = Path(sys.argv[1]).resolve()
    max_chars = max(1_000, min(int(sys.argv[2]), 100_000))
    max_pages = max(1, min(int(sys.argv[3]), 100))
    with path.open("rb") as stream:
        if stream.read(5) != b"%PDF-":
            raise ValueError("Attachment is not a valid PDF")
        stream.seek(0)
        reader = PdfReader(stream, strict=False)
        if reader.is_encrypted:
            raise ValueError("Password-protected PDFs are not supported")
        page_count = len(reader.pages)
        pages_read = min(page_count, max_pages)
        parts: list[str] = []
        character_count = 0
        for page in reader.pages[:pages_read]:
            text = (page.extract_text() or "").strip()
            if text:
                remaining = max_chars - character_count
                parts.append(text[:remaining])
                character_count += len(parts[-1])
            if character_count >= max_chars:
                break
    joined = "\n\n".join(parts)[:max_chars].strip()
    print(json.dumps({
        "text": joined,
        "page_count": page_count,
        "pages_read": pages_read,
        "max_pages": max_pages,
        "max_chars": max_chars,
        "truncated": page_count > pages_read or character_count >= max_chars,
    }))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as error:
        print(str(error)[:500], file=sys.stderr)
        raise SystemExit(1)
