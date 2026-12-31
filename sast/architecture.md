# TemperDevWorks — SAST Architecture Notes

**Repository:** cezar0810/ToolDev  
**Branch assessed:** main  
**Assessment date:** 2026-11-05

## Components and trust boundaries

- **Browser client:** React 19 + TypeScript + Vite. Firebase Authentication manages user sessions. Firestore is used for user profiles, personal to-dos and shared Kanban boards.
- **Cloudflare Pages Functions:** `functions/api/ai.ts`, `functions/api/ui-builder.ts` and `functions/api/usage.ts`. AI routes validate Firebase ID tokens through Firebase Identity Toolkit and reserve per-user/per-tool usage in Cloudflare D1 before calling Groq.
- **Firestore:** Security is enforced by `firestore.rules`; default rule denies unspecified collections. Kanban boards include owner/member roles and bearer invite tokens.
- **External services:** Firebase Auth/Firestore, Cloudflare D1 and Groq API.
- **Development server:** Vite includes a custom `/api/proxy-image` middleware that fetches a caller-supplied URL. This middleware is not a Cloudflare Pages production function, but the dev server is configured to listen on `0.0.0.0`.

## Sensitive data

- Firebase ID tokens are sent as Bearer tokens to the server functions.
- `GROQ_API_KEY` is expected as a Cloudflare secret (not in the checked-in environment example).
- User-provided error logs, screenshots and generated source code are sent to Groq by the AI tools.
- Kanban board documents contain task content, member identifiers and sharing metadata.

## High-value security boundaries

1. Firebase ID token verification before any paid/limited AI operation.
2. Per-user quota enforcement in D1.
3. Firestore owner/member/role checks for private Kanban and personal task data.
4. Isolation of generated HTML/CSS/JS inside the UI Builder preview iframe.
5. Local file processing and import/export paths in the browser.

## Assessment limitations

This is a source-code static review of the GitHub `main` branch. No production credentials, live Firestore project, Cloudflare account configuration, runtime traffic, emulator, dependency advisory database or deployed environment were available for verification. The review does not claim a dynamic penetration test or a complete SCA/dependency audit.
