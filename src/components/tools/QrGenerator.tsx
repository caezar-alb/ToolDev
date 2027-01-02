import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  Download,
  Copy,
  Check,
  Link,
  Wifi,
  FileText,
  Globe,
  UploadCloud,
  Trash2,
  Box,
  Layers,
  Sparkles,
  Palette,
  Type,
  Sliders,
  CheckCircle2,
} from 'lucide-react';
import { renderCustomQr, QrRenderOptions } from '../../utils/qrRenderer.ts';
import { LOGO_PRESETS, LogoPreset } from '../../utils/qrPresets.ts';
import { trackToolEvent } from '../../utils/analytics';

export const QrGenerator: React.FC = () => {
  // Mode: Classic Normal vs Creative 3D
  const [generatorMode, setGeneratorMode] = useState<'normal' | 'creative'>('normal');

  // Payload State
  const [text, setText] = useState<string>('https://temperdevworks.com');
  const [type, setType] = useState<'url' | 'wifi' | 'text' | 'localhost'>('url');
  const [wifiSsid, setWifiSsid] = useState<string>('MinhaRede');
  const [wifiPass, setWifiPass] = useState<string>('');
  const [wifiType, setWifiType] = useState<string>('WPA');
  const [localhostPort, setLocalhostPort] = useState<string>('3000');

  // Normal Mode Styling
  const [normalFgColor, setNormalFgColor] = useState<string>('#000000');
  const [normalBgColor, setNormalBgColor] = useState<string>('#ffffff');
  const [normalTransparent, setNormalTransparent] = useState<boolean>(false);

  // Creative Mode Styling
  const [dotStyle, setDotStyle] = useState<QrRenderOptions['dotStyle']>('dots');
  const [colorType, setColorType] = useState<'solid' | 'gradient'>('gradient');
  const [primaryColor, setPrimaryColor] = useState<string>('#00703a');
  const [secondaryColor, setSecondaryColor] = useState<string>('#06b6d4');
  const [backgroundColor, setBackgroundColor] = useState<string>('#0f172a');
  const [transparentBg, setTransparentBg] = useState<boolean>(false);

  // Logo Overlay State (Authentic brand logos)
  const [logoImage, setLogoImage] = useState<HTMLImageElement | null>(null);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>('google');
  const [logoFilter, setLogoFilter] = useState<'all' | 'tech' | 'social' | 'payment'>('all');
  const [logoSizePercent, setLogoSizePercent] = useState<number>(22);
  const [logoShape, setLogoShape] = useState<'circle' | 'rounded'>('circle');
  const [logoBgColor, setLogoBgColor] = useState<string>('#ffffff');

  // Frame and Badge
  const [frameStyle, setFrameStyle] = useState<QrRenderOptions['frameStyle']>('none');
  const [frameText, setFrameText] = useState<string>('ESCANEIE AQUI');

  // 3D Mode
  const [is3D, setIs3D] = useState<boolean>(false);
  const [tilt, setTilt] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Canvas Refs & State
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [copiedImage, setCopiedImage] = useState<boolean>(false);

  // Compute raw payload based on type
  const getPayload = () => {
    if (type === 'url') return text;
    if (type === 'localhost') return `http://localhost:${localhostPort}`;
    if (type === 'text') return text;
    if (type === 'wifi') {
      return `WIFI:S:${wifiSsid};T:${wifiType};P:${wifiPass};;`;
    }
    return text;
  };

  // Load logo preset
  useEffect(() => {
    if (generatorMode === 'creative' && selectedPresetId) {
      const preset = LOGO_PRESETS.find((p) => p.id === selectedPresetId);
      if (preset) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => setLogoImage(img);
        img.src = preset.svgDataUri;
      }
    } else if (generatorMode === 'normal') {
      setLogoImage(null);
    }
  }, [selectedPresetId, generatorMode]);

  // Handle custom logo upload
  const handleLogoUpload = (file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setLogoImage(img);
      setSelectedPresetId(null);
    };
    img.src = url;
  };

  // Re-render QR code
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (generatorMode === 'normal') {
      renderCustomQr(canvas, {
        text: getPayload(),
        size: 320,
        dotStyle: 'squares',
        colorType: 'solid',
        primaryColor: normalFgColor,
        gradientSecondaryColor: normalFgColor,
        backgroundColor: normalBgColor,
        transparentBg: normalTransparent,
        logoImage: null,
        logoSizePercent: 0,
        logoShape: 'square',
        logoBgColor: '#ffffff',
        frameStyle: 'none',
        frameText: '',
        is3D: false,
      });
    } else {
      renderCustomQr(canvas, {
        text: getPayload(),
        size: 320,
        dotStyle,
        colorType,
        primaryColor,
        gradientSecondaryColor: secondaryColor,
        backgroundColor,
        transparentBg,
        logoImage,
        logoSizePercent,
        logoShape,
        logoBgColor,
        frameStyle,
        frameText,
        is3D,
      });
    }
  }, [
    generatorMode,
    text,
    type,
    wifiSsid,
    wifiPass,
    wifiType,
    localhostPort,
    normalFgColor,
    normalBgColor,
    normalTransparent,
    dotStyle,
    colorType,
    primaryColor,
    secondaryColor,
    backgroundColor,
    transparentBg,
    logoImage,
    logoSizePercent,
    logoShape,
    logoBgColor,
    frameStyle,
    frameText,
    is3D,
  ]);

  // Interactive 3D mouse hover tilt
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!is3D || generatorMode !== 'creative') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: x * 22, y: -y * 22 });
  };

  const handleMouseLeave = () => {
    setTilt({ x: 0, y: 0 });
  };

  // Download high-resolution PNG
  const handleDownloadPng = async (highRes = false) => {
    trackToolEvent('tool_use', 'qr', 'Gerador de QR Code', 'download_png');
    try {
    const tempCanvas = document.createElement('canvas');

    if (generatorMode === 'normal') {
      await renderCustomQr(tempCanvas, {
        text: getPayload(),
        size: highRes ? 1200 : 600,
        dotStyle: 'squares',
        colorType: 'solid',
        primaryColor: normalFgColor,
        gradientSecondaryColor: normalFgColor,
        backgroundColor: normalBgColor,
        transparentBg: normalTransparent,
        logoImage: null,
        logoSizePercent: 0,
        logoShape: 'square',
        logoBgColor: '#ffffff',
        frameStyle: 'none',
        frameText: '',
        is3D: false,
      });
    } else {
      await renderCustomQr(tempCanvas, {
        text: getPayload(),
        size: highRes ? 1200 : 600,
        dotStyle,
        colorType,
        primaryColor,
        gradientSecondaryColor: secondaryColor,
        backgroundColor,
        transparentBg,
        logoImage,
        logoSizePercent,
        logoShape,
        logoBgColor,
        frameStyle,
        frameText,
        is3D,
      });
    }

    const url = tempCanvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `qrcode-${generatorMode === 'normal' ? 'padrao' : is3D ? '3d-mockup' : 'criativo'}-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    trackToolEvent('tool_success', 'qr', 'Gerador de QR Code', 'download_png');
    } catch (error) {
      trackToolEvent('tool_error', 'qr', 'Gerador de QR Code', 'download_png');
      throw error;
    }
  };

  // Copy PNG image directly to clipboard
  const handleCopyImageToClipboard = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    trackToolEvent('tool_use', 'qr', 'Gerador de QR Code', 'copy_png');

    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => {
          if (result) resolve(result);
          else reject(new Error('Não foi possível preparar a imagem para cópia.'));
        });
      });
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedImage(true);
      trackToolEvent('tool_success', 'qr', 'Gerador de QR Code', 'copy_png');
      setTimeout(() => setCopiedImage(false), 2000);
    } catch (err) {
      trackToolEvent('tool_error', 'qr', 'Gerador de QR Code', 'copy_png');
      console.warn('Erro ao copiar imagem:', err);
    }
  };

  const filteredPresets = LOGO_PRESETS.filter(
    (p) => logoFilter === 'all' || p.category === logoFilter
  );

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <input
        ref={logoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/svg+xml,image/webp"
        onChange={(e) => e.target.files?.[0] && handleLogoUpload(e.target.files[0])}
        className="hidden"
      />

      {/* Header */}
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#00703a] mb-1">
          <span>Personalize o seu código</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Gerador de QR Code
        </h1>
        <p className="mt-1 text-sm text-neutral-400">
          Alterne entre o <strong>Modo Normal</strong>, simples e direto ao ponto, e o <strong>Modo Criativo & 3D</strong>, com logos de marcas, gradientes e perspectiva.
        </p>
      </div>

      {/* Mode Selector Tabs (Modo Normal vs Modo Criativo & 3D) */}
      <div className="flex items-center gap-2 p-1.5 rounded-xl bg-surface-card border border-line-default max-w-md">
        <button
          onClick={() => {
            setGeneratorMode('normal');
            setIs3D(false);
          }}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-lg transition-all ${
            generatorMode === 'normal'
              ? 'bg-surface-raised text-white shadow-sm ring-1 ring-neutral-700'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <QrCode className="h-4 w-4 text-[#00703a]" />
          <span>Modo Normal (Padrão)</span>
        </button>

        <button
          onClick={() => {
            setGeneratorMode('creative');
            if (!logoImage && selectedPresetId) {
              const preset = LOGO_PRESETS.find((p) => p.id === selectedPresetId);
              if (preset) {
                const img = new Image();
                img.onload = () => setLogoImage(img);
                img.src = preset.svgDataUri;
              }
            }
          }}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-lg transition-all ${
            generatorMode === 'creative'
              ? 'bg-[#00703a] text-white shadow-sm'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          <span>Modo Criativo & 3D</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Columns: Inputs & Controls */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. Content & Type */}
          <div className="rounded-xl border border-line-default bg-surface-card p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#00703a]" />
              <span>1. Conteúdo / Destino do QR</span>
            </h3>

            {/* Type selector */}
            <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-surface-low border border-line-default">
              <button
                onClick={() => setType('url')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  type === 'url' ? 'bg-[#00703a] text-white font-semibold' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>URL / Site</span>
              </button>
              <button
                onClick={() => setType('localhost')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  type === 'localhost' ? 'bg-[#00703a] text-white font-semibold' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Link className="h-3.5 w-3.5" />
                <span>Localhost Dev</span>
              </button>
              <button
                onClick={() => setType('wifi')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  type === 'wifi' ? 'bg-[#00703a] text-white font-semibold' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Wifi className="h-3.5 w-3.5" />
                <span>Wi-Fi</span>
              </button>
              <button
                onClick={() => setType('text')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  type === 'text' ? 'bg-[#00703a] text-white font-semibold' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Texto</span>
              </button>
            </div>

            {/* Type input fields */}
            {type === 'url' && (
              <input
                type="url"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="https://exemplo.com"
                className="w-full px-3 py-2 text-xs bg-surface-low border border-line-default rounded-lg text-white font-mono focus:outline-none focus:border-[#00703a]"
              />
            )}

            {type === 'localhost' && (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <div className="px-3 py-2 text-xs bg-surface-card border border-line-default rounded-lg text-neutral-400 font-mono">
                    http://localhost:
                  </div>
                  <input
                    type="text"
                    value={localhostPort}
                    onChange={(e) => setLocalhostPort(e.target.value)}
                    placeholder="3000"
                    className="w-24 px-3 py-2 text-xs bg-surface-low border border-line-default rounded-lg text-white font-mono"
                  />
                </div>
                <div className="flex gap-2 text-[11px] text-neutral-400">
                  <span>Portas:</span>
                  {['3000', '5173', '8080', '4321'].map((p) => (
                    <button key={p} onClick={() => setLocalhostPort(p)} className="underline hover:text-white font-mono">
                      :{p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {type === 'wifi' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">Nome da Rede (SSID)</label>
                  <input
                    type="text"
                    value={wifiSsid}
                    onChange={(e) => setWifiSsid(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-surface-low border border-line-default rounded-lg text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">Senha</label>
                  <input
                    type="password"
                    value={wifiPass}
                    onChange={(e) => setWifiPass(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-surface-low border border-line-default rounded-lg text-white font-mono"
                  />
                </div>
              </div>
            )}

            {type === 'text' && (
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={2}
                className="w-full px-3 py-2 text-xs bg-surface-low border border-line-default rounded-lg text-white font-mono"
              />
            )}
          </div>

          {/* NORMAL MODE CONTROLS */}
          {generatorMode === 'normal' && (
            <div className="rounded-xl border border-line-default bg-surface-card p-5 space-y-4">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Sliders className="h-4 w-4 text-[#00703a]" />
                <span>2. Opções Básicas (Modo Normal)</span>
              </h3>
              <p className="text-xs text-neutral-400">
                Padrão clássico de alta legibilidade, ideal para impressão em etiquetas, notas fiscais, crachás e comprovantes.
              </p>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-300 mb-1">Cor do QR Code</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={normalFgColor}
                      onChange={(e) => setNormalFgColor(e.target.value)}
                      className="h-8 w-10 bg-transparent cursor-pointer rounded border border-line-default"
                    />
                    <span className="text-xs font-mono text-neutral-300">{normalFgColor}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-300 mb-1">Cor de Fundo</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={normalBgColor}
                      disabled={normalTransparent}
                      onChange={(e) => setNormalBgColor(e.target.value)}
                      className="h-8 w-10 bg-transparent cursor-pointer rounded border border-line-default disabled:opacity-30"
                    />
                    <label className="flex items-center gap-1.5 text-xs text-neutral-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={normalTransparent}
                        onChange={(e) => setNormalTransparent(e.target.checked)}
                        className="rounded border-line-default bg-surface-low text-[#00703a] focus:ring-0"
                      />
                      <span>Fundo Transparente</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex gap-2 pt-2 border-t border-line-default text-xs text-neutral-400">
                <span>Presets clássicos:</span>
                <button
                  onClick={() => {
                    setNormalFgColor('#000000');
                    setNormalBgColor('#ffffff');
                    setNormalTransparent(false);
                  }}
                  className="underline hover:text-white"
                >
                  Preto no Branco
                </button>
                <button
                  onClick={() => {
                    setNormalFgColor('#ffffff');
                    setNormalBgColor('#000000');
                    setNormalTransparent(false);
                  }}
                  className="underline hover:text-white"
                >
                  Branco no Preto
                </button>
                <button
                  onClick={() => {
                    setNormalFgColor('#00703a');
                    setNormalTransparent(true);
                  }}
                  className="underline hover:text-white"
                >
                  Verde Transparente
                </button>
              </div>
            </div>
          )}

          {/* CREATIVE MODE CONTROLS */}
          {generatorMode === 'creative' && (
            <>
              {/* 2. Logos Reais de Empresas */}
              <div className="rounded-xl border border-line-default bg-surface-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#00703a]" />
                    <span>2. Logos de marcas</span>
                  </h3>
                  {logoImage && (
                    <button
                      onClick={() => {
                        setLogoImage(null);
                        setSelectedPresetId(null);
                      }}
                      className="flex items-center gap-1 text-xs text-rose-400 hover:underline"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Sem Logo</span>
                    </button>
                  )}
                </div>

                {/* Categories */}
                <div className="flex gap-1.5 p-1 rounded-lg bg-surface-low border border-line-default text-xs">
                  <button
                    onClick={() => setLogoFilter('all')}
                    className={`px-2.5 py-0.5 rounded ${logoFilter === 'all' ? 'bg-surface-raised text-white font-medium' : 'text-neutral-400'}`}
                  >
                    Todas
                  </button>
                  <button
                    onClick={() => setLogoFilter('tech')}
                    className={`px-2.5 py-0.5 rounded ${logoFilter === 'tech' ? 'bg-surface-raised text-white font-medium' : 'text-neutral-400'}`}
                  >
                    Tecnologia
                  </button>
                  <button
                    onClick={() => setLogoFilter('social')}
                    className={`px-2.5 py-0.5 rounded ${logoFilter === 'social' ? 'bg-surface-raised text-white font-medium' : 'text-neutral-400'}`}
                  >
                    Redes Sociais
                  </button>
                  <button
                    onClick={() => setLogoFilter('payment')}
                    className={`px-2.5 py-0.5 rounded ${logoFilter === 'payment' ? 'bg-surface-raised text-white font-medium' : 'text-neutral-400'}`}
                  >
                    Pagamentos (PIX)
                  </button>
                </div>

                {/* Real logos grid */}
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {filteredPresets.map((preset) => (
                    <button
                      key={preset.id}
                      onClick={() => {
                        setSelectedPresetId(preset.id);
                        const img = new Image();
                        img.crossOrigin = 'anonymous';
                        img.onload = () => setLogoImage(img);
                        img.src = preset.svgDataUri;
                      }}
                      className={`flex items-center gap-2 p-2 rounded-lg border transition-colors ${
                        selectedPresetId === preset.id
                          ? 'bg-[#00703a]/25 border-[#00703a] text-[#00703a] font-semibold'
                          : 'bg-surface-low border-line-default text-neutral-300 hover:text-white hover:border-line-strong'
                      }`}
                    >
                      <div className="h-5 w-5 flex items-center justify-center shrink-0">
                        <img src={preset.svgDataUri} alt={preset.name} className="max-h-full max-w-full" />
                      </div>
                      <span className="text-xs truncate">{preset.name}</span>
                    </button>
                  ))}
                </div>

                <div className="pt-2">
                  <button
                    onClick={() => logoInputRef.current?.click()}
                    className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#00703a] hover:bg-[#00703a] text-white transition-colors"
                  >
                    <UploadCloud className="h-4 w-4" />
                    <span>Fazer Upload de Outra Logo</span>
                  </button>
                </div>

                {/* Logo size and plate options */}
                {logoImage && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-line-default">
                    <div>
                      <div className="flex justify-between text-[11px] text-neutral-400 mb-1">
                        <span>Tamanho da Logo</span>
                        <span className="font-mono text-[#00703a]">{logoSizePercent}%</span>
                      </div>
                      <input
                        type="range"
                        min="15"
                        max="30"
                        value={logoSizePercent}
                        onChange={(e) => setLogoSizePercent(parseInt(e.target.value))}
                        className="w-full accent-[#00703a] cursor-pointer"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-neutral-400 mb-1">Placa Protetora</label>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => setLogoShape('circle')}
                          className={`flex-1 py-1 text-xs rounded border ${
                            logoShape === 'circle' ? 'border-[#00703a] text-[#00703a] bg-surface-low' : 'border-line-default text-neutral-400'
                          }`}
                        >
                          Círculo
                        </button>
                        <button
                          onClick={() => setLogoShape('rounded')}
                          className={`flex-1 py-1 text-xs rounded border ${
                            logoShape === 'rounded' ? 'border-[#00703a] text-[#00703a] bg-surface-low' : 'border-line-default text-neutral-400'
                          }`}
                        >
                          Squircle
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-neutral-400 mb-1">Fundo da Placa</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={logoBgColor}
                          onChange={(e) => setLogoBgColor(e.target.value)}
                          className="h-7 w-9 bg-transparent cursor-pointer rounded border border-line-default"
                        />
                        <span className="text-[11px] font-mono text-neutral-400">{logoBgColor}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Estilos dos Pontos & Gradientes */}
              <div className="rounded-xl border border-line-default bg-surface-card p-5 space-y-4">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Palette className="h-4 w-4 text-[#00703a]" />
                  <span>3. Formato dos Pontos & Cores</span>
                </h3>

                <div>
                  <label className="block text-xs text-neutral-400 mb-1.5">Módulos</label>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { id: 'dots', label: 'Círculos' },
                      { id: 'rounded', label: 'Squircle' },
                      { id: 'squares', label: 'Quadrados' },
                      { id: 'diamond', label: 'Diamante' },
                    ].map((s) => (
                      <button
                        key={s.id}
                        onClick={() => setDotStyle(s.id as any)}
                        className={`py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          dotStyle === s.id
                            ? 'border-[#00703a] bg-[#00703a]/25 text-[#00703a] font-semibold'
                            : 'border-line-default bg-surface-low text-neutral-400 hover:text-white'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-neutral-400">Tipo de Cor:</label>
                    <div className="flex gap-1 p-0.5 rounded bg-surface-low border border-line-default text-[11px]">
                      <button
                        onClick={() => setColorType('solid')}
                        className={`px-2 py-0.5 rounded ${colorType === 'solid' ? 'bg-surface-raised text-white font-medium' : 'text-neutral-400'}`}
                      >
                        Sólida
                      </button>
                      <button
                        onClick={() => setColorType('gradient')}
                        className={`px-2 py-0.5 rounded ${colorType === 'gradient' ? 'bg-surface-raised text-white font-medium' : 'text-neutral-400'}`}
                      >
                        Gradiente
                      </button>
                    </div>
                  </div>

                  {/* Gradient pickers */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-neutral-400 mb-1">Cor Primária</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={primaryColor}
                          onChange={(e) => setPrimaryColor(e.target.value)}
                          className="h-7 w-9 bg-transparent cursor-pointer rounded border border-line-default"
                        />
                        <span className="text-[11px] font-mono text-neutral-400">{primaryColor}</span>
                      </div>
                    </div>

                    {colorType === 'gradient' && (
                      <div>
                        <label className="block text-[11px] text-neutral-400 mb-1">Cor Secundária</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={secondaryColor}
                            onChange={(e) => setSecondaryColor(e.target.value)}
                            className="h-7 w-9 bg-transparent cursor-pointer rounded border border-line-default"
                          />
                          <span className="text-[11px] font-mono text-neutral-400">{secondaryColor}</span>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] text-neutral-400 mb-1">Fundo</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={backgroundColor}
                          disabled={transparentBg}
                          onChange={(e) => setBackgroundColor(e.target.value)}
                          className="h-7 w-9 bg-transparent cursor-pointer rounded border border-line-default disabled:opacity-30"
                        />
                        <label className="flex items-center gap-1 text-[11px] text-neutral-400 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={transparentBg}
                            onChange={(e) => setTransparentBg(e.target.checked)}
                            className="rounded border-line-default bg-surface-low text-[#00703a] focus:ring-0"
                          />
                          <span>Transparente</span>
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. Molduras & Badges */}
              <div className="rounded-xl border border-line-default bg-surface-card p-5 space-y-4">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Type className="h-4 w-4 text-[#00703a]" />
                  <span>4. Moldura e Chamada para Ação</span>
                </h3>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => setFrameStyle('none')}
                    className={`py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      frameStyle === 'none' ? 'border-[#00703a] bg-[#00703a]/25 text-[#00703a] font-semibold' : 'border-line-default bg-surface-low text-neutral-400'
                    }`}
                  >
                    Sem Moldura
                  </button>
                  <button
                    onClick={() => setFrameStyle('bottom-badge')}
                    className={`py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      frameStyle === 'bottom-badge' ? 'border-[#00703a] bg-[#00703a]/25 text-[#00703a] font-semibold' : 'border-line-default bg-surface-low text-neutral-400'
                    }`}
                  >
                    Badge Inferior
                  </button>
                  <button
                    onClick={() => setFrameStyle('top-banner')}
                    className={`py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      frameStyle === 'top-banner' ? 'border-[#00703a] bg-[#00703a]/25 text-[#00703a] font-semibold' : 'border-line-default bg-surface-low text-neutral-400'
                    }`}
                  >
                    Banner Superior
                  </button>
                </div>

                {frameStyle !== 'none' && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={frameText}
                      onChange={(e) => setFrameText(e.target.value)}
                      placeholder="ESCANEIE AQUI"
                      className="w-full px-3 py-1.5 text-xs bg-surface-low border border-line-default rounded-lg text-white font-mono uppercase"
                    />
                    <div className="flex gap-2 text-[11px] text-neutral-400">
                      <span>Atalhos:</span>
                      {['ESCANEIE AQUI', 'ACESSE O SITE', 'PAGUE COM PIX', 'WI-FI GRÁTIS'].map((txt) => (
                        <button key={txt} onClick={() => setFrameText(txt)} className="underline hover:text-white">
                          {txt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Right Column: Live Interactive Preview & Download */}
        <div className="lg:col-span-5 space-y-5 sticky top-20">
          <div className="rounded-2xl border border-line-default bg-surface-card p-6 flex flex-col items-center justify-center text-center space-y-5 shadow-2xl">
            {/* Header / 3D toggle */}
            <div className="w-full flex items-center justify-between pb-3 border-b border-line-default">
              <span className="text-xs font-semibold text-white">
                {generatorMode === 'normal' ? 'Visualização Clássica 2D' : 'Visualização em Tempo Real'}
              </span>

              {generatorMode === 'creative' && (
                <button
                  onClick={() => setIs3D(!is3D)}
                  className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg border transition-all ${
                    is3D
                      ? 'bg-[#00703a]/30 border-[#00703a] text-[#00703a] ring-2 ring-[#00703a]/20'
                      : 'bg-surface-low border-line-default text-neutral-400 hover:text-white'
                  }`}
                >
                  <Box className="h-3.5 w-3.5" />
                  <span>{is3D ? '3D Isométrico Ativo' : 'Ativar Efeito 3D'}</span>
                </button>
              )}
            </div>

            {/* Canvas Container */}
            <div
              onMouseMove={handleMouseMove}
              onMouseLeave={handleMouseLeave}
              style={{
                perspective: is3D && generatorMode === 'creative' ? 1000 : undefined,
              }}
              className="p-4 rounded-xl flex items-center justify-center cursor-pointer transition-transform duration-150"
            >
              <div
                style={{
                  transform:
                    is3D && generatorMode === 'creative'
                      ? `rotateX(${tilt.y}deg) rotateY(${tilt.x}deg) scale(1.02)`
                      : undefined,
                  transition: is3D ? 'transform 0.1s ease-out' : undefined,
                }}
                className={is3D && generatorMode === 'creative' ? 'drop-shadow-[0_20px_35px_rgba(0,0,0,0.6)]' : ''}
              >
                <canvas
                  ref={canvasRef}
                  className="max-h-[360px] max-w-full rounded-xl object-contain shadow-md"
                />
              </div>
            </div>

            {is3D && generatorMode === 'creative' && (
              <p className="text-[11px] text-[#00703a]/90 font-medium">
                💡 Passe o cursor para inclinar a placa 3D.
              </p>
            )}

            {/* Export Buttons */}
            <div className="w-full space-y-2.5 pt-2">
              <button
                onClick={() => handleDownloadPng(false)}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-bold text-white bg-[#00703a] hover:bg-[#00703a] rounded-xl shadow-lg transition-colors"
              >
                <Download className="h-4 w-4" />
                <span>
                  {generatorMode === 'normal'
                    ? 'Baixar QR Code Padrão (PNG)'
                    : is3D
                    ? 'Baixar Mockup 3D (PNG)'
                    : 'Baixar QR Code Criativo (PNG)'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handleDownloadPng(true)}
                  className="flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-medium text-neutral-300 bg-surface-raised hover:bg-surface-overlay rounded-lg transition-colors"
                  title="Baixar em altíssima resolução para impressão"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Alta Resolução (2K)</span>
                </button>

                <button
                  onClick={handleCopyImageToClipboard}
                  className="flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-medium text-neutral-300 bg-surface-raised hover:bg-surface-overlay rounded-lg transition-colors"
                  title="Copiar imagem direto para colar"
                >
                  {copiedImage ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#00703a]" />
                      <span>Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copiar Imagem</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
