import React, { useState } from 'react';
import {
  Columns,
  Split,
  FileImage,
  CheckSquare,
  FileCode,
  QrCode,
  Wand2,
  Maximize2,
  Minimize2,
  ArrowLeftRight,
  FolderTree,
  Kanban,
  Sparkles,
} from 'lucide-react';
import { AssetOrganizer } from '../tools/AssetOrganizer.tsx';
import { BackgroundRemover } from '../tools/BackgroundRemover.tsx';
import { ImageConverter } from '../tools/ImageConverter.tsx';
import { DevTaskList } from './DevTaskList.tsx';
import { JsonFormatter } from '../tools/JsonFormatter.tsx';
import { QrGenerator } from '../tools/QrGenerator.tsx';

type WorkspaceTool = 'organizer' | 'remover' | 'converter' | 'tasks' | 'json' | 'qr';

export const DevWorkspace: React.FC = () => {
  const [leftTool, setLeftTool] = useState<WorkspaceTool>('organizer');
  const [rightTool, setRightTool] = useState<WorkspaceTool>('tasks');
  const [splitRatio, setSplitRatio] = useState<'50-50' | '65-35' | '35-65'>('50-50');
  const [maximizedPane, setMaximizedPane] = useState<'left' | 'right' | null>(null);
  const [sharedFile, setSharedFile] = useState<File | null>(null);

  const tools: { id: WorkspaceTool; label: string; icon: React.ReactNode }[] = [
    { id: 'organizer', label: 'Asset Organizer', icon: <FolderTree className="h-3.5 w-3.5" /> },
    { id: 'tasks', label: 'Kanban & To-Do', icon: <Kanban className="h-3.5 w-3.5" /> },
    { id: 'remover', label: 'Removedor de Fundo', icon: <Wand2 className="h-3.5 w-3.5" /> },
    { id: 'converter', label: 'Conversor', icon: <FileImage className="h-3.5 w-3.5" /> },
    { id: 'json', label: 'Formatador JSON', icon: <FileCode className="h-3.5 w-3.5" /> },
    { id: 'qr', label: 'Gerador QR', icon: <QrCode className="h-3.5 w-3.5" /> },
  ];

  const handleSwap = () => {
    const temp = leftTool;
    setLeftTool(rightTool);
    setRightTool(temp);
  };

  const handleFileTransferred = (file: File) => {
    setSharedFile(file);
    // If the other pane is not organizer, switch it to organizer so the user sees the file
    if (leftTool !== 'organizer' && rightTool !== 'organizer') {
      setLeftTool('organizer');
    }
  };

  const renderTool = (toolId: WorkspaceTool) => {
    switch (toolId) {
      case 'organizer':
        return <AssetOrganizer externalFile={sharedFile} />;
      case 'remover':
        return <BackgroundRemover onSendToOrganizer={handleFileTransferred} />;
      case 'converter':
        return <ImageConverter />;
      case 'tasks':
        return <DevTaskList />;
      case 'json':
        return <JsonFormatter />;
      case 'qr':
        return <QrGenerator />;
      default:
        return null;
    }
  };

  // Determine grid column width classes based on split ratio and maximize state
  let leftWidthClass = 'w-full lg:w-1/2';
  let rightWidthClass = 'w-full lg:w-1/2';

  if (maximizedPane === 'left') {
    leftWidthClass = 'w-full';
    rightWidthClass = 'hidden';
  } else if (maximizedPane === 'right') {
    leftWidthClass = 'hidden';
    rightWidthClass = 'w-full';
  } else if (splitRatio === '65-35') {
    leftWidthClass = 'w-full lg:w-[65%]';
    rightWidthClass = 'w-full lg:w-[35%]';
  } else if (splitRatio === '35-65') {
    leftWidthClass = 'w-full lg:w-[35%]';
    rightWidthClass = 'w-full lg:w-[65%]';
  }

  return (
    <div className="space-y-4">
      {/* Top Split Workspace Controller Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            <Split className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <span>Dev Workspace — Tela Dividida</span>
              <span className="text-[10px] font-mono font-normal uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                Lado a Lado
              </span>
            </h2>
          </div>
        </div>

        {/* Ratio, Presets, and Swap controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Combo Presets */}
          <div className="hidden sm:flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs">
            <span className="text-[10px] text-slate-500 uppercase font-mono px-1">Presets:</span>
            <button
              onClick={() => {
                setLeftTool('organizer');
                setRightTool('tasks');
                setMaximizedPane(null);
              }}
              className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                leftTool === 'organizer' && rightTool === 'tasks'
                  ? 'bg-emerald-600 text-white font-medium'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Organizer + Kanban
            </button>
            <button
              onClick={() => {
                setLeftTool('organizer');
                setRightTool('remover');
                setMaximizedPane(null);
              }}
              className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                leftTool === 'organizer' && rightTool === 'remover'
                  ? 'bg-emerald-600 text-white font-medium'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Organizer + Fundo
            </button>
          </div>

          {maximizedPane === null && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950 border border-slate-800 text-xs">
              <button
                onClick={() => setSplitRatio('50-50')}
                className={`px-2.5 py-1 rounded transition-colors ${
                  splitRatio === '50-50' ? 'bg-slate-800 text-white font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                50 / 50
              </button>
              <button
                onClick={() => setSplitRatio('65-35')}
                className={`px-2.5 py-1 rounded transition-colors ${
                  splitRatio === '65-35' ? 'bg-slate-800 text-white font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                65 / 35
              </button>
              <button
                onClick={() => setSplitRatio('35-65')}
                className={`px-2.5 py-1 rounded transition-colors ${
                  splitRatio === '35-65' ? 'bg-slate-800 text-white font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                35 / 65
              </button>
            </div>
          )}

          <button
            onClick={handleSwap}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 hover:text-white rounded-lg transition-colors"
            title="Inverter Painéis Esquerdo e Direito"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Inverter Lados</span>
          </button>
        </div>
      </div>

      {/* The Dual Split Viewport */}
      <div className="flex flex-col lg:flex-row gap-5 items-stretch min-h-[750px]">
        {/* Left Split Pane */}
        <div
          className={`${leftWidthClass} flex flex-col rounded-2xl border border-slate-800 bg-slate-950/60 p-4 transition-all duration-200`}
        >
          {/* Pane Header & Tool Switcher */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-[80%] pb-1">
              {tools.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setLeftTool(t.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs whitespace-nowrap transition-colors ${
                    leftTool === t.id
                      ? 'bg-emerald-600 text-white font-medium shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            <button
              onClick={() => setMaximizedPane(maximizedPane === 'left' ? null : 'left')}
              className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 transition-colors"
              title={maximizedPane === 'left' ? 'Restaurar Painel' : 'Maximizar Painel'}
            >
              {maximizedPane === 'left' ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Pane Content */}
          <div className="flex-1 overflow-y-auto">
            {renderTool(leftTool)}
          </div>
        </div>

        {/* Center Splitter Divider on Desktop */}
        {maximizedPane === null && (
          <div className="hidden lg:flex flex-col items-center justify-center -mx-1 text-slate-700">
            <div className="h-full w-px bg-slate-800/80" />
          </div>
        )}

        {/* Right Split Pane */}
        <div
          className={`${rightWidthClass} flex flex-col rounded-2xl border border-slate-800 bg-slate-950/60 p-4 transition-all duration-200`}
        >
          {/* Pane Header & Tool Switcher */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-[80%] pb-1">
              {tools.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setRightTool(t.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs whitespace-nowrap transition-colors ${
                    rightTool === t.id
                      ? 'bg-emerald-600 text-white font-medium shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            <button
              onClick={() => setMaximizedPane(maximizedPane === 'right' ? null : 'right')}
              className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 transition-colors"
              title={maximizedPane === 'right' ? 'Restaurar Painel' : 'Maximizar Painel'}
            >
              {maximizedPane === 'right' ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Pane Content */}
          <div className="flex-1 overflow-y-auto">
            {renderTool(rightTool)}
          </div>
        </div>
      </div>
    </div>
  );
};
