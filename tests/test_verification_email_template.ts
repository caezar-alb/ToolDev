import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  renderVerificationEmailHtml,
  renderVerificationEmailText,
} from "../functions/_shared/verificationEmailTemplate";

const actionUrl = "https://forgedevworks-192f8.firebaseapp.com/__/auth/action?mode=verifyEmail&oobCode=sample&continueUrl=https%3A%2F%2Ftemperdevworks.com%2F";
const html = renderVerificationEmailHtml('Ana <script>alert("x")</script>', actionUrl);
const text = renderVerificationEmailText("Ana", actionUrl);

assert.match(html, /TEMPERDEV/);
assert.match(html, /CONFIRMAR MEU E-MAIL/);
assert.match(html, /Olá, Ana &lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;!/);
assert.doesNotMatch(html, /<script>alert/);
assert.match(html, /href="https:\/\/forgedevworks-192f8\.firebaseapp\.com/);
assert.match(text, /Temperdev/);
assert.match(text, /https:\/\/forgedevworks-192f8\.firebaseapp\.com/);

const authContext = readFileSync(new URL("../src/context/AuthContext.tsx", import.meta.url), "utf8");
const verificationEndpoint = readFileSync(new URL("../functions/api/auth/verification-email.ts", import.meta.url), "utf8");
assert.doesNotMatch(authContext, /sendEmailVerification\s*\(/);
assert.match(authContext, /\/api\/auth\/verification-email/);
assert.match(verificationEndpoint, /returnOobLink:\s*true/);
assert.match(verificationEndpoint, /Temperdev <noreply@temperdevworks\.com>/);

console.log("Verification email template tests passed.");
