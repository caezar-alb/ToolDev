import {
  classifyFile, detectProjectStructure, getAssetFolder,
  inferAssetKind, isOrganizableAsset, suggestAssetName,
} from "../src/utils/projectStructurer";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error("Falhou: " + message);
}
function fakeFile(name: string, content = "", type = ""): File {
  return { name, type, size: content.length, text: async () => content } as unknown as File;
}

async function run() {
  const flutter = await detectProjectStructure([
    { file: fakeFile("pubspec.yaml", "name: demo"), relativePath: "pubspec.yaml" },
  ]);
  assert(flutter.suggestedFrameworkId === "flutter", "detecção de Flutter");

  const next = await detectProjectStructure([
    { file: fakeFile("package.json", JSON.stringify({ dependencies: { next: "15" } })), relativePath: "package.json" },
  ]);
  assert(next.suggestedFrameworkId === "nextjs", "detecção de Next.js");

  const expo = await detectProjectStructure([
    { file: fakeFile("package.json", JSON.stringify({ dependencies: { expo: "52", "react-native": "0.76" } })), relativePath: "package.json" },
  ]);
  assert(expo.suggestedFrameworkId === "react-native", "detecção de Expo");

  const angular = await detectProjectStructure([
    { file: fakeFile("package.json", JSON.stringify({ dependencies: { "@angular/core": "18" } })), relativePath: "package.json" },
  ]);
  assert(angular.suggestedFrameworkId === "angular", "detecção de Angular");

  const plainWeb = await detectProjectStructure([
    { file: fakeFile("index.html"), relativePath: "index.html" },
    { file: fakeFile("style.css"), relativePath: "style.css" },
  ]);
  assert(plainWeb.suggestedFrameworkId === "html-web", "detecção de HTML estático");

  const unknownJs = await detectProjectStructure([
    { file: fakeFile("package.json", JSON.stringify({ dependencies: { lodash: "4" } })), relativePath: "package.json" },
  ]);
  assert(unknownJs.suggestedFrameworkId === "custom", "não presumir React para projeto JavaScript desconhecido");

  assert(classifyFile(fakeFile("brand-mark.svg"), "src/assets/brand-mark.svg") === "icons", "SVG classificado como vetor");
  assert(classifyFile(fakeFile("logo-primary.png", "", "image/png")) === "icons", "logo classificado como asset de marca");
  assert(isOrganizableAsset(fakeFile("photo.webp", "", "image/webp")), "imagem aceita como asset");
  assert(!isOrganizableAsset(fakeFile("main.ts", "const app = 1", "text/typescript")), "código fica fora do pacote de assets");
  assert(inferAssetKind(fakeFile("hero-banner.png"), "src/hero-banner.png") === "banner", "identificação de banner");
  assert(inferAssetKind(fakeFile("favicon.ico"), "favicon.ico") === "favicon", "identificação de favicon");
  assert(getAssetFolder("flutter", "logo") === "assets/logos", "pasta de logos para Flutter");
  assert(getAssetFolder("nextjs", "icon") === "public/assets/icons", "pasta de ícones para Next.js");
  assert(suggestAssetName("IMG_1234.png", "logo").startsWith("logo-primary"), "nome significativo para imagem genérica");

  console.log("Asset Organizer: todos os testes passaram.");
}
void run();
