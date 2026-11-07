import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle, CheckCircle2, ChevronDown, Download, FileText, FolderOpen,
  FolderPlus, Loader2, LockKeyhole, RefreshCw, ScanEye, Search, ShieldCheck,
  Sparkles, Trash2, UploadCloud, X,
} from 'lucide-react';
import JSZip from 'jszip';
import { useAuth } from '../../context/AuthContext';
import { getToolUsage, formatUsageReset, type AiUsageSnapshot } from '../../utils/anonymousUsage';
import {
  detectProjectStructure, FRAMEWORKS, getAssetFolder, getAssetKindLabel,
  inferAssetKind, isOrganizableAsset, classifyFile, suggestAssetName,
} from '../../utils/projectStructurer';
import type { AssetCategory, AssetKind, DetectedProjectStructure, ProjectFramework } from '../../types/index.ts';
import { extractFilesFromDataTransfer, processRawFileList } from '../../utils/folderDrop';
import { formatBytes } from '../../utils/fileRenamer';

interface AssetOrganizerProps { onFilesExported?: (count: number) => void; externalFile?: File | null; }
type Confidence = 'high' | 'medium' | 'low';
type Asset = {
  id: string; file: File; originalName: string; originalPath: string;
  category: AssetCategory; kind: AssetKind; newName: string; targetPath: string;
  size: number; previewUrl?: string; width?: number; height?: number;
  description?: string; confidence: Confidence; aiAnalyzed: boolean;
};
type Skipped = { path: string; size: number; reason: string };
type AiResult = { id: string; kind: AssetKind; suggestedName: string; description: string; confidence: Confidence };
type AiResponse = { results?: AiResult[]; error?: string; usage?: AiUsageSnapshot };

const IMAGE_KINDS: AssetKind[] = ['logo','icon','favicon','app-icon','banner','illustration','screenshot','background','avatar','product-image','image'];
const KIND_OPTIONS = IMAGE_KINDS.map((kind) => ({ value: kind, label: getAssetKindLabel(kind) }));

function extensionOf(name: string): string { return name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() || ''; }
function baseNameOf(name: string): string { const ext = extensionOf(name); return ext ? name.slice(0, -(ext.length + 1)) : name; }
function slugName(value: string, original: string): string {
  const ext = extensionOf(original);
  const base = value.trim().replace(new RegExp('\\.' + ext + '$','i'),'')
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/([a-z0-9])([A-Z])/g,'$1-$2')
    .toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80);
  return (base || 'asset') + (ext ? '.' + ext : '');
}
function safeSegment(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9._-]/g,'-')
    .replace(/-+/g,'-').replace(/^\.+|\.+$/g,'') || 'assets';
}
function kindCategory(kind: AssetKind): AssetCategory {
  if (kind === 'font') return 'fonts';
  if (kind === 'audio' || kind === 'video') return 'media';
  if (['icon','favicon','app-icon','logo'].includes(kind)) return 'icons';
  return 'images';
}
function dimensionsOf(file: File): Promise<{width:number;height:number}|undefined> {
  if (!file.type.startsWith('image/') || typeof createImageBitmap === 'undefined') return Promise.resolve(undefined);
  return createImageBitmap(file).then((bitmap) => {
    const size = {width:bitmap.width,height:bitmap.height}; bitmap.close(); return size;
  }).catch(() => undefined);
}
function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Não foi possível ler a imagem.'));
    reader.onerror = () => reject(new Error('Falha ao preparar uma imagem.'));
    reader.readAsDataURL(blob);
  });
}
async function prepareImageForAi(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1,1000/Math.max(bitmap.width,bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1,Math.round(bitmap.width*scale));
  canvas.height = Math.max(1,Math.round(bitmap.height*scale));
  const context = canvas.getContext('2d');
  if (!context) { bitmap.close(); throw new Error('Não foi possível preparar a imagem.'); }
  context.fillStyle = '#777777';
  context.fillRect(0,0,canvas.width,canvas.height);
  context.drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve,reject) => {
    canvas.toBlob((result) => result ? resolve(result) : reject(new Error('Falha ao comprimir imagem.')),'image/jpeg',0.72);
  });
  if (blob.size > 2.6*1024*1024) throw new Error('Uma imagem continuou muito grande após a otimização. Tente uma imagem menor.');
  return readAsDataUrl(blob);
}
function buildReadme(name: string, stack: string, assets: Asset[]): string {
  const folders = Array.from(new Set(assets.map((asset) => asset.targetPath.slice(0,asset.targetPath.lastIndexOf('/'))))).sort();
  const lines = [
    '# ForgeDevWorks — pacote de assets','', 'Projeto: '+name, 'Stack detectado: '+stack,
    'Quantidade de assets: '+assets.length,'','## Estrutura de pastas',
    ...folders.map((folder) => '- '+folder+'/'),'','## Arquivos',
    ...assets.map((asset) => '- '+asset.targetPath+' — '+getAssetKindLabel(asset.kind)+' ('+formatBytes(asset.size)+')'),
    '','## Integração',
    'Este ZIP contém somente assets. O código-fonte e os manifestos do projeto não foram alterados nem incluídos.',
    'Depois de copiar os arquivos, atualize imports, URLs e referências no código.',
  ];
  if (stack.toLowerCase().includes('flutter')) lines.push('','Exemplo para pubspec.yaml:','','flutter:','  assets:',...folders.map((folder) => '    - '+folder+'/'));
  if (stack.toLowerCase().includes('next.js')) lines.push('','Em Next.js, remova o prefixo public/ ao referenciar arquivos por URL.');
  return lines.join('\n')+'\n';
}

