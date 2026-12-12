#!/usr/bin/env python3
"""
Public repository hygiene guard for mission-wp-agentic-harness.

Scans all Git-tracked files (`git ls-files`) for personal emails, local macOS
home paths, private GCP/BAND/Cloud Run identifiers, raw Zoom passcodes/links in
context/, and common secret key prefixes.

Exits 0 when clean; exits 1 with exact file/line diagnostics on violation.
"""

from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

SELF_REL_PATH = "scripts/verify_public_hygiene.py"

# Build sensitive literal checks from parts so this scanner script does not
# trigger itself if ever scanned outside git, while still matching verbatim.
FORBIDDEN_PATTERNS: list[tuple[str, re.Pattern[str], set[str]]] = [
    (
        "Personal Gmail address",
        re.compile(
            r"(?:phillipskevin386|flips4063)" + r"@gmail\.com",
            re.IGNORECASE,
        ),
        set(),
    ),
    (
        "Local macOS user path",
        re.compile(r"/Users/" + r"phillipsk7461"),
        set(),
    ),
    (
        "Private GCP project ID",
        re.compile(r"gen-lang-client-" + r"0150678391|concessionstand-" + r"420708"),
        set(),
    ),
    (
        "Private BAND group ID",
        re.compile(r"\b7407" + r"3849\b"),
        set(),
    ),
    (
        "Private Cloud Run service hash",
        re.compile(r"5jdy3d" + r"7zua"),
        set(),
    ),
    (
        "Live Zoom passcode URL inside context/",
        re.compile(r"zoom\.us/j/\d+\?pwd="),
        {"context/"},
    ),
    (
        "Credential / API key material",
        re.compile(
            r"(?:"
            + r"ghp_[A-Za-z0-9]{20,}"
            + r"|AIza[0-9A-Za-z\-_]{20,}"
            + r"|GOCSPX-[0-9A-Za-z\-_]{10,}"
            + r"|-----BEGIN [A-Z ]*PRIVATE KEY-----"
            + r")"
        ),
        set(),
    ),
]


def list_tracked_files(repo_root: Path) -> list[str]:
    proc = subprocess.run(
        ["git", "-C", str(repo_root), "ls-files", "-z"],
        capture_output=True,
        check=True,
    )
    raw = proc.stdout.decode("utf-8", errors="replace")
    return [p for p in raw.split("\0") if p]


def main() -> int:
    repo_root = Path(__file__).resolve().parent.parent
    tracked = list_tracked_files(repo_root)
    violations: list[str] = []

    for rel in tracked:
        if rel == SELF_REL_PATH:
            continue
        file_path = repo_root / rel
        if not file_path.is_file():
            continue
        try:
            text = file_path.read_text(encoding="utf-8", errors="replace")
        except OSError as exc:
            violations.append(f"{rel}: unable to read ({exc})")
            continue

        for line_no, line in enumerate(text.splitlines(), start=1):
            for label, pattern, prefix_filter in FORBIDDEN_PATTERNS:
                if prefix_filter and not any(rel.startswith(pfx) for pfx in prefix_filter):
                    continue
                if pattern.search(line):
                    violations.append(f"{rel}:{line_no}: [{label}]")

    if violations:
        print(f"FAIL: Found {len(violations)} public hygiene violation(s):", file=sys.stderr)
        for v in violations[:50]:
            print(f"  - {v}", file=sys.stderr)
        if len(violations) > 50:
            print(f"  ... and {len(violations) - 50} more.", file=sys.stderr)
        return 1

    print(f"OK: Scanned {len(tracked)} tracked files; zero public hygiene violations found.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
