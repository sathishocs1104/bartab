#!/usr/bin/env bash
# =============================================================================
# Android Release Build Script (Expo Format)
# =============================================================================
# Builds an Android release binary using Expo tooling.
#
# Modes:
#   local (default) : Runs `npx expo run:android --variant release` locally.
#   eas             : Runs `npx eas-cli build --platform android` (cloud build).
#   eas-local       : Runs `npx eas-cli build --platform android --local`.
#
# Options:
#   --mode <local|eas|eas-local>  Build mode (default: local)
#   --profile <name>              EAS build profile (default: preview for APK)
#   --prebuild                    Run `npx expo prebuild --platform android`
#                                 before local build (WARNING: overwrites custom
#                                 native edits in android/ if not in a plugin).
#
# Usage:
#   ./scripts/build-release-expo.sh
#   ./scripts/build-release-expo.sh --mode eas --profile preview
#   ./scripts/build-release-expo.sh --mode eas-local --profile production
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MOBILE_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
APK_OUTPUT="${MOBILE_DIR}/android/app/build/outputs/apk/release/app-release.apk"

MODE="local"
PROFILE="preview"
RUN_PREBUILD=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --mode)
      MODE="${2:-}"
      shift 2
      ;;
    --profile)
      PROFILE="${2:-}"
      shift 2
      ;;
    --prebuild)
      RUN_PREBUILD=true
      shift
      ;;
    -h|--help)
      sed -n '2,23p' "$0"
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

cd "${MOBILE_DIR}"

case "${MODE}" in
  local)
    if [[ "${RUN_PREBUILD}" == "true" ]]; then
      echo "==> Running Expo prebuild for Android..."
      npx expo prebuild --platform android
    fi
    echo "==> Building Android release via Expo CLI..."
    npx expo run:android --variant release --no-bundler || npx expo run:android --variant release
    if [[ -f "${APK_OUTPUT}" ]]; then
      echo "==> Release APK ready: ${APK_OUTPUT}"
      ls -lh "${APK_OUTPUT}"
    fi
    ;;
  eas)
    if [[ ! -f "${MOBILE_DIR}/eas.json" ]]; then
      echo "Error: eas.json not found in ${MOBILE_DIR}. Run 'npx eas-cli build:configure' first." >&2
      exit 1
    fi
    echo "==> Starting EAS cloud build (profile: ${PROFILE})..."
    npx eas-cli build --platform android --profile "${PROFILE}"
    ;;
  eas-local)
    if [[ ! -f "${MOBILE_DIR}/eas.json" ]]; then
      echo "Error: eas.json not found in ${MOBILE_DIR}. Run 'npx eas-cli build:configure' first." >&2
      exit 1
    fi
    echo "==> Starting EAS local build (profile: ${PROFILE})..."
    npx eas-cli build --platform android --profile "${PROFILE}" --local
    ;;
  *)
    echo "Invalid --mode '${MODE}'. Expected: local, eas, or eas-local." >&2
    exit 1
    ;;
esac
