import { checkIgnoredPath, processRawFileList } from '../src/utils/folderDrop.ts';
import { classifyFile, detectProjectStructure } from '../src/utils/projectStructurer.ts';
import {
  createMockWebAppProjectFiles,
  createHtmlWebProjectSampleFiles,
  createSrcAssetsProjectSampleFiles,
} from '../src/utils/sampleAssets.ts';

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FALHA: ${message}`);
    process.exit(1);
  } else {
    console.log(`✅ SUCESSO: ${message}`);
  }
}

async function runTests() {
  console.log('\n========================================');
  console.log('TESTES DO ORGANIZADOR DE PROJETOS DEV');
  console.log('========================================\n');

  // ----------------------------------------------------
  // TESTE 1: Projeto Web com .git e subpastas
  // ----------------------------------------------------
  console.log('--- Testando Estrutura de Projeto Web com .git ---');
  const mockFiles = createMockWebAppProjectFiles();
  const { validFiles, ignoredFiles, detectedRootName } = processRawFileList(mockFiles);

  assert(detectedRootName === 'web-app-project', `Raiz do projeto detectada: ${detectedRootName}`);

  // 1. banner-hero.png aparece como imagem e mantém caminho original
  const banner = validFiles.find((f) => f.file.name === 'banner-hero.png');
  assert(!!banner, 'banner-hero.png encontrado nos arquivos válidos');
  assert(
    banner?.relativePath === 'public/images/banner-hero.png',
    `banner-hero.png mantém caminho original: "${banner?.relativePath}" (não foi inventado public/assets/)`
  );
  const bannerCat = classifyFile(banner!.file, banner!.relativePath);
  assert(bannerCat === 'images', `banner-hero.png classificado como "${bannerCat}" (esperado: images)`);

  // 2. logo-brand.png aparece como imagem ou ícone, mantendo caminho original
  const logo = validFiles.find((f) => f.file.name === 'logo-brand.png');
  assert(!!logo, 'logo-brand.png encontrado nos arquivos válidos');
  assert(
    logo?.relativePath === 'public/icons/logo-brand.png',
    `logo-brand.png mantém caminho original: "${logo?.relativePath}"`
  );
  const logoCat = classifyFile(logo!.file, logo!.relativePath);
  assert(logoCat === 'icons' || logoCat === 'images', `logo-brand.png classificado como "${logoCat}" (esperado: icons ou images)`);

  // 3. app-main.js aparece como código-fonte
  const appMain = validFiles.find((f) => f.file.name === 'app-main.js');
  assert(!!appMain, 'app-main.js encontrado nos arquivos válidos');
  assert(appMain?.relativePath === 'src/scripts/app-main.js', `app-main.js mantém caminho original: "${appMain?.relativePath}"`);
  const appMainCat = classifyFile(appMain!.file, appMain!.relativePath);
  assert(appMainCat === 'code', `app-main.js classificado como "${appMainCat}" (esperado: code)`);

  // 4. main-theme.css aparece como código-fonte / estilo
  const mainTheme = validFiles.find((f) => f.file.name === 'main-theme.css');
  assert(!!mainTheme, 'main-theme.css encontrado nos arquivos válidos');
  assert(mainTheme?.relativePath === 'src/styles/main-theme.css', `main-theme.css mantém caminho original: "${mainTheme?.relativePath}"`);
  const mainThemeCat = classifyFile(mainTheme!.file, mainTheme!.relativePath);
  assert(mainThemeCat === 'code', `main-theme.css classificado como "${mainThemeCat}" (esperado: code)`);

  // 5. README.MD aparece como documento
  const readme = validFiles.find((f) => f.file.name === 'README.MD');
  assert(!!readme, 'README.MD encontrado nos arquivos válidos');
  assert(readme?.relativePath === 'public/docs/README.MD', `README.MD mantém caminho original: "${readme?.relativePath}"`);
  const readmeCat = classifyFile(readme!.file, readme!.relativePath);
  assert(readmeCat === 'documents', `README.MD classificado como "${readmeCat}" (esperado: documents)`);

  // 6. index.html aparece como código-fonte / HTML, NÃO como imagem
  const indexHtml = validFiles.find((f) => f.file.name === 'index.html');
  assert(!!indexHtml, 'index.html encontrado nos arquivos válidos');
  assert(indexHtml?.relativePath === 'index.html', `index.html na raiz: "${indexHtml?.relativePath}"`);
  const indexCat = classifyFile(indexHtml!.file, indexHtml!.relativePath);
  assert(indexCat === 'code', `index.html classificado como "${indexCat}" (esperado: code, NUNCA imagem)`);

  // 7. Arquivos de .git/ NÃO aparecem na listagem padrão de assets
  const gitInValid = validFiles.filter((f) => f.relativePath.includes('.git'));
  assert(gitInValid.length === 0, `Nenhum arquivo de .git/ na listagem padrão (encontrados: ${gitInValid.length})`);

  // 8. Arquivos ignorados NÃO são contados como assets visíveis e são identificados separadamente
  assert(ignoredFiles.length > 0, `Arquivos ignorados identificados separadamente: ${ignoredFiles.length} arquivos`);
  const headIgnored = ignoredFiles.find((f) => f.file.name === 'HEAD');
  assert(!!headIgnored, `.git/HEAD foi ignorado com motivo: "${headIgnored?.reason}"`);
  const configIgnored = ignoredFiles.find((f) => f.file.name === 'config' && f.relativePath.includes('.git'));
  assert(!!configIgnored, `.git/config foi ignorado com motivo: "${configIgnored?.reason}"`);

  // 9. Arquivos legítimos chamados HEAD, main, index ou config NÃO são excluídos se estiverem fora do .git
  const legitHeadCheck = checkIgnoredPath('public/docs/HEAD.txt', 'HEAD.txt');
  assert(!legitHeadCheck.isIgnored, 'HEAD.txt legítimo em public/docs/ NÃO é ignorado');

  const legitConfigCheck = checkIgnoredPath('src/config.json', 'config.json');
  assert(!legitConfigCheck.isIgnored, 'config.json legítimo em src/ NÃO é ignorado');

  const legitMainCheck = checkIgnoredPath('src/main.ts', 'main.ts');
  assert(!legitMainCheck.isIgnored, 'main.ts legítimo em src/ NÃO é ignorado');

  const legitIndexCheck = checkIgnoredPath('index.html', 'index.html');
  assert(!legitIndexCheck.isIgnored, 'index.html na raiz NÃO é ignorado');

  // 10. A ferramenta não inventa caminhos nem altera a estrutura física do projeto
  const allValidPaths = validFiles.map((f) => f.relativePath);
  assert(!allValidPaths.some((p) => p.startsWith('public/assets/banner')), 'banner NÃO foi jogado em public/assets/');
  assert(!allValidPaths.some((p) => p.startsWith('public/assets/app-main.js')), 'app-main.js NÃO foi jogado em public/assets/');

  // 11. Arquivos desconhecidos continuam disponíveis na categoria "Outros"
  const dummyUnknown = new File([new Blob(['xyz'])], 'dados.custombin', { type: 'application/octet-stream' });
  const unknownCat = classifyFile(dummyUnknown);
  assert(unknownCat === 'other', `dados.custombin classificado como "${unknownCat}" (esperado: other)`);

  // 12. Detecção de estrutura no projeto (React + Vite através de package.json)
  const webStructure = await detectProjectStructure(validFiles);
  assert(webStructure.frameworkName === 'React com Vite', `Tecnologia detectada: ${webStructure.frameworkName}`);
  assert(
    webStructure.detectedAssetFolders.includes('public/images'),
    `Pastas de assets detectadas: ${webStructure.detectedAssetFolders.join(', ')}`
  );

  // ----------------------------------------------------
  // TESTE 2: Projeto Web Tradicional (sem framework)
  // ----------------------------------------------------
  console.log('\n--- Testando Projeto Web Tradicional (sem framework) ---');
  const webFiles = createHtmlWebProjectSampleFiles();
  const webProcessed = processRawFileList(webFiles);
  const detectedTradWeb = await detectProjectStructure(webProcessed.validFiles);

  assert(
    detectedTradWeb.frameworkName.includes('Web Tradicional') || detectedTradWeb.frameworkName.includes('HTML'),
    `Estrutura sem framework detectada: ${detectedTradWeb.frameworkName}`
  );

  // ----------------------------------------------------
  // TESTE 3: Projeto com src/assets/
  // ----------------------------------------------------
  console.log('\n--- Testando Projeto com src/assets/ ---');
  const srcAssetsFiles = createSrcAssetsProjectSampleFiles();
  const srcAssetsProcessed = processRawFileList(srcAssetsFiles);
  const srcAssetsStructure = await detectProjectStructure(srcAssetsProcessed.validFiles);

  assert(
    srcAssetsStructure.frameworkName === 'Next.js',
    `Next.js com src/assets/ detectado: ${srcAssetsStructure.frameworkName}`
  );
  assert(
    srcAssetsStructure.detectedAssetFolders.includes('src/assets'),
    `src/assets/ identificado nas pastas de assets: ${srcAssetsStructure.detectedAssetFolders.join(', ')}`
  );

  console.log('\n🎉 TODOS OS TESTES PASSARAM COM SUCESSO!\n');
}

runTests().catch((err) => {
  console.error('Erro na execução dos testes:', err);
  process.exit(1);
});
