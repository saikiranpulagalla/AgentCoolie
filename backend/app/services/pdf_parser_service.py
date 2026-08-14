"""Isolated PDF extraction with a hard process timeout."""

from __future__ import annotations

import asyncio
import json
import os
import sys
import tempfile
from pathlib import Path
from typing import Any

from app.core.config import settings


async def extract_pdf_bytes_isolated(
    pdf_bytes: bytes,
    *,
    max_chars: int = 50_000,
    max_pages: int = 25,
) -> dict[str, Any]:
    if not pdf_bytes.startswith(b"%PDF-"):
        raise ValueError("Attachment is not a valid PDF")
    if len(pdf_bytes) > max(1, int(settings.MAX_UPLOAD_BYTES or 1)):
        raise ValueError("PDF attachment exceeds the configured upload limit")

    max_chars = max(1_000, min(int(max_chars), int(settings.MAX_ATTACHMENT_CONTEXT_CHARS or 60_000)))
    max_pages = max(1, min(int(max_pages), 100))
    worker_path = Path(__file__).resolve().parent.parent / "workers" / "pdf_extract_worker.py"
    temp_path = ""
    try:
        with tempfile.NamedTemporaryFile(prefix="agentcoolie-pdf-", suffix=".pdf", delete=False) as handle:
            handle.write(pdf_bytes)
            temp_path = handle.name

        process = await asyncio.create_subprocess_exec(
            sys.executable,
            str(worker_path),
            temp_path,
            str(max_chars),
            str(max_pages),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        try:
            stdout, stderr = await asyncio.wait_for(
                process.communicate(),
                timeout=max(5, int(settings.PDF_PARSE_TIMEOUT_SECONDS or 20)),
            )
        except asyncio.TimeoutError as e:
            process.kill()
            await process.communicate()
            raise TimeoutError("PDF parsing exceeded the configured time limit") from e

        if process.returncode != 0:
            error = stderr.decode("utf-8", errors="replace").strip()[:500]
            raise ValueError(error or "PDF parsing failed")
        result = json.loads(stdout.decode("utf-8"))
        if not isinstance(result, dict):
            raise ValueError("PDF parser returned an invalid response")
        return result
    finally:
        if temp_path:
            try:
                os.unlink(temp_path)
            except FileNotFoundError:
                pass
