import React, { useState, useEffect, useRef } from 'react';
import {
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  Tag,
  Sparkles,
  GripVertical,
  Kanban,
  ListTodo,
  Clock,
  ArrowRight,
  ArrowLeft,
  Search,
  Filter,
  Check,
  Download,
  Upload,
  RefreshCw,
  FolderPlus,
  AlertCircle,
  ChevronRight,
  Layers,
} from 'lucide-react';
import { DevTask, DevProject } from '../../types/index.ts';

const STORAGE_KEY_TASKS = 'tooldev_kanban_tasks_v3';
const STORAGE_KEY_PROJECTS = 'tooldev_kanban_projects_v3';

export const DevTaskList: React.FC = () => {
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPriority, setSelectedPriority] = useState<'all' | 'high' | 'medium' | 'low'>('all');

  const [projects, setProjects] = useState<DevProject[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PROJECTS);
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return [
      { id: 'proj-1', name: 'Web & Landing' },
      { id: 'proj-2', name: 'App Flutter' },
      { id: 'proj-3', name: 'Design & Assets' },
    ];
  });

  const [activeProjectId, setActiveProjectId] = useState<string>('all');

  const [tasks, setTasks] = useState<DevTask[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_TASKS);
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return [
      {
        id: 't-1',
        projectId: 'proj-1',
        title: 'Preparar imagens em lote para WebP com Asset Organizer',
        completed: false,
        status: 'todo',
        priority: 'high',
        createdAt: Date.now() - 3600000 * 4,
      },
      {
        id: 't-2',
        projectId: 'proj-3',
        title: 'Remover fundo da foto principal de produto (100% local com IA)',
        completed: false,
        status: 'in_progress',
        priority: 'high',
        createdAt: Date.now() - 3600000 * 2,
      },
      {
        id: 't-3',
        projectId: 'proj-1',
        title: 'Gerar QR Code customizado do localhost para teste no celular',
        completed: true,
        status: 'done',
        priority: 'medium',
        createdAt: Date.now() - 3600000 * 8,
      },
      {
        id: 't-4',
        projectId: 'proj-2',
        title: 'Estruturar pastas de assets e registrar no pubspec.yaml',
        completed: true,
        status: 'done',
        priority: 'high',
        createdAt: Date.now() - 3600000 * 6,
      },
      {
        id: 't-5',
        projectId: 'proj-1',
        title: 'Validar pontuação de LCP e Core Web Vitals no PageSpeed',
        completed: false,
        status: 'todo',
        priority: 'medium',
        createdAt: Date.now() - 3600000 * 1,
      },
    ];
  });

  // Drag and drop state
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<'todo' | 'in_progress' | 'done' | null>(null);

  // New task inline state
  const [columnNewTaskInput, setColumnNewTaskInput] = useState<{ [key: string]: string }>({});
  const [columnNewTaskPriority, setColumnNewTaskPriority] = useState<{ [key: string]: 'low' | 'medium' | 'high' }>({
    todo: 'medium',
    in_progress: 'medium',
    done: 'low',
  });

  const [newProjectName, setNewProjectName] = useState('');
  const [showNewProjectInput, setShowNewProjectInput] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_TASKS, JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_PROJECTS, JSON.stringify(projects));
  }, [projects]);

  // Filter tasks
  const filteredTasks = tasks.filter((t) => {
    const matchesProject = activeProjectId === 'all' ? true : t.projectId === activeProjectId;
    const matchesPriority = selectedPriority === 'all' ? true : t.priority === selectedPriority;
    const matchesSearch = searchQuery.trim() === ''
      ? true
      : t.title.toLowerCase().includes(searchQuery.toLowerCase().trim());
    return matchesProject && matchesPriority && matchesSearch;
  });

  const getProjectName = (projId: string) => {
    const p = projects.find((item) => item.id === projId);
    return p ? p.name : 'Geral';
  };

  // Drag Handlers
  const handleDragStart = (e: React.DragEvent, id: string) => {
    e.dataTransfer.setData('text/plain', id);
    setDraggedTaskId(id);
  };

  const handleDragOver = (e: React.DragEvent, column: 'todo' | 'in_progress' | 'done') => {
    e.preventDefault();
    setDragOverColumn(column);
  };

  const handleDragLeave = () => {
    setDragOverColumn(null);
  };

  const handleDrop = (e: React.DragEvent, targetStatus: 'todo' | 'in_progress' | 'done') => {
    e.preventDefault();
    setDragOverColumn(null);
    const taskId = draggedTaskId || e.dataTransfer.getData('text/plain');
    if (!taskId) return;

    setTasks((prev) =>
      prev.map((t) => {
        if (t.id === taskId) {
          return {
            ...t,
            status: targetStatus,
            completed: targetStatus === 'done',
          };
        }
        return t;
      })
    );
    setDraggedTaskId(null);
  };

  // 1-Click Status Moves (No drag required!)
  const handleMoveStatus = (id: string, newStatus: 'todo' | 'in_progress' | 'done') => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id === id) {
          return {
            ...t,
            status: newStatus,
            completed: newStatus === 'done',
          };
        }
        return t;
      })
    );
  };

  const handleToggleCompleted = (id: string) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id === id) {
          const nextCompleted = !t.completed;
          return {
            ...t,
            completed: nextCompleted,
            status: nextCompleted ? 'done' : 'todo',
          };
        }
        return t;
      })
    );
  };

  const handleDeleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const handleAddInlineTask = (status: 'todo' | 'in_progress' | 'done') => {
    const title = (columnNewTaskInput[status] || '').trim();
    if (!title) return;

    const targetProject = activeProjectId === 'all' ? (projects[0]?.id || 'proj-1') : activeProjectId;
    const priority = columnNewTaskPriority[status] || 'medium';

    const newTask: DevTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      projectId: targetProject,
      title,
      completed: status === 'done',
      status,
      priority,
      createdAt: Date.now(),
    };

    setTasks((prev) => [...prev, newTask]);
    setColumnNewTaskInput((prev) => ({ ...prev, [status]: '' }));
  };

  const handleCreateProject = () => {
    if (!newProjectName.trim()) return;
    const newProj: DevProject = {
      id: `proj-${Date.now()}`,
      name: newProjectName.trim(),
    };
    setProjects((prev) => [...prev, newProj]);
    setActiveProjectId(newProj.id);
    setNewProjectName('');
    setShowNewProjectInput(false);
  };

  const handleClearCompleted = () => {
    if (window.confirm('Deseja realmente remover todas as tarefas concluídas?')) {
      setTasks((prev) => prev.filter((t) => !t.completed && t.status !== 'done'));
    }
  };

  const handleAddPresetTasks = (presetType: 'assets' | 'performance' | 'flutter') => {
    const targetProject = activeProjectId === 'all' ? (projects[0]?.id || 'proj-1') : activeProjectId;

    let presets: { title: string; status: 'todo' | 'in_progress' | 'done'; priority: 'low' | 'medium' | 'high' }[] = [];

    if (presetType === 'assets') {
      presets = [
        { title: 'Organizar fotos brutas com padrão kebab-case no Asset Organizer', status: 'todo', priority: 'high' },
        { title: 'Remover fundo das fotos de produtos com IA local', status: 'in_progress', priority: 'high' },
        { title: 'Converter para WebP com 85% de qualidade e baixar ZIP', status: 'done', priority: 'medium' },
        { title: 'Importar snippets em React/Next.js no código-fonte', status: 'todo', priority: 'medium' },
      ];
    } else if (presetType === 'performance') {
      presets = [
        { title: 'Testar pontuação Core Web Vitals no Lighthouse (LCP < 2.5s)', status: 'todo', priority: 'high' },
        { title: 'Garantir dimensões explícitas (width/height) nas tags de imagem', status: 'in_progress', priority: 'high' },
        { title: 'Verificar suporte a fallback WebP/AVIF em navegadores antigos', status: 'done', priority: 'low' },
        { title: 'Implementar lazy loading nativo (loading="lazy")', status: 'todo', priority: 'medium' },
      ];
    } else {
      presets = [
        { title: 'Criar estrutura de pastas assets/images/ e assets/icons/ no Flutter', status: 'todo', priority: 'high' },
        { title: 'Atualizar pubspec.yaml declarando caminhos de assets', status: 'in_progress', priority: 'high' },
        { title: 'Gerar ícones 2x e 3x para telas de alta densidade', status: 'todo', priority: 'medium' },
        { title: 'Testar carregamento em dispositivo físico via QR Code', status: 'done', priority: 'low' },
      ];
    }

    const newTasks: DevTask[] = presets.map((p, idx) => ({
      id: `task-preset-${Date.now()}-${idx}`,
      projectId: targetProject,
      title: p.title,
      completed: p.status === 'done',
      status: p.status,
      priority: p.priority,
      createdAt: Date.now() + idx,
    }));

    setTasks((prev) => [...prev, ...newTasks]);
  };

  const handleExportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify({ tasks, projects }, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `tooldev-tasks-backup-${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed.tasks && Array.isArray(parsed.tasks)) {
          setTasks(parsed.tasks);
          if (parsed.projects && Array.isArray(parsed.projects)) {
            setProjects(parsed.projects);
          }
        }
      } catch (err) {
        alert('Arquivo JSON inválido.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const columns: {
    id: 'todo' | 'in_progress' | 'done';
    title: string;
    subtitle: string;
    color: string;
    badgeColor: string;
  }[] = [
    {
      id: 'todo',
      title: 'A Fazer',
      subtitle: 'Backlog & Próximas',
      color: 'border-slate-800',
      badgeColor: 'bg-slate-800 text-slate-300',
    },
    {
      id: 'in_progress',
      title: 'Em Progresso',
      subtitle: 'Sendo executadas agora',
      color: 'border-amber-500/30',
      badgeColor: 'bg-amber-500/10 text-amber-400',
    },
    {
      id: 'done',
      title: 'Concluído',
      subtitle: 'Finalizadas com sucesso',
      color: 'border-emerald-500/30',
      badgeColor: 'bg-emerald-500/10 text-emerald-400',
    },
  ];

  const totalCount = filteredTasks.length;
  const doneCount = filteredTasks.filter((t) => t.status === 'done' || t.completed).length;
  const inProgressCount = filteredTasks.filter((t) => t.status === 'in_progress').length;
  const todoCount = filteredTasks.filter((t) => (t.status === 'todo' || !t.status) && !t.completed).length;
  const progressPercent = totalCount === 0 ? 0 : Math.round((doneCount / totalCount) * 100);

  return (
    <div className="space-y-6">
      {/* Clean Lightweight Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/60 pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <span>Kanban & Tarefas</span>
            <span className="text-xs font-mono font-normal text-slate-400 bg-slate-900 px-2 py-0.5 rounded-full border border-slate-800">
              {doneCount}/{totalCount} concluídas ({progressPercent}%)
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Arraste os cartões entre as colunas ou use os botões rápidos de ação.
          </p>
        </div>

        {/* View Mode & Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
            <button
              onClick={() => setViewMode('kanban')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all ${
                viewMode === 'kanban'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Kanban className="h-3.5 w-3.5" />
              <span>Kanban</span>
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all ${
                viewMode === 'list'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ListTodo className="h-3.5 w-3.5" />
              <span>Lista</span>
            </button>
          </div>
        </div>
      </div>

      {/* Project Selector, Search and Filter Bar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Project Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            <span className="text-slate-400 font-medium whitespace-nowrap mr-1">Projeto:</span>
            <button
              onClick={() => setActiveProjectId('all')}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap text-xs ${
                activeProjectId === 'all'
                  ? 'bg-emerald-600 text-white font-semibold'
                  : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              Todos ({tasks.length})
            </button>
            {projects.map((proj) => (
              <button
                key={proj.id}
                onClick={() => setActiveProjectId(proj.id)}
                className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap text-xs ${
                  activeProjectId === proj.id
                    ? 'bg-emerald-600 text-white font-semibold'
                    : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {proj.name}
              </button>
            ))}

            {showNewProjectInput ? (
              <div className="flex items-center gap-1 shrink-0">
                <input
                  type="text"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="Nome do projeto..."
                  className="w-32 px-2.5 py-1 text-xs bg-slate-950 border border-slate-700 rounded-lg text-white font-mono"
                  onKeyDown={(e) => e.key === 'Enter' && handleCreateProject()}
                  autoFocus
                />
                <button
                  onClick={handleCreateProject}
                  className="px-2.5 py-1 text-xs bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-medium"
                >
                  Criar
                </button>
                <button
                  onClick={() => setShowNewProjectInput(false)}
                  className="px-2 py-1 text-xs text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowNewProjectInput(true)}
                className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-emerald-400 bg-slate-950/60 border border-dashed border-slate-800 rounded-lg flex items-center gap-1 shrink-0 transition-colors"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>+ Novo Projeto</span>
              </button>
            )}
          </div>

          {/* Search, Filter and Presets */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Search Input */}
            <div className="relative flex-1 sm:flex-initial">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar tarefa..."
                className="w-full sm:w-44 pl-8 pr-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            {/* Priority Filter */}
            <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg p-0.5 text-xs">
              <button
                onClick={() => setSelectedPriority('all')}
                className={`px-2 py-1 rounded text-[11px] ${
                  selectedPriority === 'all' ? 'bg-slate-800 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
              >
                Todas
              </button>
              <button
                onClick={() => setSelectedPriority('high')}
                className={`px-2 py-1 rounded text-[11px] ${
                  selectedPriority === 'high' ? 'bg-rose-500/20 text-rose-300 font-medium' : 'text-slate-400 hover:text-rose-400'
                }`}
              >
                Alta
              </button>
              <button
                onClick={() => setSelectedPriority('medium')}
                className={`px-2 py-1 rounded text-[11px] ${
                  selectedPriority === 'medium' ? 'bg-amber-500/20 text-amber-300 font-medium' : 'text-slate-400 hover:text-amber-400'
                }`}
              >
                Média
              </button>
            </div>

            {/* Presets Dropdown / Buttons */}
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => handleAddPresetTasks('assets')}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-950 border border-slate-800 text-amber-400 hover:text-amber-300 hover:border-amber-500/40 rounded-lg transition-colors"
                title="Carregar tarefas pré-definidas para preparação de assets"
              >
                <Sparkles className="h-3 w-3" />
                <span>Preset Assets</span>
              </button>

              <button
                onClick={() => handleAddPresetTasks('performance')}
                className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-950 border border-slate-800 text-emerald-400 hover:text-emerald-300 hover:border-emerald-500/40 rounded-lg transition-colors"
                title="Carregar tarefas de otimização de performance"
              >
                <Sparkles className="h-3 w-3" />
                <span>Preset Web Vitals</span>
              </button>

              <button
                onClick={handleExportJson}
                className="p-1.5 bg-slate-950 border border-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors"
                title="Exportar backup em JSON"
              >
                <Download className="h-3.5 w-3.5" />
              </button>

              <input
                type="file"
                ref={fileInputRef}
                onChange={handleImportJson}
                accept=".json"
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="p-1.5 bg-slate-950 border border-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors"
                title="Importar backup de tarefas JSON"
              >
                <Upload className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

      {/* ======================================================== */}
      {/* 1. KANBAN BOARD VIEW (DRAGGABLE + 1-CLICK MOVE ARROWS)   */}
      {/* ======================================================== */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {columns.map((col) => {
            const columnTasks = filteredTasks.filter(
              (t) => (t.status || (t.completed ? 'done' : 'todo')) === col.id
            );
            const isTarget = dragOverColumn === col.id;

            return (
              <div
                key={col.id}
                onDragOver={(e) => handleDragOver(e, col.id)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, col.id)}
                className={`flex flex-col rounded-2xl border bg-slate-900/50 p-4 transition-all min-h-[480px] shadow-sm ${
                  isTarget
                    ? 'border-emerald-500 bg-emerald-500/5 ring-2 ring-emerald-500/30'
                    : 'border-slate-800/80 hover:border-slate-700/80'
                }`}
              >
                {/* Column Header */}
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">{col.title}</span>
                      <span
                        className={`text-xs font-mono font-semibold px-2 py-0.5 rounded-full ${col.badgeColor}`}
                      >
                        {columnTasks.length}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">{col.subtitle}</p>
                  </div>

                  <span className="text-[10px] text-slate-500 bg-slate-950/60 px-2 py-1 rounded border border-slate-800 font-mono">
                    {col.id === 'todo' ? '📌 Início' : col.id === 'in_progress' ? '⚡ Ativo' : '✓ Pronto'}
                  </span>
                </div>

                {/* Task Cards Container */}
                <div className="flex-1 space-y-3 overflow-y-auto max-h-[500px] pr-1">
                  {columnTasks.map((task) => (
                    <div
                      key={task.id}
                      draggable={true}
                      onDragStart={(e) => handleDragStart(e, task.id)}
                      className={`group relative p-3.5 rounded-xl border bg-slate-950 border-slate-800/90 shadow hover:border-slate-700 transition-all cursor-grab active:cursor-grabbing ${
                        draggedTaskId === task.id ? 'opacity-35 scale-95 border-emerald-500' : 'opacity-100'
                      }`}
                    >
                      {/* Top Tag & Priority */}
                      <div className="flex items-center justify-between text-[11px] mb-2">
                        <span className="font-mono text-slate-400 bg-slate-900 px-2 py-0.5 rounded border border-slate-800 truncate max-w-[140px]">
                          {getProjectName(task.projectId)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`uppercase font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                              task.priority === 'high'
                                ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                : task.priority === 'medium'
                                ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {task.priority === 'high'
                              ? 'Alta'
                              : task.priority === 'medium'
                              ? 'Média'
                              : 'Baixa'}
                          </span>
                        </div>
                      </div>

                      {/* Title & Grip */}
                      <div className="flex items-start gap-2.5">
                        <GripVertical className="h-4 w-4 text-slate-600 group-hover:text-slate-400 shrink-0 mt-0.5" />
                        <span
                          className={`text-xs sm:text-sm font-medium text-slate-200 select-none leading-snug flex-1 ${
                            task.completed ? 'line-through text-slate-500' : ''
                          }`}
                        >
                          {task.title}
                        </span>
                      </div>

                      {/* Card Action Controls: 1-Click Fast Move Buttons */}
                      <div className="flex items-center justify-between pt-3 mt-3 border-t border-slate-800/80 text-xs">
                        {/* Status Jump / Move Buttons */}
                        <div className="flex items-center gap-1.5">
                          {col.id === 'todo' && (
                            <button
                              type="button"
                              onClick={() => handleMoveStatus(task.id, 'in_progress')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 rounded transition-colors"
                              title="Mover para Em Progresso"
                            >
                              <span>Iniciar</span>
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          )}

                          {col.id === 'in_progress' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleMoveStatus(task.id, 'todo')}
                                className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] text-slate-400 hover:text-white bg-slate-900 rounded transition-colors"
                                title="Voltar para A Fazer"
                              >
                                <ArrowLeft className="h-3 w-3" />
                                <span>Voltar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveStatus(task.id, 'done')}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 rounded transition-colors"
                                title="Mover para Concluído"
                              >
                                <span>Concluir</span>
                                <Check className="h-3 w-3" />
                              </button>
                            </>
                          )}

                          {col.id === 'done' && (
                            <button
                              type="button"
                              onClick={() => handleMoveStatus(task.id, 'todo')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-slate-400 hover:text-white bg-slate-900 rounded transition-colors"
                              title="Reabrir tarefa em A Fazer"
                            >
                              <RefreshCw className="h-3 w-3" />
                              <span>Reabrir</span>
                            </button>
                          )}
                        </div>

                        {/* Complete & Delete Controls */}
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleToggleCompleted(task.id)}
                            className="p-1 text-slate-500 hover:text-emerald-400 transition-colors"
                            title={task.completed ? 'Marcar como não concluída' : 'Marcar como concluída'}
                          >
                            {task.completed ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            ) : (
                              <Circle className="h-4 w-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteTask(task.id)}
                            className="p-1 text-slate-600 hover:text-rose-400 transition-colors"
                            title="Excluir tarefa"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}

                  {columnTasks.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-36 border border-dashed border-slate-800 rounded-xl text-slate-500 text-xs text-center p-4">
                      <span>Nenhuma tarefa nesta coluna</span>
                      <span className="text-[10px] text-slate-600 mt-1">
                        Arraste um card aqui ou adicione abaixo
                      </span>
                    </div>
                  )}
                </div>

                {/* Inline Add Task at Bottom of Column */}
                <div className="pt-3 mt-3 border-t border-slate-800 space-y-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={columnNewTaskInput[col.id] || ''}
                      onChange={(e) =>
                        setColumnNewTaskInput({
                          ...columnNewTaskInput,
                          [col.id]: e.target.value,
                        })
                      }
                      onKeyDown={(e) => e.key === 'Enter' && handleAddInlineTask(col.id)}
                      placeholder={`+ Adicionar tarefa em ${col.title}...`}
                      className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      onClick={() => handleAddInlineTask(col.id)}
                      className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shrink-0"
                      title="Adicionar"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Priority selector for next task */}
                  <div className="flex items-center justify-between text-[11px] px-1 text-slate-500">
                    <span>Prioridade:</span>
                    <div className="flex items-center gap-1 font-mono text-[10px]">
                      {(['low', 'medium', 'high'] as const).map((pr) => (
                        <button
                          key={pr}
                          type="button"
                          onClick={() =>
                            setColumnNewTaskPriority({
                              ...columnNewTaskPriority,
                              [col.id]: pr,
                            })
                          }
                          className={`px-1.5 py-0.5 rounded capitalize ${
                            (columnNewTaskPriority[col.id] || 'medium') === pr
                              ? pr === 'high'
                                ? 'bg-rose-500/20 text-rose-300 font-bold'
                                : pr === 'medium'
                                ? 'bg-amber-500/20 text-amber-300 font-bold'
                                : 'bg-slate-700 text-white font-bold'
                              : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          {pr === 'high' ? 'Alta' : pr === 'medium' ? 'Média' : 'Baixa'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. CLASSIC LIST VIEW (TO-DO LIST COM CHECKBOXES)         */}
      {/* ======================================================== */}
      {viewMode === 'list' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ListTodo className="h-4 w-4 text-emerald-400" />
              <span>Lista de Tarefas do Desenvolvedor</span>
            </h3>
            <span className="text-xs text-slate-400 font-mono">
              {filteredTasks.length} {filteredTasks.length === 1 ? 'item' : 'itens'}
            </span>
          </div>

          {/* Quick Add Bar in List View */}
          <div className="flex items-center gap-2 bg-slate-950 p-2 rounded-xl border border-slate-800">
            <input
              type="text"
              value={columnNewTaskInput['todo'] || ''}
              onChange={(e) =>
                setColumnNewTaskInput({
                  ...columnNewTaskInput,
                  todo: e.target.value,
                })
              }
              onKeyDown={(e) => e.key === 'Enter' && handleAddInlineTask('todo')}
              placeholder="O que você precisa desenvolver ou otimizar agora? Digite e pressione Enter..."
              className="flex-1 px-3 py-2 text-xs bg-transparent border-0 text-white placeholder-slate-500 focus:outline-none"
            />
            <button
              onClick={() => handleAddInlineTask('todo')}
              className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg flex items-center gap-1.5 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Adicionar Tarefa</span>
            </button>
          </div>

          {/* Task Rows */}
          <div className="space-y-2">
            {filteredTasks.map((task) => (
              <div
                key={task.id}
                className={`flex items-center justify-between p-3.5 rounded-xl border transition-all group ${
                  task.completed
                    ? 'bg-slate-950/40 border-slate-900 opacity-60'
                    : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => handleToggleCompleted(task.id)}
                    className={`shrink-0 transition-colors ${
                      task.completed ? 'text-emerald-400' : 'text-slate-600 hover:text-slate-400'
                    }`}
                  >
                    {task.completed ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <span
                      className={`text-xs sm:text-sm font-medium block leading-snug ${
                        task.completed ? 'line-through text-slate-500' : 'text-slate-200'
                      }`}
                    >
                      {task.title}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      Projeto: {getProjectName(task.projectId)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 ml-3">
                  {/* Status Dropdown/Toggle */}
                  <select
                    value={task.status || (task.completed ? 'done' : 'todo')}
                    onChange={(e) =>
                      handleMoveStatus(task.id, e.target.value as 'todo' | 'in_progress' | 'done')
                    }
                    className="text-[11px] font-mono bg-slate-900 border border-slate-800 text-slate-300 rounded px-2 py-1 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="todo">A Fazer</option>
                    <option value="in_progress">Em Progresso</option>
                    <option value="done">Concluído</option>
                  </select>

                  {/* Priority Tag */}
                  <span
                    className={`text-[10px] uppercase font-mono px-2 py-0.5 rounded font-semibold ${
                      task.priority === 'high'
                        ? 'bg-rose-500/10 text-rose-400'
                        : task.priority === 'medium'
                        ? 'bg-amber-500/10 text-amber-400'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {task.priority === 'high' ? 'Alta' : task.priority === 'medium' ? 'Média' : 'Baixa'}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleDeleteTask(task.id)}
                    className="p-1.5 text-slate-600 hover:text-rose-400 rounded-md transition-colors"
                    title="Excluir"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}

            {filteredTasks.length === 0 && (
              <div className="text-center py-12 text-slate-500 text-xs">
                Nenhuma tarefa encontrada com os filtros selecionados.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Footer Controls: Clear Completed & Privacy Note */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 pt-2 px-1">
        <div className="flex items-center gap-2">
          <span>💡 <strong>Dica:</strong> Arraste e solte cartões no Kanban ou use os botões de ação rápida para alternar estados.</span>
        </div>

        <div className="flex items-center gap-3">
          {doneCount > 0 && (
            <button
              onClick={handleClearCompleted}
              className="text-rose-400 hover:underline flex items-center gap-1 font-medium"
            >
              <Trash2 className="h-3 w-3" />
              <span>Limpar {doneCount} tarefas concluídas</span>
            </button>
          )}
          <span>Salvo no LocalStorage</span>
        </div>
      </div>
    </div>
  );
};
