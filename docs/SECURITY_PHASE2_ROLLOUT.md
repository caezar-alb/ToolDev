# Security rollout notes — Phase 2

## Firebase App Check (staged activation)

The application now initializes the Firebase Web App Check SDK when a reCAPTCHA Enterprise site key is available. It sends the App Check token in `X-Firebase-AppCheck` to the custom Cloudflare Pages API routes.

The backend verifies the JWT signature against Firebase App Check JWKS and validates:
- `alg=RS256` and `typ=JWT`
- Firebase App Check issuer and project-number audience
- the configured Firebase Web app ID as `sub`
- token issue/expiry timestamps

Enforcement is deliberately opt-in. Do not set `APP_CHECK_ENFORCE=true` until all steps are complete:

1. In Firebase Console, open **App Check** for project `forgedevworks-192f8`.
2. Register the Web app using the **reCAPTCHA Enterprise** provider and create/use a score-based Enterprise key for `temperdevworks.com`.
3. Add the public site key as Cloudflare Pages build variable `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`.
4. Deploy the client bundle and verify valid App Check tokens are sent.
5. Validate that registered web clients receive and send valid tokens, and review backend logs/metrics for successful and rejected validations. The Firebase Console's built-in App Check metrics do not automatically instrument this custom Pages API.
6. Only then set the Cloudflare Pages runtime variable `APP_CHECK_ENFORCE=true` and redeploy.

If the enforcement flag is absent or false, App Check remains in compatibility mode and does not block requests. The custom Pages API does not publish Firebase's built-in App Check metrics.

## Server-side privacy acceptance

The AI endpoints can verify the user's own Firestore profile through the Firestore REST API using that user's Firebase ID token. The token is authorized by the existing Firestore Security Rules; no Admin credential is required for this read.

The server enforcement is separately gated by `PRIVACY_ACCEPTANCE_ENFORCE=true`. Before enabling it:

1. Deploy the updated `firestore.rules` to the configured named database.
2. Confirm the rule accepts the current client policy version `2026-11-13-local-rewriter`.
3. Confirm a new user's explicit acceptance is persisted to `users/{uid}` and the current version can be read back.
4. Only then set `PRIVACY_ACCEPTANCE_ENFORCE=true` in Cloudflare Pages and redeploy.

The frontend policy version and Firestore rule validation are aligned in this branch. Until the new Firestore rules have been deployed, leave this enforcement flag false.

## Verification email rate limits

The custom confirmation endpoint now uses the production D1 `FORGE_USAGE_DB` binding:
- 10 sends/attempts per IP per hour
- 1 send per user per minute
- 5 sends per user per 24-hour window

A failed provider delivery releases the per-user reservation. Successful sends retain the reservation. The IP attempt bucket remains consumed to prevent repeated invalid-session probes.
