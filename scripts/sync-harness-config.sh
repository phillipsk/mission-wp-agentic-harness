#!/usr/bin/env bash
# Sync gitignored private operational config (harness.local.json) and
# local-only HTML reports with a private Google Cloud Storage bucket.
#
# Usage:
#   ./scripts/sync-harness-config.sh pull   [gs://your-private-bucket]
#   ./scripts/sync-harness-config.sh push   [gs://your-private-bucket]
#   ./scripts/sync-harness-config.sh status [gs://your-private-bucket]
#
# Bucket resolution order:
#   1. Optional 2nd positional CLI argument (with or without gs://)
#   2. GCS_MEDIA_BUCKET environment variable
#   3. .gcsMediaBucket inside existing local harness.local.json

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
LOCAL_CFG="${REPO_ROOT}/harness.local.json"
REPORTS_DIR="${REPO_ROOT}/reports"

ACTION="${1:-}"
BUCKET_ARG="${2:-}"

if [[ -z "${ACTION}" ]] || [[ ! "${ACTION}" =~ ^(pull|push|status)$ ]]; then
  echo "Usage: $0 <pull|push|status> [gs://private-bucket]" >&2
  exit 1
fi

resolve_bucket() {
  local raw="${BUCKET_ARG:-${GCS_MEDIA_BUCKET:-}}"
  if [[ -z "${raw}" ]] && [[ -f "${LOCAL_CFG}" ]]; then
    raw="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("gcsMediaBucket",""))' "${LOCAL_CFG}" 2>/dev/null || true)"
  fi
  raw="${raw#gs://}"
  raw="${raw%%/*}"
  if [[ -z "${raw}" ]] || [[ "${raw}" == YOUR_* ]]; then
    echo "ERROR: Set GCS_MEDIA_BUCKET, pass gs://bucket as arg 2, or populate gcsMediaBucket in harness.local.json." >&2
    exit 1
  fi
  echo "gs://${raw}"
}

BUCKET_URI="$(resolve_bucket)"

case "${ACTION}" in
  pull)
    echo "==> Pulling private harness config from ${BUCKET_URI}/config/harness.local.json ..."
    gcloud storage cp "${BUCKET_URI}/config/harness.local.json" "${LOCAL_CFG}"
    chmod 600 "${LOCAL_CFG}"

    echo "==> Pulling private operational HTML reports (if present) into reports/ ..."
    mkdir -p "${REPORTS_DIR}"
    for report in mission-church-living-dashboard.html deactivated-plugins-and-drafts-report.html; do
      if gcloud storage ls "${BUCKET_URI}/reports/${report}" >/dev/null 2>&1; then
        gcloud storage cp "${BUCKET_URI}/reports/${report}" "${REPORTS_DIR}/${report}"
      fi
    done
    echo "Done. Local gitignored config & reports synced."
    ;;

  push)
    if [[ ! -f "${LOCAL_CFG}" ]]; then
      echo "ERROR: ${LOCAL_CFG} not found." >&2
      exit 1
    fi
    echo "==> Pushing harness.local.json to ${BUCKET_URI}/config/harness.local.json ..."
    gcloud storage cp "${LOCAL_CFG}" "${BUCKET_URI}/config/harness.local.json"

    for report in mission-church-living-dashboard.html deactivated-plugins-and-drafts-report.html; do
      if [[ -f "${REPORTS_DIR}/${report}" ]]; then
        echo "==> Pushing reports/${report} to ${BUCKET_URI}/reports/${report} ..."
        gcloud storage cp "${REPORTS_DIR}/${report}" "${BUCKET_URI}/reports/${report}"
      fi
    done
    echo "Done. Private config & reports backed up to ${BUCKET_URI}."
    ;;

  status)
    echo "Bucket URI: ${BUCKET_URI}"
    echo "--- Remote config/ ---"
    gcloud storage ls -l "${BUCKET_URI}/config/" 2>&1 || true
    echo "--- Remote reports/ ---"
    gcloud storage ls -l "${BUCKET_URI}/reports/" 2>&1 || true
    echo "--- Local gitignored artifacts ---"
    ls -lh "${LOCAL_CFG}" "${REPORTS_DIR}/mission-church-living-dashboard.html" "${REPORTS_DIR}/deactivated-plugins-and-drafts-report.html" 2>&1 || true
    ;;
esac
