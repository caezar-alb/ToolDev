import { runStaticScan, SCAN_LIMITS } from "../functions/api/proofloop/staticScan";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const paths = ["package.json", "src/App.tsx", "src/Button.tsx"];
const files = [
  { path: "package.json", content: JSON.stringify({ dependencies: { react: "^19.0.1" }, scripts: { build: "vite build" } }) },
  { path: "src/App.tsx", content: 'import React from "react";\nimport fs from "fs";\nimport Button from "./Button";\nimport Missing from "./Missing";\nexport function App() { return <button><Button /></button>; }' },
  { path: "src/Button.tsx", content: "export default function Button() { return <span>OK</span>; }" }
];

const result = runStaticScan(paths, files, 500, 0);
assert(result.filesFound === 3, "Scanner should count all source paths.");
assert(result.filesRead === 3, "Scanner should count every supplied file.");
assert(result.findings.some((finding) => finding.title === "Import local não encontrado no repositório"), "Scanner should detect unresolved relative imports.");
assert(!result.findings.some((finding) => /versão.*React|React.*versão/i.test(finding.title)), "Scanner must not claim React 19.0.1 is nonexistent.");
assert(!result.findings.some((finding) => finding.title === "Import externo não declarado diretamente" && finding.evidence.includes("fs")), "Node builtins must not be flagged as undeclared dependencies.");
assert(SCAN_LIMITS.IGNORE.test("package-lock.json"), "npm lockfiles should stay out of the ProofLoop repository context.");
assert(SCAN_LIMITS.IGNORE.test("packages/app/pnpm-lock.yaml"), "nested package-manager lockfiles should stay out of the ProofLoop repository context.");
assert(!SCAN_LIMITS.IGNORE.test("src/App.tsx"), "source files should remain available to ProofLoop.");

console.log("ProofLoop static scanner tests passed.");
