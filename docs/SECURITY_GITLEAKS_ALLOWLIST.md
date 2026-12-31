# Gitleaks reviewed historical findings

The root `.gitleaksignore` contains only two exact fingerprints returned by the full-history scan:

1. `b76d3a608f1120b04746244c8df2f19754538028:tests/test_council_api.ts:generic-api-key:6`
   - This is a deterministic AES-GCM key fixture used by the Council API unit-test fake database.
   - It is not a provider credential and is never loaded in production.
   - The current fixture was replaced with an all-zero 256-bit test value so future commits do not repeat the generic-key pattern.
   - The historical fingerprint is ignored narrowly because the old commit remains in public Git history.

2. `51884143ef3a0cd2d61cb156f0eb4fa39c117932:firebase-applet-config.json:gcp-api-key:4`
   - This is the Firebase Web API key in the browser app configuration.
   - Firebase Web API keys are public project identifiers and are expected to appear in browser code; they are not Admin SDK credentials or server secrets.
   - The exception is one exact fingerprint only. No other Google Cloud API key pattern is ignored.
   - The project owner must verify API restrictions and HTTP referrer restrictions in Google Cloud Console. This repository scan cannot inspect that Console setting.

All other Gitleaks default rules remain enabled. The CI runs Gitleaks on the PR, across all refs/history, and on the extracted AI Studio backup. The archive scan previously reported no findings.
