#!/usr/bin/env bash
# =============================================================================
# Android Release APK Build Script (No-Expo / Bare Gradle Format)
# =============================================================================
# Builds the signed release APK directly using Android Gradle without running
# Expo CLI or `expo prebuild`. This preserves custom native Android modules
# (e.g. WifiPrinterModule) and the signingConfig in android/app/build.gradle.
#
# Usage:
#   ./scripts/build-release-no-expo.sh           # Incremental release APK build
#   ./scripts/build-release-no-expo.sh --clean   # Clean + release APK build
#   ./scripts/build-release-no-expo.sh --aab     # Build Play Store AAB instead
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MOBILE_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
ANDROID_DIR="${MOBILE_DIR}/android"
APK_OUTPUT="${ANDROID_DIR}/app/build/outputs/apk/release/app-release.apk"
AAB_OUTPUT="${ANDROID_DIR}/app/build/outputs/bundle/release/app-release.aab"

CLEAN=false
BUILD_AAB=false

for arg in "$@"; do
  case "$arg" in
    --clean) CLEAN=true ;;
    --aab)   BUILD_AAB=true ;;
    -h|--help)
      sed -n '2,15p' "$0"
      exit 0
      ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 1
      ;;
  esac
done

if [[ ! -f "${ANDROID_DIR}/gradlew" ]]; then
  echo "Error: ${ANDROID_DIR}/gradlew not found." >&2
  exit 1
fi

cd "${ANDROID_DIR}"
chmod +x ./gradlew

TASKS=()
if [[ "${CLEAN}" == "true" ]]; then
  TASKS+=("clean")
fi

if [[ "${BUILD_AAB}" == "true" ]]; then
  TASKS+=("bundleRelease")
else
  TASKS+=("assembleRelease")
fi

echo "==> Running Gradle: ./gradlew ${TASKS[*]}"
./gradlew "${TASKS[@]}"

if [[ "${BUILD_AAB}" == "true" ]]; then
  echo "==> Release AAB ready: ${AAB_OUTPUT}"
  ls -lh "${AAB_OUTPUT}"
else
  echo "==> Release APK ready: ${APK_OUTPUT}"
  ls -lh "${APK_OUTPUT}"
fi