export const AssetOrganizer: React.FC<AssetOrganizerProps> = ({onFilesExported,externalFile}) => {
  const {user,openAuthModal} = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const assetsRef = useRef<Asset[]>([]);
  const lastExternalFileRef = useRef<File|null>(null);
  const [assets,setAssets] = useState<Asset[]>([]);
  const [skipped,setSkipped] = useState<Skipped[]>([]);
  const [detected,setDetected] = useState<DetectedProjectStructure|null>(null);
  const [frameworkId,setFrameworkId] = useState<ProjectFramework>('custom');
  const [projectName,setProjectName] = useState('meu-projeto');
  const [filter,setFilter] = useState<'all'|'images'|'icons'|'fonts'|'media'>('all');
  const [search,setSearch] = useState('');
  const [dragging,setDragging] = useState(false);
  const [processing,setProcessing] = useState(false);
  const [analyzing,setAnalyzing] = useState(false);
  const [exporting,setExporting] = useState(false);
  const [showSkipped,setShowSkipped] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [usage,setUsage] = useState<AiUsageSnapshot|null>(null);

  useEffect(() => { assetsRef.current=assets; },[assets]);
  useEffect(() => () => { assetsRef.current.forEach((asset) => {if(asset.previewUrl) URL.revokeObjectURL(asset.previewUrl);}); },[]);
  const framework = useMemo(() => FRAMEWORKS.find((item) => item.id===frameworkId) || FRAMEWORKS[FRAMEWORKS.length-1],[frameworkId]);

  const processFiles = async (
    valid: Array<{file:File;relativePath:string}>,
    ignored: Array<{file:File;relativePath:string;reason:string}>,
    rootName?: string
  ) => {
    if (!valid.length && !ignored.length) {setError('Nenhum arquivo foi encontrado nessa seleção.');return;}
    setProcessing(true);setError('');setNotice('');
    try {
      const structure = await detectProjectStructure(valid);
      const firstBatch = assetsRef.current.length===0;
      const targetFramework = firstBatch ? (structure.suggestedFrameworkId || 'custom') : frameworkId;
      if (firstBatch) {
        setDetected(structure);setFrameworkId(targetFramework);
        if(rootName) setProjectName(safeSegment(rootName).toLowerCase());
      }

      const additions: Asset[]=[];
      const skippedAdditions: Skipped[]=[];
      for(let index=0;index<valid.length;index+=1) {
        const item=valid[index];const file=item.file;const path=item.relativePath.replace(/\\/g,'/');
        if(!isOrganizableAsset(file,path)) {
          skippedAdditions.push({path,size:file.size,reason:'Arquivo de código, configuração ou documento — mantido fora do pacote de assets.'});
          continue;
        }
        const category=classifyFile(file,path);
        const dimensions=await dimensionsOf(file);
        const kind=inferAssetKind(file,path,dimensions);
        const name=suggestAssetName(file.name,kind,additions.length+assetsRef.current.length+1);
        additions.push({
          id:path+'::'+file.size+'::'+index+'::'+Math.random().toString(36).slice(2,8),
          file,originalName:file.name,originalPath:path,category,kind,newName:name,
          targetPath:getAssetFolder(targetFramework,kind)+'/'+name,size:file.size,
          previewUrl:file.type.startsWith('image/')?URL.createObjectURL(file):undefined,
          width:dimensions?.width,height:dimensions?.height,
          confidence:kind==='image'?'low':'medium',aiAnalyzed:false,
        });
      }
      setAssets((previous) => {
        const seen=new Set(previous.map((asset)=>asset.originalPath+'::'+asset.size));
        return [...previous,...additions.filter((asset)=>{const key=asset.originalPath+'::'+asset.size;if(seen.has(key))return false;seen.add(key);return true;})];
      });
      setSkipped((previous) => {
        const seen=new Set(previous.map((item)=>item.path+'::'+item.size));
        const items=[...skippedAdditions,...ignored.map((item)=>({path:item.relativePath,size:item.file.size,reason:item.reason}))];
        return [...previous,...items.filter((item)=>{const key=item.path+'::'+item.size;if(seen.has(key))return false;seen.add(key);return true;})];
      });
      setNotice(additions.length?additions.length+' asset(s) encontrado(s). Revise os nomes, tipos e destinos.':'A seleção foi lida, mas não contém assets compatíveis. O código ficou fora do pacote.');
    } catch(e) {
      setError(e instanceof Error?e.message:'Não foi possível analisar os arquivos selecionados.');
    } finally {setProcessing(false);}
  };

  useEffect(() => {
    if(externalFile && externalFile!==lastExternalFileRef.current) {
      lastExternalFileRef.current=externalFile;
      void processFiles([{file:externalFile,relativePath:externalFile.name}],[],baseNameOf(externalFile.name));
    }
  },[externalFile]);

  const handleFiles=(list:FileList|File[]) => {
    const result=processRawFileList(list);
    void processFiles(result.validFiles,result.ignoredFiles,result.detectedRootName);
    if(fileInputRef.current)fileInputRef.current.value='';
    if(folderInputRef.current)folderInputRef.current.value='';
  };
  const handleDrop=async(event:React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();event.stopPropagation();setDragging(false);
    try {const result=await extractFilesFromDataTransfer(event.dataTransfer);await processFiles(result.validFiles,result.ignoredFiles,result.detectedRootName);}
    catch {setError('Não foi possível ler a pasta arrastada. Tente selecioná-la pelo botão.');setProcessing(false);}
  };
  const updateAsset=(id:string,changes:Partial<Asset>) => setAssets((previous)=>previous.map((asset)=>{
    if(asset.id!==id)return asset;
    const next={...asset,...changes};
    next.newName=slugName(next.newName,next.originalName);
    next.category=next.kind==='font'?'fonts':next.kind==='audio'||next.kind==='video'?'media':['icon','favicon','app-icon','logo'].includes(next.kind)?'icons':'images';
    next.targetPath=getAssetFolder(frameworkId,next.kind)+'/'+next.newName;
    return next;
  }));
  const changeFramework=(value:ProjectFramework) => {
    setFrameworkId(value);
    setAssets((previous)=>previous.map((asset)=>({...asset,targetPath:getAssetFolder(value,asset.kind)+'/'+asset.newName})));
  };
  const removeAsset=(asset:Asset) => {
    if(asset.previewUrl)URL.revokeObjectURL(asset.previewUrl);
    setAssets((previous)=>previous.filter((item)=>item.id!==asset.id));
  };
  const clearProject=() => {
    assets.forEach((asset)=>{if(asset.previewUrl)URL.revokeObjectURL(asset.previewUrl);});
    setAssets([]);setSkipped([]);setDetected(null);setProjectName('meu-projeto');setFrameworkId('custom');setUsage(null);setError('');setNotice('');
    lastExternalFileRef.current=externalFile||null;
  };

  const filtered=useMemo(()=>{
    const query=search.trim().toLowerCase();
    return assets.filter((asset)=>{
      const matchesFilter=filter==='all'||asset.category===filter;
      const matchesSearch=!query||[asset.originalName,asset.newName,asset.originalPath,asset.targetPath,asset.description||''].some((value)=>value.toLowerCase().includes(query));
      return matchesFilter&&matchesSearch;
    });
  },[assets,filter,search]);

  const aiCandidates=assets.filter((asset)=>(asset.category==='images'||asset.category==='icons')&&['image/png','image/jpeg','image/webp'].includes(asset.file.type)&&!asset.aiAnalyzed).length;
  const analyzeImages=async()=>{
    const candidates=assets.filter((asset)=>(asset.category==='images'||asset.category==='icons')&&['image/png','image/jpeg','image/webp'].includes(asset.file.type)&&!asset.aiAnalyzed);
    if(!candidates.length){setNotice('Não há novas imagens PNG, JPG ou WebP para analisar. SVG e ICO são classificados por nome e formato.');return;}
    if(!user){openAuthModal('signin','Entre gratuitamente para reconhecer visualmente logos, ícones, banners e outras imagens.');return;}
    setAnalyzing(true);setError('');setNotice('');
    try{
      const token=await user.getIdToken();
      const snapshot=await getToolUsage('asset-organizer',token);setUsage(snapshot);
      if(snapshot.remaining<=0){setError('Limite de análises atingido. '+formatUsageReset(snapshot.resetAt));return;}
      let analyzed=0;
      for(let index=0;index<candidates.length&&index/3<snapshot.remaining;index+=3){
        const batch=candidates.slice(index,index+3);
        const images=await Promise.all(batch.map(async(asset)=>({id:asset.id,name:asset.originalPath,data:await prepareImageForAi(asset.file)})));
        const response=await fetch('/api/asset-organizer',{
          method:'POST',credentials:'same-origin',
          headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
          body:JSON.stringify({images}),
        });
        const raw=await response.text();let data:AiResponse={};
        if(raw.trim()){try{data=JSON.parse(raw) as AiResponse;}catch{throw new Error('O servidor retornou uma resposta inválida. Atualize a prévia e tente novamente.');}}
        if(!response.ok){if(data.usage)setUsage(data.usage);throw new Error(data.error||'A análise visual não pôde ser concluída.');}
        const results=data.results||[];
        setAssets((previous)=>previous.map((asset)=>{
          const result=results.find((entry)=>entry.id===asset.id);if(!result)return asset;
          const kind=IMAGE_KINDS.includes(result.kind)?result.kind:asset.kind;
          const extension=extensionOf(asset.originalName);
          const suggested=(result.suggestedName||baseNameOf(asset.newName)).replace(/[^a-z0-9-]/gi,'-').replace(/-+/g,'-').replace(/^-|-$/g,'').toLowerCase();
          const name=(suggested||baseNameOf(asset.newName))+(extension?'.'+extension:'');
          return {...asset,kind,category:['icon','favicon','app-icon','logo'].includes(kind)?'icons':'images',newName:name,targetPath:getAssetFolder(frameworkId,kind)+'/'+name,description:result.description,confidence:result.confidence,aiAnalyzed:true};
        }));
        analyzed+=results.length;if(data.usage)setUsage(data.usage);
      }
      const remaining=Math.max(0,candidates.length-analyzed);
      setNotice(analyzed+' imagem(ns) analisada(s).'+(remaining?' '+remaining+' ficou/ficaram com sugestões automáticas por causa do limite.':' Revise as sugestões antes de exportar.'));
    }catch(e){setError(e instanceof Error?e.message:'Falha no reconhecimento visual.');}
    finally{setAnalyzing(false);}
  };

  const exportZip=async()=>{
    if(!assets.length)return;
    setExporting(true);setError('');setNotice('');
    try{
      const zip=new JSZip();const rootName=safeSegment(projectName.trim()||framework.defaultFolder);
      const root=zip.folder(rootName);if(!root)throw new Error('Não foi possível criar a pasta do pacote.');
      const used=new Set<string>();let count=0;
      for(const asset of assets){
        const parts=asset.targetPath.split('/').filter((part)=>part&&part!=='.'&&part!=='..').map(safeSegment);
        const parent=parts.slice(0,-1).join('/');
        const folder=parent?root.folder(parent):root;if(!folder)continue;
        const ext=extensionOf(asset.newName);const base=baseNameOf(asset.newName);let name=safeSegment(asset.newName);
        let key=(parent?parent+'/':'')+name;let counter=2;
        while(used.has(key.toLowerCase())){name=base+'-'+counter+(ext?'.'+ext:'');key=(parent?parent+'/':'')+name;counter+=1;}
        used.add(key.toLowerCase());folder.file(name,asset.file);count+=1;
      }
      root.file('README.md',buildReadme(projectName||rootName,detected?.frameworkName||framework.name,assets));
      const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:5}});
      const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=rootName+'-assets.zip';
      document.body.appendChild(anchor);anchor.click();document.body.removeChild(anchor);window.setTimeout(()=>URL.revokeObjectURL(url),2500);
      setNotice('Pacote criado com '+count+' asset(s). Os arquivos originais não foram alterados.');onFilesExported?.(count);
    }catch(e){setError(e instanceof Error?e.message:'Não foi possível gerar o ZIP.');}
    finally{setExporting(false);}
  };

  const counts={
    images:assets.filter((asset)=>asset.category==='images').length,
    icons:assets.filter((asset)=>asset.category==='icons').length,
    fonts:assets.filter((asset)=>asset.category==='fonts').length,
    media:assets.filter((asset)=>asset.category==='media').length,
  };

  return <div className="space-y-5">
    <input ref={fileInputRef} type="file" multiple className="hidden" onChange={(event)=>event.target.files&&handleFiles(event.target.files)}/>
    <input ref={folderInputRef} type="file" multiple className="hidden"
      // @ts-expect-error webkitdirectory is supported by Chromium-based browsers
      webkitdirectory="" directory="" onChange={(event)=>event.target.files&&handleFiles(event.target.files)}/>
    <header className="flex flex-col gap-3 border-b border-neutral-800/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/5 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300"><ShieldCheck className="h-3.5 w-3.5"/> Local-first · sem alterar arquivos originais</div>
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Organizador de Assets</h1>
        <p className="mt-1 max-w-2xl text-sm text-neutral-400">Detecte o stack, identifique a função de cada recurso e monte uma pasta assets profissional.</p>
      </div>
      {assets.length>0&&<button onClick={clearProject} className="inline-flex items-center justify-center gap-2 rounded-lg border border-neutral-800 px-3 py-2 text-xs font-medium text-neutral-300 transition hover:border-rose-500/40 hover:text-rose-300"><Trash2 className="h-3.5 w-3.5"/> Limpar seleção</button>}
    </header>

    {error&&<div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0"/><span>{error}</span><button onClick={()=>setError('')} className="ml-auto"><X className="h-4 w-4"/></button></div>}
    {notice&&<div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2.5 text-xs text-emerald-200"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0"/><span>{notice}</span><button onClick={()=>setNotice('')} className="ml-auto"><X className="h-4 w-4"/></button></div>}

    {assets.length===0?<section
      onDragEnter={(event)=>{event.preventDefault();setDragging(true);}}
      onDragOver={(event)=>{event.preventDefault();setDragging(true);}}
      onDragLeave={(event)=>{event.preventDefault();if(event.currentTarget===event.target)setDragging(false);}}
      onDrop={handleDrop}
      className={'rounded-2xl border border-dashed px-5 py-14 text-center transition '+(dragging?'border-emerald-400 bg-emerald-500/10':'border-neutral-700 bg-neutral-900/30 hover:border-neutral-600')}>
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-neutral-700 bg-neutral-900 text-emerald-300">{processing?<Loader2 className="h-7 w-7 animate-spin"/>:<FolderOpen className="h-7 w-7"/>}</div>
      <h2 className="text-lg font-semibold text-white">{processing?'Lendo estrutura do projeto…':'Comece selecionando seu projeto'}</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm text-neutral-400">Envie a pasta completa para detectar Flutter, Next.js, React, Vue, Angular, Android e outros stacks. O ForgeDevWorks separa apenas os assets; seu código fica intacto.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button type="button" disabled={processing} onClick={()=>folderInputRef.current?.click()} className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-neutral-950 transition hover:bg-emerald-400 disabled:opacity-50"><FolderPlus className="h-4 w-4"/> Selecionar pasta do projeto</button>
        <button type="button" disabled={processing} onClick={()=>fileInputRef.current?.click()} className="inline-flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2.5 text-sm font-medium text-neutral-200 transition hover:border-neutral-500 disabled:opacity-50"><UploadCloud className="h-4 w-4"/> Selecionar assets</button>
      </div>
      <div className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-[11px] text-neutral-500"><span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-emerald-400"/> Organização no navegador</span><span>Ignora dependências e builds</span><span className="inline-flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5"/> IA visual opcional</span></div>
    </section>:<>
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {label:'Assets encontrados',value:assets.length,detail:'Prontos para revisão'},
          {label:'Imagens',value:counts.images,detail:'Fotos, banners e ilustrações'},
          {label:'Ícones e logos',value:counts.icons,detail:'SVG, ICO e marcas'},
          {label:'Fontes e mídias',value:counts.fonts+counts.media,detail:counts.fonts+' fontes · '+counts.media+' mídias'},
        ].map((item)=><div key={item.label} className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-3.5"><p className="text-xs text-neutral-400">{item.label}</p><p className="mt-1 text-2xl font-semibold tabular-nums text-white">{item.value}</p><p className="mt-1 text-[10px] text-neutral-500">{item.detail}</p></div>)}
      </section>

      <section className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold text-white">{detected?.frameworkName||framework.name}</span><span className={'rounded-full px-2 py-0.5 text-[10px] '+(detected?.confidence==='high'?'bg-emerald-500/10 text-emerald-300':'bg-amber-500/10 text-amber-300')}>{detected?.confidence==='high'?'Detectado com confiança':detected?.confidence==='medium'?'Detecção provável':'Confirme o stack'}</span></div><p className="mt-1 text-xs text-neutral-400">{detected?.details||framework.description}</p></div>
          <div className="sm:min-w-64"><label htmlFor="asset-framework" className="mb-1.5 block text-[10px] font-medium uppercase tracking-wide text-neutral-500">Estrutura de destino</label><div className="relative"><select id="asset-framework" value={frameworkId} onChange={(event)=>changeFramework(event.target.value as ProjectFramework)} className="w-full appearance-none rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 pr-8 text-xs text-neutral-200 outline-none focus:border-emerald-500">{FRAMEWORKS.map((item)=><option key={item.id} value={item.id}>{item.name}</option>)}</select><ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-3.5 w-3.5 text-neutral-500"/></div></div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-800 pt-3 text-[11px]"><span className="text-neutral-400">Pasta-base: <code className="text-emerald-300">{(framework.categoryMap.images||'assets/images').replace(/\/images$/,'')}/</code></span>{skipped.length>0&&<button onClick={()=>setShowSkipped((value)=>!value)} className="text-amber-300 hover:text-amber-200">{showSkipped?'Ocultar':'Ver'} {skipped.length} arquivo(s) fora do pacote</button>}</div>
        {showSkipped&&<div className="mt-3 max-h-44 overflow-auto rounded-lg border border-neutral-800 bg-neutral-950/70 p-2">{skipped.slice(0,100).map((item,index)=><div key={item.path+index} className="flex flex-wrap justify-between gap-2 border-b border-neutral-800/60 py-1.5 text-[10px] last:border-0"><span className="min-w-0 truncate font-mono text-neutral-300">{item.path}</span><span className="text-neutral-500">{item.reason}</span></div>)}{skipped.length>100&&<p className="pt-2 text-[10px] text-neutral-500">Exibindo os primeiros 100 arquivos.</p>}</div>}
      </section>

      <section className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div className="flex gap-2.5"><ScanEye className="mt-0.5 h-5 w-5 shrink-0 text-sky-300"/><div><p className="text-xs font-semibold text-white">Reconhecimento visual por IA</p><p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-neutral-400">Opcional. Ao clicar, prévias otimizadas de até 3 imagens por chamada são enviadas ao modelo visual para identificar logos, ícones, banners, ilustrações e sugerir nomes. O ZIP continua sendo montado no navegador.</p>{usage&&<p className="mt-1 text-[10px] text-sky-200">Restam {usage.remaining} de {usage.limit} análises · {formatUsageReset(usage.resetAt)}</p>}</div></div><button onClick={analyzeImages} disabled={analyzing||aiCandidates===0} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 py-2 text-xs font-semibold text-sky-100 transition hover:bg-sky-400/20 disabled:cursor-not-allowed disabled:opacity-50">{analyzing?<Loader2 className="h-4 w-4 animate-spin"/>:user?<Sparkles className="h-4 w-4"/>:<LockKeyhole className="h-4 w-4"/>}{analyzing?'Analisando…':'Reconhecer imagens com IA'}</button></div>
        <p className="mt-2 text-[10px] text-neutral-500">A análise visual usa conexão externa e requer login. Imagens não são enviadas enquanto você não clicar neste botão.</p>
      </section>

      <section className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-sm font-semibold text-white">Revise os assets</h2><p className="text-[11px] text-neutral-500">Edite o nome ou a classificação. O caminho de destino acompanha suas alterações.</p></div><div className="flex items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-900 px-2.5 py-1.5"><Search className="h-3.5 w-3.5 text-neutral-500"/><input value={search} onChange={(event)=>setSearch(event.target.value)} placeholder="Buscar arquivo…" className="w-40 bg-transparent text-xs text-white outline-none placeholder:text-neutral-600"/></div></div>
        <div className="flex flex-wrap gap-1.5">
          {[{id:'all',label:'Todos',count:assets.length},{id:'images',label:'Imagens',count:counts.images},{id:'icons',label:'Ícones / Logos',count:counts.icons},{id:'fonts',label:'Fontes',count:counts.fonts},{id:'media',label:'Mídia',count:counts.media}].map((item)=><button key={item.id} onClick={()=>setFilter(item.id as typeof filter)} className={'rounded-lg px-3 py-1.5 text-[11px] transition '+(filter===item.id?'bg-neutral-100 font-semibold text-neutral-950':'border border-neutral-800 bg-neutral-900 text-neutral-400 hover:text-white')}>{item.label}<span className="ml-1 opacity-60">{item.count}</span></button>)}
          <button onClick={()=>fileInputRef.current?.click()} className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-neutral-800 px-3 py-1.5 text-[11px] text-neutral-300 hover:border-neutral-600"><UploadCloud className="h-3.5 w-3.5"/> Adicionar arquivos</button>
        </div>
        <div className="space-y-2">
          {filtered.map((asset)=><article key={asset.id} className="grid gap-3 rounded-xl border border-neutral-800 bg-neutral-900/50 p-3 sm:grid-cols-[88px_minmax(0,1fr)]">
            <div className="flex h-22 w-full items-center justify-center overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950">{asset.previewUrl?<img src={asset.previewUrl} alt={asset.originalName} className="max-h-22 max-w-full object-contain"/>:<FileText className="h-7 w-7 text-neutral-500"/>}</div>
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-semibold text-white">{asset.originalName}</p><p className="mt-0.5 truncate font-mono text-[10px] text-neutral-500">{asset.originalPath} · {formatBytes(asset.size)}{asset.width&&asset.height?' · '+asset.width+'×'+asset.height:''}</p></div><div className="flex items-center gap-2"><span className={'rounded-full px-2 py-0.5 text-[9px] '+(asset.aiAnalyzed?'bg-sky-500/10 text-sky-300':asset.confidence==='low'?'bg-amber-500/10 text-amber-300':'bg-neutral-800 text-neutral-400')}>{asset.aiAnalyzed?'IA · '+asset.confidence+' confiança':asset.confidence==='low'?'Revisar sugestão':'Sugestão automática'}</span><button onClick={()=>removeAsset(asset)} title="Remover asset" className="rounded-md p-1 text-neutral-500 transition hover:bg-rose-500/10 hover:text-rose-300"><Trash2 className="h-3.5 w-3.5"/></button></div></div>
              <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_190px]"><label className="block min-w-0"><span className="mb-1 block text-[10px] text-neutral-500">Nome final (editável)</span><div className="flex items-center rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 focus-within:border-emerald-500"><input value={baseNameOf(asset.newName)} onChange={(event)=>updateAsset(asset.id,{newName:slugName(event.target.value,asset.originalName)})} className="min-w-0 flex-1 bg-transparent py-2 text-xs text-neutral-100 outline-none"/><span className="text-[10px] text-neutral-600">.{extensionOf(asset.originalName)||'file'}</span></div></label>
                <label className="block"><span className="mb-1 block text-[10px] text-neutral-500">Tipo do asset</span><div className="relative"><select value={asset.kind} onChange={(event)=>updateAsset(asset.id,{kind:event.target.value as AssetKind})} className="w-full appearance-none rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-2 pr-7 text-xs text-neutral-200 outline-none focus:border-emerald-500">{KIND_OPTIONS.map((option)=><option key={option.value} value={option.value}>{option.label}</option>)}{asset.kind==='font'&&<option value="font">Fonte</option>}{asset.kind==='audio'&&<option value="audio">Áudio</option>}{asset.kind==='video'&&<option value="video">Vídeo</option>}</select><ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-3.5 w-3.5 text-neutral-500"/></div></label></div>
              <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-md bg-neutral-950/70 px-2.5 py-2"><span className="text-[10px] text-neutral-500">Destino no pacote</span><code className="max-w-full break-all text-[10px] text-emerald-300">{asset.targetPath}</code></div>
              {asset.description&&<p className="text-[10px] leading-relaxed text-sky-200/80">{asset.description}</p>}
            </div>
          </article>)}
          {filtered.length===0&&<div className="rounded-xl border border-dashed border-neutral-800 py-8 text-center text-xs text-neutral-500">Nenhum asset corresponde a este filtro.</div>}
        </div>
      </section>

      <section className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-4"><div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_230px_auto] sm:items-end">
        <label className="block"><span className="mb-1.5 block text-[10px] font-medium uppercase tracking-wide text-neutral-500">Nome do pacote</span><input value={projectName} onChange={(event)=>setProjectName(event.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-xs text-white outline-none focus:border-emerald-500"/></label>
        <div><p className="mb-1.5 text-[10px] font-medium uppercase tracking-wide text-neutral-500">Prévia de destino</p><p className="truncate rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2.5 font-mono text-[11px] text-emerald-300">{projectName||framework.defaultFolder}/{(framework.categoryMap.images||'assets/images').replace(/\/images$/,'')}/…</p></div>
        <button onClick={exportZip} disabled={exporting||assets.length===0} className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-xs font-bold text-neutral-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50">{exporting?<RefreshCw className="h-4 w-4 animate-spin"/>:<Download className="h-4 w-4"/>}{exporting?'Gerando ZIP…':'Baixar pacote ZIP'}</button>
      </div><p className="mt-3 flex items-start gap-2 text-[10px] leading-relaxed text-neutral-500"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400"/> O ZIP contém somente assets e um README. Código-fonte, configurações e arquivos originais não são modificados. Atualize imports e referências ao integrar as novas pastas.</p></section>
    </>}
  </div>;
};
