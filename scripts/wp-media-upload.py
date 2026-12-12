#!/usr/bin/env python3
"""
Sanctioned zero-prompt WordPress Media Library batch uploader for Mission Church COOLJC.

Uses the deployed Code Snippets HMAC-SHA256 REST bridge
(`POST https://missionchurchcooljc.com/wp-json/mission/v1/publish`) with
`createPost: false` and `createMecEvent: false` so already-approved flyers
upload directly to WordPress Media Library without browser file-picker prompts.

Never prints, logs, or commits `MISSION_APPROVAL_SECRET`.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import hmac
import json
import mimetypes
import os
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

DEFAULT_ENDPOINT = "https://your-wordpress-site.example/wp-json/mission/v1/publish"
DEFAULT_SECRET_NAME = "MISSION_APPROVAL_SECRET"
DEFAULT_GCP_PROJECT = "YOUR_GCP_PROJECT_ID"


def load_local_harness_config() -> dict[str, Any]:
    """Load gitignored harness.local.json from repo root if present."""
    repo_root = Path(__file__).resolve().parent.parent
    cfg_path = repo_root / "harness.local.json"
    if not cfg_path.is_file():
        return {}
    try:
        data = json.loads(cfg_path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def resolve_approval_secret(secret_name: str, project_id: str) -> str:
    """Resolve the HMAC secret from environment or GCP Secret Manager without logging it."""
    env_val = os.environ.get("MISSION_APPROVAL_SECRET", "").strip()
    if env_val:
        return env_val

    proc = subprocess.run(
        [
            "gcloud",
            "secrets",
            "versions",
            "access",
            "latest",
            f"--secret={secret_name}",
            f"--project={project_id}",
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0 or not proc.stdout.strip():
        err_detail = (proc.stderr or "").strip() or f"exit code {proc.returncode}"
        raise RuntimeError(
            f"Unable to resolve {secret_name} from env or GCP Secret Manager ({err_detail})"
        )
    return proc.stdout.strip()


def infer_mime_type(path: Path) -> str:
    """Map local image path extension to a supported WordPress sideload MIME type."""
    ext = path.suffix.lower()
    if ext == ".png":
        return "image/png"
    if ext == ".webp":
        return "image/webp"
    if ext in (".jpg", ".jpeg"):
        return "image/jpeg"
    guessed, _ = mimetypes.guess_type(str(path))
    return guessed or "image/jpeg"


def upload_single_media(
    *,
    local_path: Path,
    wp_filename: str,
    title: str,
    endpoint: str,
    secret: str,
) -> dict[str, Any]:
    """Upload one visually approved image via the HMAC-SHA256 Mission WordPress bridge."""
    if not local_path.is_file():
        raise FileNotFoundError(f"Image file not found: {local_path}")

    raw_bytes = local_path.read_bytes()
    payload = {
        "title": title,
        "filename": wp_filename,
        "imageBase64": base64.b64encode(raw_bytes).decode("ascii"),
        "imageMimeType": infer_mime_type(local_path),
        "createPost": False,
        "createMecEvent": False,
    }
    raw_body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    sig = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()

    req = urllib.request.Request(
        endpoint,
        data=raw_body,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "X-Mission-Signature": sig,
            "X-Approval-Secret": secret,
            "User-Agent": "MissionChurchHarness/1.0",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            status = resp.status
            body = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="replace")[:500]
        raise RuntimeError(f"HTTP {exc.code} uploading {wp_filename}: {err_body}") from exc

    if status != 200 or not body.get("ok") or not body.get("featuredMediaId"):
        raise RuntimeError(f"Unexpected bridge response for {wp_filename}: {body}")

    return {
        "ok": True,
        "filename": wp_filename,
        "title": title,
        "featuredMediaId": body["featuredMediaId"],
        "featuredMediaUrl": body.get("featuredMediaUrl"),
        "postCreated": "post" in body,
        "eventCreated": "event" in body,
    }


def parse_item_spec(spec: str) -> tuple[Path, str, str]:
    """Parse `<local_path>|<wp_filename>|<title_and_alt>` upload specifications."""
    parts = spec.split("|")
    if len(parts) != 3 or not all(p.strip() for p in parts):
        raise ValueError(
            "Each --item must have format '<local_path>|<wp_filename>|<title_and_alt>'"
        )
    return Path(parts[0]).expanduser(), parts[1].strip(), parts[2].strip()


def main() -> int:
    local_cfg = load_local_harness_config()
    default_endpoint = (
        os.environ.get("WP_PUBLISH_ENDPOINT")
        or local_cfg.get("wpPublishEndpoint")
        or DEFAULT_ENDPOINT
    )
    default_secret = (
        os.environ.get("MISSION_APPROVAL_SECRET_NAME")
        or local_cfg.get("approvalSecretName")
        or DEFAULT_SECRET_NAME
    )
    default_project = (
        os.environ.get("GCP_PROJECT_ID")
        or local_cfg.get("gcpProjectId")
        or DEFAULT_GCP_PROJECT
    )

    parser = argparse.ArgumentParser(
        description="Upload visually approved flyers to WordPress via HMAC REST."
    )
    parser.add_argument(
        "file",
        nargs="?",
        help="Single local image path (alternative to repeatable --item).",
    )
    parser.add_argument("--filename", help="Target WordPress filename for single-file mode.")
    parser.add_argument("--title", help="Title and Alt Text for single-file mode.")
    parser.add_argument(
        "--item",
        action="append",
        default=[],
        help="Batch item spec: '<local_path>|<wp_filename>|<title_and_alt>' (repeatable).",
    )
    parser.add_argument("--endpoint", default=default_endpoint)
    parser.add_argument("--secret-name", default=default_secret)
    parser.add_argument("--project", default=default_project)
    args = parser.parse_args()

    jobs: list[tuple[Path, str, str]] = []
    for spec in args.item:
        jobs.append(parse_item_spec(spec))

    if args.file:
        p = Path(args.file).expanduser()
        wp_name = (args.filename or p.name).strip()
        title = (args.title or p.stem.replace("-", " ").replace("_", " ")).strip()
        jobs.append((p, wp_name, title))

    if not jobs:
        parser.error("Provide either positional <file> or one or more --item specs.")

    secret = resolve_approval_secret(args.secret_name, args.project)
    results = [
        upload_single_media(
            local_path=local_path,
            wp_filename=wp_name,
            title=title,
            endpoint=args.endpoint,
            secret=secret,
        )
        for local_path, wp_name, title in jobs
    ]
    print(json.dumps(results[0] if len(results) == 1 else {"uploads": results}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
