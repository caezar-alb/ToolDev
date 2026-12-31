import assert from "node:assert/strict";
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

console.log("Verification email template tests passed.");
