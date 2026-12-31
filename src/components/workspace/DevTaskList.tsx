import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  Eye,
  FileJson,
  GripVertical,
  Kanban,
  LayoutDashboard,
  ListTodo,
  Loader2,
  Lock,
  LogIn,
  Pencil,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { db } from '../../lib/firebase.ts';
import { useAuth } from '../../context/AuthContext.tsx';

type TaskStatus = 'todo' | 'in_progress' | 'done';
type TaskPriority = 'low' | 'medium' | 'high';
type MemberRole = 'owner' | 'editor' | 'viewer';

interface BoardTask {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  completed: boolean;
  createdAt: number;
  updatedAt: number;
  createdByUid: string;
  sortOrder?: number;
}

interface BoardMember {
  uid: string;
  name: string;
  email: string;
  role: MemberRole;
  joinedAt: number;
}

interface BoardShare {
  token: string;
  role: 'editor' | 'viewer';
  active: boolean;
}

interface KanbanBoard {
  id: string;
  ownerUid: string;
  title: string;
  description: string;
  createdAt: number;
  updatedAt: number;
  tasks: Record<string, BoardTask>;
  memberUids: string[];
  members: Record<string, BoardMember>;
  share: BoardShare | null;
  joinToken?: string;
}

const LIMITS = {
  ownedBoards: 5,
  tasksPerBoard: 200,
  membersPerBoard: 8,
  boardsLoaded: 20,
  taskTitle: 120,
  taskDescription: 600,
};

const COLUMNS: { id: TaskStatus; title: string; subtitle: string }[] = [
  { id: 'todo', title: 'A fazer', subtitle: 'Próximas tarefas' },
  { id: 'in_progress', title: 'Em andamento', subtitle: 'Em execução' },
  { id: 'done', title: 'Concluído', subtitle: 'Finalizadas' },
];

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  high: 'Alta',
  medium: 'Média',
  low: 'Baixa',
};

const LEGACY_PROJECTS_KEY = 'tooldev_kanban_projects_v3';
const LEGACY_TASKS_KEY = 'tooldev_kanban_tasks_v3';

function createToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((value) => value.toString(16).padStart(2, '0')).join('');
}

function readBoard(id: string, data: DocumentData): KanbanBoard {
  return {
    id,
    ownerUid: String(data.ownerUid || ''),
    title: String(data.title || 'Projeto sem título'),
    description: String(data.description || ''),
    createdAt: Number(data.createdAt || Date.now()),
    updatedAt: Number(data.updatedAt || Date.now()),
    tasks: (data.tasks && typeof data.tasks === 'object' ? data.tasks : {}) as Record<string, BoardTask>,
    memberUids: Array.isArray(data.memberUids) ? data.memberUids : [],
    members: (data.members && typeof data.members === 'object' ? data.members : {}) as Record<string, BoardMember>,
    share: data.share && typeof data.share === 'object' ? data.share as BoardShare : null,
    joinToken: typeof data.joinToken === 'string' ? data.joinToken : undefined,
  };
}

function makeTask(title: string, status: TaskStatus, priority: TaskPriority, uid: string, description = ''): BoardTask {
  const now = Date.now();
  const id = createToken().slice(0, 24);
  return {
    id,
    title: title.trim().slice(0, LIMITS.taskTitle),
    description: description.trim().slice(0, LIMITS.taskDescription),
    status,
    priority,
    completed: status === 'done',
    createdAt: now,
    updatedAt: now,
    createdByUid: uid,
  };
}

function compareTaskOrder(a: BoardTask, b: BoardTask): number {
  const aHasOrder = typeof a.sortOrder === 'number';
  const bHasOrder = typeof b.sortOrder === 'number';
  if (aHasOrder && bHasOrder) return (a.sortOrder as number) - (b.sortOrder as number) || b.createdAt - a.createdAt;
  if (aHasOrder !== bHasOrder) return aHasOrder ? -1 : 1;
  return b.createdAt - a.createdAt;
}

function sortColumnTasks(tasks: BoardTask[]): BoardTask[] {
  return [...tasks].sort(compareTaskOrder);
}

function getErrorMessage(error: unknown): string {
  const details = error as { code?: string; message?: string };
  const code = details?.code || '';
  const message = details?.message || (error instanceof Error ? error.message : String(error));

  if (code === 'permission-denied' || /missing or insufficient permissions/i.test(message)) {
    return 'O Firestore recusou a gravação. Publique as regras do arquivo firestore.rules no banco nomeado do Google AI Studio e confira Settings → Integrations → Firebase.';
  }
  if (code === 'unauthenticated') {
    return 'Sua sessão expirou. Entre novamente para sincronizar este quadro.';
  }
  if (code === 'unavailable' || /offline|unavailable/i.test(message)) {
    return 'Não foi possível conectar ao Firestore. Confira a conexão e tente novamente.';
  }
  return message;
}

function getLegacyData(): { projects: any[]; tasks: any[] } | null {
  try {
    const projects = JSON.parse(localStorage.getItem(LEGACY_PROJECTS_KEY) || 'null');
    const tasks = JSON.parse(localStorage.getItem(LEGACY_TASKS_KEY) || 'null');
    if (!Array.isArray(projects) || !Array.isArray(tasks) || projects.length === 0) return null;
    return { projects, tasks };
  } catch {
    return null;
  }
}

export const DevTaskList: React.FC = () => {
  const { user, loading: authLoading, openAuthModal } = useAuth();
  const [boards, setBoards] = useState<KanbanBoard[]>([]);
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [lastBoardId, setLastBoardId] = useState<string | null>(null);
  const [activeBoard, setActiveBoard] = useState<KanbanBoard | null>(null);
  const [loadingBoards, setLoadingBoards] = useState(true);
  const [joiningInvite, setJoiningInvite] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [pageError, setPageError] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [draggedTask, setDraggedTask] = useState<{ id: string; height: number } | null>(null);
  const [dropTarget, setDropTarget] = useState<{ columnId: TaskStatus; index: number } | null>(null);
  const [showPersonalTodo, setShowPersonalTodo] = useState(false);
  const [personalTasks, setPersonalTasks] = useState<Record<string, BoardTask>>({});
  const [personalTodoLoading, setPersonalTodoLoading] = useState(false);
  const [personalFilter, setPersonalFilter] = useState<'open' | 'all' | 'done'>('open');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPriority, setSelectedPriority] = useState<'all' | TaskPriority>('all');
  const [showCreateTask, setShowCreateTask] = useState(false);
  const [createTaskStatus, setCreateTaskStatus] = useState<TaskStatus>('todo');
  const [createTaskTitle, setCreateTaskTitle] = useState('');
  const [createTaskDescription, setCreateTaskDescription] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('medium');

  const [showCreateBoard, setShowCreateBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');
  const [showShare, setShowShare] = useState(false);
  const [shareRole, setShareRole] = useState<'editor' | 'viewer'>('editor');
  const [shareMessage, setShareMessage] = useState('');
  const [editingTask, setEditingTask] = useState<BoardTask | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPriority, setEditPriority] = useState<TaskPriority>('medium');
  const [importing, setImporting] = useState(false);
  const [legacyAvailable, setLegacyAvailable] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const processedInviteRef = useRef<string | null>(null);
  const authPromptedRef = useRef(false);

  const isOwner = Boolean(user && activeBoard && activeBoard.ownerUid === user.uid);
  const currentRole: MemberRole = isOwner
    ? 'owner'
    : ((user && activeBoard?.members?.[user.uid]?.role) || 'viewer');
  const canEdit = showPersonalTodo || isOwner || currentRole === 'editor';

  const taskValues = useMemo(() => Object.values(activeBoard?.tasks || {}), [activeBoard?.tasks]);
  const filteredTasks = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return taskValues
      .filter((task) => selectedPriority === 'all' || task.priority === selectedPriority)
      .filter((task) => !term || task.title.toLowerCase().includes(term) || task.description.toLowerCase().includes(term))
      .sort((a, b) => a.status === b.status ? compareTaskOrder(a, b) : b.createdAt - a.createdAt);
  }, [taskValues, searchQuery, selectedPriority]);

  const counts = useMemo(() => ({
    todo: taskValues.filter((task) => task.status === 'todo').length,
    in_progress: taskValues.filter((task) => task.status === 'in_progress').length,
    done: taskValues.filter((task) => task.status === 'done').length,
  }), [taskValues]);

  const personalTaskValues = useMemo(() => Object.values(personalTasks), [personalTasks]);
  const filteredPersonalTasks = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return personalTaskValues
      .filter((task) => personalFilter === 'all' || (personalFilter === 'done' ? task.status === 'done' : task.status !== 'done'))
      .filter((task) => selectedPriority === 'all' || task.priority === selectedPriority)
      .filter((task) => !term || task.title.toLowerCase().includes(term) || task.description.toLowerCase().includes(term))
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [personalTaskValues, personalFilter, selectedPriority, searchQuery]);
  const ownedBoardCount = boards.filter((board) => board.ownerUid === user?.uid).length;

  const loadBoards = useCallback(async () => {
    if (!user) {
      setBoards([]);
      setActiveBoardId(null);
      setActiveBoard(null);
      setLoadingBoards(false);
      return;
    }

    setLoadingBoards(true);
    setPageError('');
    try {
      // One bounded query loads boards where the user is a member (including owned boards).
      const boardQuery = query(
        collection(db, 'kanbanBoards'),
        where('memberUids', 'array-contains', user.uid),
        limit(LIMITS.boardsLoaded)
      );
      const snapshot = await getDocs(boardQuery);
      const loaded = snapshot.docs.map((item) => readBoard(item.id, item.data()));
      setBoards(loaded);
      setActiveBoardId((current) => current && loaded.some((board) => board.id === current)
        ? current
        : (loaded[0]?.id || null));
    } catch (error) {
      setPageError(getErrorMessage(error));
    } finally {
      setLoadingBoards(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    setLegacyAvailable(Boolean(getLegacyData()));
    void loadBoards();
  }, [loadBoards]);

  useEffect(() => {
    if (!user || !showPersonalTodo) {
      setPersonalTodoLoading(false);
      return;
    }

    setPersonalTasks({});
    setPersonalTodoLoading(true);
    const personalRef = doc(db, 'personalTodos', user.uid);
    const unsubscribe = onSnapshot(
      personalRef,
      (snapshot) => {
        const data = snapshot.exists() ? snapshot.data() : {};
        const tasks = data.tasks && typeof data.tasks === 'object'
          ? data.tasks as Record<string, BoardTask>
          : {};
        setPersonalTasks(tasks);
        setPersonalTodoLoading(false);
        setSaveState('saved');
      },
      (error) => {
        setPersonalTodoLoading(false);
        setSaveState('error');
        setPageError(getErrorMessage(error));
      }
    );

    return () => unsubscribe();
  }, [user?.uid, showPersonalTodo]);

  // Only the active board listens in real time. Other board summaries are fetched once.
  useEffect(() => {
    if (!user || !activeBoardId) {
      setActiveBoard(null);
      return;
    }

    const unsubscribe = onSnapshot(
      doc(db, 'kanbanBoards', activeBoardId),
      (snapshot) => {
        if (!snapshot.exists()) {
          setActiveBoard(null);
          setBoards((current) => current.filter((board) => board.id !== activeBoardId));
          setActiveBoardId(null);
          return;
        }
        const nextBoard = readBoard(snapshot.id, snapshot.data());
        setActiveBoard(nextBoard);
        setBoards((current) => {
          const exists = current.some((board) => board.id === nextBoard.id);
          return exists
            ? current.map((board) => board.id === nextBoard.id ? nextBoard : board)
            : [nextBoard, ...current];
        });
        setSaveState('saved');
      },
      (error) => {
        setSaveState('error');
        if ((error as { code?: string }).code === 'permission-denied') {
          setActiveBoard(null);
          setActiveBoardId(null);
          setBoards((current) => current.filter((board) => board.id !== activeBoardId));
          setPageError('Seu acesso a este quadro foi removido ou não está mais ativo.');
          return;
        }
        setPageError(getErrorMessage(error));
      }
    );

    return () => unsubscribe();
  }, [user?.uid, activeBoardId]);

  // Invite links only add a person after authentication and an explicit join transaction.
  useEffect(() => {
    if (authLoading || typeof window === 'undefined') return;
    const token = new URLSearchParams(window.location.search).get('invite');
    if (!token || processedInviteRef.current === token) return;

    if (!user) {
      if (!authPromptedRef.current) {
        authPromptedRef.current = true;
        openAuthModal('signin', 'Entre ou crie sua conta gratuita para participar do quadro compartilhado.');
      }
      return;
    }

    processedInviteRef.current = token;
    setJoiningInvite(true);
    setInviteError('');

    const joinBoard = async () => {
      try {
        const inviteRef = doc(db, 'kanbanInvites', token);
        const inviteSnapshot = await getDoc(inviteRef);
        if (!inviteSnapshot.exists() || inviteSnapshot.data().active !== true) {
          throw new Error('Este link de convite não está mais ativo.');
        }

        const boardId = String(inviteSnapshot.data().boardId || '');
        if (!boardId) throw new Error('Convite inválido.');
        const boardRef = doc(db, 'kanbanBoards', boardId);

        // A pessoa ainda não pertence ao quadro, então as regras corretamente
        // impedem que ela leia o documento completo. O convite já foi validado
        // acima; agora enviamos uma atualização atômica e deixamos as regras
        // validar token, papel, limite de membros e estado do compartilhamento.
        const role: MemberRole = inviteSnapshot.data().role === 'viewer' ? 'viewer' : 'editor';
        const member: BoardMember = {
          uid: user.uid,
          name: user.displayName || user.email?.split('@')[0] || 'Membro',
          email: user.email || '',
          role,
          joinedAt: Date.now(),
        };

        try {
          await updateDoc(boardRef, {
            memberUids: arrayUnion(user.uid),
            ['members.' + user.uid]: member,
            joinToken: token,
            updatedAt: Date.now(),
          });
        } catch (joinError) {
          // If this is a reused link, an existing member can read the board.
          // For a new member, keep the original write error (the rules reject
          // a revoked, malformed, or full-board invitation).
          const code = (joinError as { code?: string })?.code;
          if (code !== 'permission-denied') throw joinError;

          let alreadyMember = false;
          try {
            const existingBoard = await getDoc(boardRef);
            alreadyMember = existingBoard.exists()
              && Array.isArray(existingBoard.data().memberUids)
              && existingBoard.data().memberUids.includes(user.uid);
          } catch {
            // A non-member is not allowed to read the board; this is expected.
          }

          if (!alreadyMember) throw joinError;
        }

        setShowPersonalTodo(false);
        setActiveBoardId(boardId);
        await loadBoards();
        // Keep the canonical URL clean after consuming the invite.
        window.history.replaceState({ tab: 'kanban' }, '', '/quadro-kanban');
      } catch (error) {
        setInviteError(getErrorMessage(error));
        processedInviteRef.current = null;
      } finally {
        setJoiningInvite(false);
      }
    };

    void joinBoard();
  }, [authLoading, user?.uid, openAuthModal, loadBoards]);

  const saveChanges = useCallback(async (
    changes: Record<string, unknown>
  ): Promise<boolean> => {
    if (!activeBoard || !user || !canEdit) return false;
    setSaveState('saving');
    setPageError('');

    try {
      await updateDoc(doc(db, 'kanbanBoards', activeBoard.id), {
        ...changes,
        updatedAt: Date.now(),
      } as DocumentData);
      setSaveState('saved');
      return true;
    } catch (error) {
      setSaveState('error');
      setPageError(getErrorMessage(error));
      // The Firestore listener stays the source of truth; no failed card is displayed as saved.
      try {
        const latest = await getDoc(doc(db, 'kanbanBoards', activeBoard.id));
        if (latest.exists()) setActiveBoard(readBoard(latest.id, latest.data()));
      } catch {
        // Keep the original Firestore error visible.
      }
      return false;
    }
  }, [activeBoard, user?.uid, canEdit]);

  const savePersonalTaskMap = async (nextTasks: Record<string, BoardTask>): Promise<boolean> => {
    if (!user) return false;
    setSaveState('saving');
    setPageError('');
    try {
      const personalRef = doc(db, 'personalTodos', user.uid);
      const previousTasks = personalTasks;

      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(personalRef);
        const latestTasks = snapshot.exists() && snapshot.data().tasks && typeof snapshot.data().tasks === 'object'
          ? snapshot.data().tasks as Record<string, BoardTask>
          : {};
        const mergedTasks = { ...latestTasks };
        const changedIds = new Set([...Object.keys(previousTasks), ...Object.keys(nextTasks)]);

        // Apply only the keys changed by this action. This avoids replacing a
        // newer list from another tab/device with an older local snapshot.
        for (const taskId of changedIds) {
          const before = previousTasks[taskId];
          const after = nextTasks[taskId];
          if (JSON.stringify(before) === JSON.stringify(after)) continue;

          if (Object.prototype.hasOwnProperty.call(nextTasks, taskId)) {
            mergedTasks[taskId] = after;
          } else {
            delete mergedTasks[taskId];
          }
        }

        if (Object.keys(mergedTasks).length > 100) {
          throw new Error('Seu To-do pessoal atingiu o limite de 100 tarefas.');
        }

        transaction.set(personalRef, {
          ownerUid: user.uid,
          tasks: mergedTasks,
          updatedAt: Date.now(),
        });
      });

      setSaveState('saved');
      return true;
    } catch (error) {
      setSaveState('error');
      setPageError(getErrorMessage(error));
      return false;
    }
  };

  const openTaskCreation = (status: TaskStatus = 'todo') => {
    setCreateTaskStatus(status);
    setCreateTaskTitle('');
    setCreateTaskDescription('');
    setNewTaskPriority('medium');
    setShowCreateTask(true);
  };

  const createBoard = async () => {
    const title = newBoardName.trim();
    if (!user || !title) return;
    if (ownedBoardCount >= LIMITS.ownedBoards) {
      setPageError('O plano gratuito permite até 5 quadros próprios.');
      return;
    }

    try {
      const boardRef = doc(collection(db, 'kanbanBoards'));
      const now = Date.now();
      const owner: BoardMember = {
        uid: user.uid,
        name: user.displayName || user.email?.split('@')[0] || 'Proprietário',
        email: user.email || '',
        role: 'owner',
        joinedAt: now,
      };
      const newBoard = {
        ownerUid: user.uid,
        title: title.slice(0, 80),
        description: '',
        createdAt: now,
        updatedAt: now,
        tasks: {},
        memberUids: [user.uid],
        members: { [user.uid]: owner },
        share: null,
      };

      await setDoc(boardRef, newBoard);
      const created = { ...newBoard, id: boardRef.id } as KanbanBoard;
      setBoards((current) => [created, ...current]);
      setShowPersonalTodo(false);
      setLastBoardId(boardRef.id);
      setActiveBoardId(boardRef.id);
      setActiveBoard(created);
      setNewBoardName('');
      setShowCreateBoard(false);
      setPageError('');
    } catch (error) {
      setPageError(getErrorMessage(error));
    }
  };

  const addTask = async (status: TaskStatus) => {
    if (!user || (!showPersonalTodo && (!activeBoard || !canEdit))) return;
    const title = createTaskTitle.trim();
    if (!title) return;

    const task = makeTask(title, status, newTaskPriority, user.uid, createTaskDescription);
    if (!showPersonalTodo && activeBoard) {
      const existingColumnTasks = sortColumnTasks(Object.values(activeBoard.tasks || {}).filter((item) => item.status === status));
      if (existingColumnTasks.some((item) => typeof item.sortOrder === 'number')) {
        task.sortOrder = existingColumnTasks.length;
      }
    }
    let saved = false;

    if (showPersonalTodo) {
      if (Object.keys(personalTasks).length >= 100) {
        setPageError('Seu To-do pessoal atingiu o limite de 100 tarefas.');
        return;
      }
      saved = await savePersonalTaskMap({ ...personalTasks, [task.id]: task });
    } else {
      if (!activeBoard) return;
      if (Object.keys(activeBoard.tasks || {}).length >= LIMITS.tasksPerBoard) {
        setPageError('Este quadro atingiu o limite de 200 cartões.');
        return;
      }
      saved = await saveChanges({ ['tasks.' + task.id]: task });
    }

    if (saved) {
      setShowCreateTask(false);
      setCreateTaskTitle('');
      setCreateTaskDescription('');
      setCreateTaskStatus('todo');
      setNewTaskPriority('medium');
    }
  };

  const moveTask = async (task: BoardTask, status: TaskStatus, targetIndex?: number) => {
    if (!user) return;
    if (showPersonalTodo) {
      if (task.status === status) return;
      const nextTask = { ...task, status, completed: status === 'done', updatedAt: Date.now() };
      await savePersonalTaskMap({ ...personalTasks, [task.id]: nextTask });
      return;
    }

    if (!activeBoard || !canEdit || (task.status === status && targetIndex === undefined)) return;
    const updatedAt = Date.now();
    const sourceStatus = task.status;
    const sourceTasks = sortColumnTasks(
      Object.values(activeBoard.tasks || {}).filter((item) => item.status === sourceStatus && item.id !== task.id)
    );
    const destinationTasks = sourceStatus === status
      ? sourceTasks
      : sortColumnTasks(Object.values(activeBoard.tasks || {}).filter((item) => item.status === status && item.id !== task.id));
    const insertionIndex = typeof targetIndex === 'number'
      ? Math.max(0, Math.min(targetIndex, destinationTasks.length))
      : destinationTasks.length;
    const updatedTask: BoardTask = {
      ...task,
      status,
      completed: status === 'done',
      updatedAt,
    };
    destinationTasks.splice(insertionIndex, 0, updatedTask);

    const changes: Record<string, unknown> = {
      ['tasks.' + task.id + '.status']: status,
      ['tasks.' + task.id + '.completed']: status === 'done',
      ['tasks.' + task.id + '.updatedAt']: updatedAt,
    };
    if (sourceStatus !== status) {
      sourceTasks.forEach((item, index) => {
        changes['tasks.' + item.id + '.sortOrder'] = index;
      });
    }
    destinationTasks.forEach((item, index) => {
      changes['tasks.' + item.id + '.sortOrder'] = index;
    });
    await saveChanges(changes);
  };

  const handleTaskDragStart = (event: React.DragEvent<HTMLElement>, task: BoardTask) => {
    if (!canEdit) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', task.id);
    setDraggedTask({ id: task.id, height: Math.ceil(event.currentTarget.getBoundingClientRect().height) });
    setDropTarget(null);
  };

  const handleColumnDragOver = (event: React.DragEvent<HTMLElement>, columnId: TaskStatus) => {
    if (!canEdit || !draggedTask || !activeBoard) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';

    const cardElements = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[data-kanban-card="true"]')
    ).filter((element) => element.dataset.taskId !== draggedTask.id);

    let visibleIndex = cardElements.length;
    for (let index = 0; index < cardElements.length; index += 1) {
      const bounds = cardElements[index].getBoundingClientRect();
      if (event.clientY < bounds.top + bounds.height / 2) {
        visibleIndex = index;
        break;
      }
    }

    const fullTargetTasks = sortColumnTasks(
      Object.values(activeBoard.tasks || {}).filter((item) => item.status === columnId && item.id !== draggedTask.id)
    );
    let insertionIndex = fullTargetTasks.length;
    if (cardElements.length > 0 && visibleIndex < cardElements.length) {
      const nextTaskId = cardElements[visibleIndex].dataset.taskId;
      const fullIndex = fullTargetTasks.findIndex((item) => item.id === nextTaskId);
      if (fullIndex >= 0) insertionIndex = fullIndex;
    } else if (cardElements.length > 0) {
      const lastTaskId = cardElements[cardElements.length - 1].dataset.taskId;
      const fullIndex = fullTargetTasks.findIndex((item) => item.id === lastTaskId);
      if (fullIndex >= 0) insertionIndex = fullIndex + 1;
    }

    setDropTarget((current) => current?.columnId === columnId && current.index === insertionIndex
      ? current
      : { columnId, index: insertionIndex });
  };

  const handleColumnDrop = (event: React.DragEvent<HTMLElement>, columnId: TaskStatus) => {
    event.preventDefault();
    const taskId = draggedTask?.id || event.dataTransfer.getData('text/plain');
    const moved = activeBoard?.tasks?.[taskId];
    const insertionIndex = dropTarget?.columnId === columnId ? dropTarget.index : undefined;
    if (moved) void moveTask(moved, columnId, insertionIndex);
    setDraggedTask(null);
    setDropTarget(null);
  };

  const renderDropPlaceholder = (columnId: TaskStatus, index: number) => {
    if (!draggedTask || dropTarget?.columnId !== columnId || dropTarget.index !== index) return null;
    const previewTask = activeBoard?.tasks?.[draggedTask.id];
    return (
      <div
        key={'drop-placeholder-' + columnId + '-' + index}
        aria-hidden="true"
        className="pointer-events-none flex flex-col justify-between overflow-hidden rounded-xl border-2 border-dashed border-line-strong bg-white/[0.025] p-3.5 opacity-60"
        style={{
          height: draggedTask.height + 'px',
          ['--drop-placeholder-height' as string]: draggedTask.height + 'px',
          animation: 'kanbanDropPlaceholderOpen 180ms cubic-bezier(0.2, 0.8, 0.2, 1) both',
        }}
      >
        <div className="min-w-0">
          <span className="block truncate text-sm font-semibold text-neutral-200/60">{previewTask?.title || 'Mover cartão'}</span>
          {previewTask?.description && <span className="mt-1.5 block line-clamp-2 text-[11px] text-neutral-500/60">{previewTask.description}</span>}
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-dashed border-line-default pt-2.5">
          <span className="rounded bg-surface-raised px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-neutral-400">{previewTask ? PRIORITY_LABELS[previewTask.priority] : 'Tarefa'}</span>
          <span className="text-[9px] font-semibold uppercase tracking-wider text-neutral-500">Posição prevista</span>
        </div>
      </div>
    );
  };

  const deleteTask = async (taskId: string) => {
    if (!user) return;
    if (showPersonalTodo) {
      const nextTasks = { ...personalTasks };
      delete nextTasks[taskId];
      await savePersonalTaskMap(nextTasks);
      return;
    }

    if (!activeBoard || !canEdit) return;
    await saveChanges({ ['tasks.' + taskId]: deleteField() });
  };

  const openTaskEditor = (task: BoardTask) => {
    if (!showPersonalTodo && !canEdit) return;
    setEditingTask(task);
    setEditTitle(task.title);
    setEditDescription(task.description || '');
    setEditPriority(task.priority);
  };

  const saveTaskEditor = async () => {
    if (!editingTask || (!showPersonalTodo && (!activeBoard || !canEdit))) return;
    const title = editTitle.trim();
    if (!title) return;

    const updated: BoardTask = {
      ...editingTask,
      title: title.slice(0, LIMITS.taskTitle),
      description: editDescription.trim().slice(0, LIMITS.taskDescription),
      priority: editPriority,
      updatedAt: Date.now(),
    };

    const saved = showPersonalTodo
      ? await savePersonalTaskMap({ ...personalTasks, [updated.id]: updated })
      : await saveChanges({ ['tasks.' + updated.id]: updated });

    if (saved) setEditingTask(null);
  };

  const clearCompleted = async () => {
    if (!window.confirm('Remover todas as tarefas concluídas?')) return;

    if (showPersonalTodo) {
      const nextTasks = Object.fromEntries(Object.entries(personalTasks).filter(([, task]) => task.status !== 'done'));
      await savePersonalTaskMap(nextTasks);
      return;
    }

    if (!activeBoard || !canEdit) return;
    const remainingTasks = Object.fromEntries(
      Object.entries(activeBoard.tasks || {}).filter(([, task]) => task.status !== 'done')
    ) as Record<string, BoardTask>;
    if (Object.keys(remainingTasks).length === Object.keys(activeBoard.tasks || {}).length) return;

    // Replace the map in one update so every completed card is removed together.
    await saveChanges({ tasks: remainingTasks });
  };

  const createShareLink = async () => {
    if (!activeBoard || !user || !isOwner) return;
    const token = createToken();
    const boardRef = doc(db, 'kanbanBoards', activeBoard.id);
    const inviteRef = doc(db, 'kanbanInvites', token);

    try {
      await runTransaction(db, async (transaction) => {
        const boardSnapshot = await transaction.get(boardRef);
        if (!boardSnapshot.exists() || boardSnapshot.data().ownerUid !== user.uid) {
          throw new Error('Somente o proprietário pode compartilhar este quadro.');
        }

        const oldToken = boardSnapshot.data().share?.token;
        if (oldToken && boardSnapshot.data().share?.active === true) {
          const oldInviteRef = doc(db, 'kanbanInvites', String(oldToken));
          const oldInvite = await transaction.get(oldInviteRef);
          if (oldInvite.exists()) transaction.update(oldInviteRef, { active: false });
        }

        transaction.set(inviteRef, {
          token,
          boardId: activeBoard.id,
          ownerUid: user.uid,
          role: shareRole,
          active: true,
          createdAt: Date.now(),
        });
        transaction.update(boardRef, {
          share: { token, role: shareRole, active: true },
          updatedAt: Date.now(),
        });
      });
      setShareMessage('Link criado. Compartilhe apenas com pessoas autorizadas.');
    } catch (error) {
      setShareMessage(getErrorMessage(error));
    }
  };

  const revokeShareLink = async () => {
    if (!activeBoard || !user || !isOwner || !activeBoard.share?.token) return;
    const token = activeBoard.share.token;
    const boardRef = doc(db, 'kanbanBoards', activeBoard.id);
    const inviteRef = doc(db, 'kanbanInvites', token);

    try {
      await runTransaction(db, async (transaction) => {
        const boardSnapshot = await transaction.get(boardRef);
        const inviteSnapshot = await transaction.get(inviteRef);
        if (!boardSnapshot.exists() || boardSnapshot.data().ownerUid !== user.uid) {
          throw new Error('Somente o proprietário pode revogar o link.');
        }
        if (inviteSnapshot.exists()) transaction.update(inviteRef, { active: false });
        transaction.update(boardRef, {
          share: { ...boardSnapshot.data().share, active: false },
          updatedAt: Date.now(),
        });
      });
      setShareMessage('Link revogado. Novas pessoas não poderão mais entrar por ele.');
    } catch (error) {
      setShareMessage(getErrorMessage(error));
    }
  };

  const changeMemberRole = async (memberUid: string, role: 'editor' | 'viewer') => {
    if (!activeBoard || !user || !isOwner || memberUid === user.uid) return;
    try {
      await updateDoc(doc(db, 'kanbanBoards', activeBoard.id), {
        ['members.' + memberUid + '.role']: role,
        updatedAt: Date.now(),
      });
      setShareMessage(role === 'viewer'
        ? 'Permissão atualizada: esta pessoa agora pode apenas visualizar.'
        : 'Permissão atualizada: esta pessoa pode visualizar e editar.');
    } catch (error) {
      setShareMessage(getErrorMessage(error));
    }
  };

  const removeMember = async (memberUid: string) => {
    if (!activeBoard || !user || !isOwner || memberUid === user.uid) return;
    if (!window.confirm('Remover esta pessoa do quadro? Ela perderá o acesso imediatamente.')) return;

    const boardRef = doc(db, 'kanbanBoards', activeBoard.id);
    try {
      await runTransaction(db, async (transaction) => {
        const boardSnapshot = await transaction.get(boardRef);
        if (!boardSnapshot.exists() || boardSnapshot.data().ownerUid !== user.uid) {
          throw new Error('Somente o proprietário pode remover membros.');
        }

        const data = boardSnapshot.data();
        const members = { ...(data.members || {}) } as Record<string, BoardMember>;
        delete members[memberUid];
        const memberUids = (data.memberUids || []).filter((uid: string) => uid !== memberUid);
        const changes: Record<string, unknown> = {
          members,
          memberUids,
          updatedAt: Date.now(),
        };

        // Revoke the current link too, so a removed person cannot rejoin using the old URL.
        const token = data.share?.token;
        if (token && data.share?.active) {
          const inviteRef = doc(db, 'kanbanInvites', String(token));
          const inviteSnapshot = await transaction.get(inviteRef);
          if (inviteSnapshot.exists()) transaction.update(inviteRef, { active: false });
          changes.share = { ...data.share, active: false };
        }

        transaction.update(boardRef, changes);
      });
      setShareMessage('Acesso removido. O link de convite anterior também foi revogado.');
    } catch (error) {
      setShareMessage(getErrorMessage(error));
    }
  };

  const deleteBoard = async () => {
    if (!activeBoard || !user || !isOwner) return;
    if (!window.confirm('Excluir este quadro permanentemente? Os cartões e o link de convite também deixarão de funcionar.')) return;

    const boardRef = doc(db, 'kanbanBoards', activeBoard.id);
    try {
      const batch = writeBatch(db);
      if (activeBoard.share?.token) {
        batch.update(doc(db, 'kanbanInvites', activeBoard.share.token), { active: false });
      }
      batch.delete(boardRef);
      await batch.commit();

      const remaining = boards.filter((board) => board.id !== activeBoard.id);
      setBoards(remaining);
      setActiveBoardId(remaining[0]?.id || null);
      setActiveBoard(null);
      setShowShare(false);
    } catch (error) {
      setPageError(getErrorMessage(error));
    }
  };

  const copyShareLink = async () => {
    if (!activeBoard?.share?.active || !activeBoard.share.token) return;
    const url = window.location.origin + '/quadro-kanban?invite=' + activeBoard.share.token;
    try {
      await navigator.clipboard.writeText(url);
      setShareMessage('Link copiado para a área de transferência.');
    } catch {
      setShareMessage('Não foi possível copiar automaticamente. Selecione o endereço e copie manualmente.');
    }
  };

  const exportBoard = () => {
    if (!activeBoard) return;
    const backup = {
      title: activeBoard.title,
      exportedAt: new Date().toISOString(),
      tasks: Object.values(activeBoard.tasks || {}),
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'forgedev-kanban-' + activeBoard.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.json';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importBackup = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !activeBoard || !user || !canEdit) return;

    setImporting(true);
    try {
      const parsed = JSON.parse(await file.text());
      const imported = Array.isArray(parsed.tasks)
        ? parsed.tasks
        : (parsed.tasks && typeof parsed.tasks === 'object' ? Object.values(parsed.tasks) : []);
      const freeSlots = LIMITS.tasksPerBoard - Object.keys(activeBoard.tasks || {}).length;
      if (freeSlots <= 0) throw new Error('Este quadro já possui 200 cartões.');

      const nextTasks = { ...activeBoard.tasks };
      imported.slice(0, freeSlots).forEach((item: any) => {
        const status: TaskStatus = item.status === 'in_progress' || item.status === 'done'
          ? item.status
          : (item.completed ? 'done' : 'todo');
        const priority: TaskPriority = item.priority === 'high' || item.priority === 'low' ? item.priority : 'medium';
        const title = String(item.title || '').trim();
        if (!title) return;
        const task = makeTask(title, status, priority, user.uid, String(item.description || ''));
        nextTasks[task.id] = task;
      });

      const saved = await saveChanges({ tasks: nextTasks });
      if (!saved) throw new Error('O backup não foi salvo. Corrija a conexão com o Firestore e tente novamente.');
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Não foi possível importar este arquivo JSON.');
    } finally {
      setImporting(false);
      event.target.value = '';
    }
  };

  const importLegacyBoards = async () => {
    if (!user) return;
    const legacy = getLegacyData();
    if (!legacy) {
      setLegacyAvailable(false);
      return;
    }
    const projects = legacy.projects.slice(0, LIMITS.ownedBoards);
    try {
      const batch = writeBatch(db);
      const importedBoards: KanbanBoard[] = [];
      projects.forEach((project: any) => {
        const boardRef = doc(collection(db, 'kanbanBoards'));
        const now = Date.now();
        const owner: BoardMember = {
          uid: user.uid,
          name: user.displayName || user.email?.split('@')[0] || 'Proprietário',
          email: user.email || '',
          role: 'owner',
          joinedAt: now,
        };
        const oldTasks = legacy.tasks.filter((task: any) => task.projectId === project.id).slice(0, LIMITS.tasksPerBoard);
        const tasks: Record<string, BoardTask> = {};
        oldTasks.forEach((task: any) => {
          const status: TaskStatus = task.status === 'in_progress' || task.status === 'done'
            ? task.status
            : (task.completed ? 'done' : 'todo');
          const priority: TaskPriority = task.priority === 'high' || task.priority === 'low' ? task.priority : 'medium';
          if (!String(task.title || '').trim()) return;
          const created = makeTask(String(task.title), status, priority, user.uid);
          tasks[created.id] = created;
        });
        const data = {
          ownerUid: user.uid,
          title: String(project.name || 'Projeto importado').trim().slice(0, 80),
          description: 'Importado do Kanban local anterior.',
          createdAt: now,
          updatedAt: now,
          tasks,
          memberUids: [user.uid],
          members: { [user.uid]: owner },
          share: null,
        };
        batch.set(boardRef, data);
        importedBoards.push({ ...data, id: boardRef.id } as KanbanBoard);
      });

      if (!importedBoards.length) throw new Error('Não encontrei projetos antigos para importar.');
      await batch.commit();
      setBoards(importedBoards);
      setActiveBoardId(importedBoards[0].id);
      setActiveBoard(importedBoards[0]);
      setLegacyAvailable(false);
      setPageError('');
      localStorage.setItem('forgedev_kanban_cloud_migrated_v1', 'true');
    } catch (error) {
      setPageError(getErrorMessage(error));
    }
  };

  const saveStatusText = saveState === 'saving'
    ? 'Salvando alterações…'
    : saveState === 'error'
      ? 'Erro ao sincronizar'
      : 'Sincronizado na nuvem';

  if (authLoading || loadingBoards || joiningInvite) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-neutral-400">
          <Loader2 className="w-5 h-5 animate-spin text-[#00703a]" />
          {joiningInvite ? 'Entrando no quadro compartilhado…' : 'Carregando seus quadros…'}
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto py-20 px-5 text-center">
        <div className="w-16 h-16 rounded-2xl mx-auto mb-5 flex items-center justify-center bg-surface-raised border border-line-default text-[#00703a]">
          <Lock className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-bold text-white">Seus quadros, em qualquer lugar</h1>
        <p className="text-sm text-neutral-400 mt-3 leading-relaxed">
          Entre gratuitamente para salvar projetos na nuvem, continuar em outro dispositivo e compartilhar quadros com sua equipe.
        </p>
        <button
          onClick={() => openAuthModal('signin', 'Entre para salvar e compartilhar seus quadros Kanban.')}
          className="mt-7 inline-flex items-center gap-2 rounded-xl px-5 py-3 bg-[#00703a] hover:bg-[#00703a] text-white font-bold text-sm transition-colors"
        >
          <LogIn className="w-4 h-4" />
          Entrar ou criar conta
        </button>
        {new URLSearchParams(window.location.search).has('invite') && (
          <p className="text-xs text-neutral-500 mt-4">O convite será processado assim que você entrar.</p>
        )}
      </div>
    );
  }

  const shareUrl = activeBoard?.share?.active && activeBoard.share.token
    ? window.location.origin + '/quadro-kanban?invite=' + activeBoard.share.token
    : '';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)] gap-5 min-h-[72vh] pb-10">
      <style>{'@keyframes kanbanDropPlaceholderOpen { from { height: 0; opacity: 0; transform: scaleY(0.96); } to { height: var(--drop-placeholder-height); opacity: 0.6; transform: scaleY(1); } }'}</style>
      <aside className="rounded-2xl border border-line-default bg-surface-card p-3.5 lg:sticky lg:top-5 lg:self-start">
        <div className="flex items-center gap-3 px-2 pb-4 border-b border-line-default">
          <div className="w-9 h-9 rounded-xl bg-surface-raised border border-line-default flex items-center justify-center text-[#00703a]">
            <LayoutDashboard className="w-[18px] h-[18px]" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white leading-tight">TemperDevWorks</p>
            <p className="text-[10px] text-neutral-500 mt-0.5">Workspace / Kanban</p>
          </div>
        </div>

        <div className="pt-4 pb-4 border-b border-line-default space-y-1">
          <button
            onClick={() => {
              const targetBoardId = lastBoardId && boards.some((board) => board.id === lastBoardId)
                ? lastBoardId
                : boards[0]?.id || null;
              setShowPersonalTodo(false);
              setSearchQuery('');
              setActiveBoardId(targetBoardId);
              if (targetBoardId) setLastBoardId(targetBoardId);
              else setPageError('Crie ou selecione um projeto para abrir o Kanban.');
            }}
            className={'w-full flex items-center gap-2.5 rounded-lg px-3 py-3 text-left transition-colors ' + (
              !showPersonalTodo
                ? 'bg-surface-overlay border border-line-default text-white'
                : 'border border-transparent text-neutral-300 hover:bg-surface-raised hover:text-white'
            )}
          >
            <Kanban className="w-4 h-4 text-[#00703a]" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold">Kanban</span>
              <span className="block text-[10px] text-neutral-600 mt-0.5">Quadros de projetos</span>
            </span>
            {!showPersonalTodo && <span className="w-1.5 h-1.5 rounded-full bg-[#00703a]" />}
          </button>
          <button
            onClick={() => {
              if (activeBoardId) setLastBoardId(activeBoardId);
              setShowPersonalTodo(true);
              setActiveBoardId(null);
              setPageError('');
              setSearchQuery('');
              setSelectedPriority('all');
              setPersonalFilter('open');
            }}
            className={'w-full flex items-center gap-2.5 rounded-lg px-3 py-3 text-left transition-colors ' + (
              showPersonalTodo
                ? 'bg-surface-overlay border border-line-default text-white'
                : 'border border-transparent text-neutral-300 hover:bg-surface-raised hover:text-white'
            )}
          >
            <ListTodo className="w-4 h-4 text-[#00703a]" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold">To-do pessoal</span>
              <span className="block text-[10px] text-neutral-600 mt-0.5">{personalTaskValues.filter((task) => task.status !== 'done').length} pendentes · privado</span>
            </span>
            {showPersonalTodo && <span className="w-1.5 h-1.5 rounded-full bg-[#00703a]" />}
          </button>
        </div>

        <div className="pt-4">
          <div className="flex items-center justify-between px-2 mb-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-neutral-500">Meus projetos</p>
            <span className="text-[10px] text-neutral-600">{ownedBoardCount}/{LIMITS.ownedBoards}</span>
          </div>
          <button
            onClick={() => {
              if (ownedBoardCount >= LIMITS.ownedBoards) {
                setPageError('Você já atingiu o limite de 5 projetos próprios.');
                return;
              }
              setShowCreateBoard(true);
            }}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-dashed border-line-default bg-surface-raised hover:bg-surface-overlay hover:border-[#00703a]/50 px-3 py-2.5 text-xs font-semibold text-neutral-300 hover:text-[#00703a] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Novo projeto
          </button>

          <div className="mt-3 space-y-1">
            {boards.filter((board) => board.ownerUid === user.uid).map((board) => (
              <button
                key={board.id}
                onClick={() => { setShowPersonalTodo(false); setLastBoardId(board.id); setActiveBoardId(board.id); }}
                className={'group w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left transition-colors ' + (
                  activeBoardId === board.id
                    ? 'bg-surface-overlay text-white border border-line-default'
                    : 'text-neutral-400 border border-transparent hover:bg-surface-raised hover:text-white'
                )}
              >
                <span className={'w-1.5 h-7 rounded-full shrink-0 ' + (activeBoardId === board.id ? 'bg-[#00703a]' : 'bg-surface-control')} />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold truncate">{board.title}</span>
                  <span className="block text-[10px] text-neutral-600 mt-0.5">{Object.keys(board.tasks || {}).length} cartões</span>
                </span>
                {activeBoardId === board.id && <span className="w-1.5 h-1.5 rounded-full bg-[#00703a]" />}
              </button>
            ))}
            {boards.filter((board) => board.ownerUid === user.uid).length === 0 && (
              <p className="px-3 py-3 text-[11px] text-neutral-600">Seus projetos aparecerão aqui.</p>
            )}
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-line-default">
          <div className="flex items-center justify-between px-2 mb-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-neutral-500">Compartilhados comigo</p>
            <Users className="w-3.5 h-3.5 text-neutral-600" />
          </div>
          <div className="space-y-1">
            {boards.filter((board) => board.ownerUid !== user.uid).map((board) => (
              <button
                key={board.id}
                onClick={() => { setShowPersonalTodo(false); setLastBoardId(board.id); setActiveBoardId(board.id); }}
                className={'w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left transition-colors ' + (
                  activeBoardId === board.id
                    ? 'bg-surface-overlay text-white border border-line-default'
                    : 'text-neutral-400 border border-transparent hover:bg-surface-raised hover:text-white'
                )}
              >
                <Share2 className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold truncate">{board.title}</span>
                  <span className="block text-[10px] text-neutral-600 mt-0.5">
                    {board.members?.[user.uid]?.role === 'viewer' ? 'Somente leitura' : 'Pode editar'}
                  </span>
                </span>
              </button>
            ))}
            {boards.filter((board) => board.ownerUid !== user.uid).length === 0 && (
              <p className="px-3 py-3 text-[11px] text-neutral-600">Nenhum quadro compartilhado ainda.</p>
            )}
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-line-default bg-surface-card p-3">
          <div className="flex items-center gap-2 text-[10px] font-semibold text-neutral-400">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00703a]" />
            Sincronização Firestore
          </div>
          <p className="text-[10px] text-neutral-600 leading-relaxed mt-1.5">
            Seus quadros ficam salvos na conta e podem ser abertos em outros dispositivos.
          </p>
        </div>
      </aside>

      <div className="min-w-0 space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-line-default pb-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] font-bold text-neutral-500">
            <Kanban className="w-3.5 h-3.5 text-[#00703a]" />
            Meu quadro
            <span className="text-neutral-700">/</span>
            <span className="text-neutral-300 tracking-wider">{showPersonalTodo ? 'To-do pessoal' : activeBoard?.title || 'Selecione um projeto'}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {showPersonalTodo ? 'To-do pessoal' : activeBoard?.title || 'Seus projetos'}
            </h1>
            {activeBoard && (
              <span className="text-[10px] px-2.5 py-1 rounded-full bg-surface-raised border border-line-default text-neutral-300">
                {currentRole === 'owner' ? 'Proprietário' : currentRole === 'editor' ? 'Editor' : 'Somente leitura'}
              </span>
            )}
          </div>
          <p className="text-sm text-neutral-500 mt-1.5">
            {showPersonalTodo ? 'Sua lista privada, separada dos projetos e compartilhamentos.' : activeBoard ? 'Organize tarefas, acompanhe o progresso e trabalhe em equipe.' : 'Escolha um projeto na barra lateral ou crie um novo quadro.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 bg-surface-card border border-line-default text-[11px] text-neutral-400">
            <span className={'w-1.5 h-1.5 rounded-full ' + (saveState === 'error' ? 'bg-rose-400' : saveState === 'saving' ? 'bg-amber-400 animate-pulse' : 'bg-[#00703a]')} />
            {saveStatusText}
          </div>
          {showPersonalTodo && (
            <button onClick={() => openTaskCreation('todo')} className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#00703a] hover:bg-[#00703a] text-white text-xs font-bold transition-colors">
              <Plus className="w-3.5 h-3.5" /> Nova tarefa
            </button>
          )}
          {activeBoard && (
            <>
              <div className="hidden sm:flex items-center -space-x-2 mr-1">
                {Object.values(activeBoard.members || {}).slice(0, 4).map((member) => (
                  <span key={member.uid} title={member.name || member.email} className="w-7 h-7 rounded-full border-2 border-line-subtle bg-surface-overlay flex items-center justify-center text-[9px] font-bold text-neutral-200">
                    {(member.name || member.email || 'M').slice(0, 1).toUpperCase()}
                  </span>
                ))}
                {activeBoard.memberUids.length > 4 && (
                  <span className="w-7 h-7 rounded-full border-2 border-line-subtle bg-surface-overlay flex items-center justify-center text-[9px] font-bold text-neutral-300">
                    +{activeBoard.memberUids.length - 4}
                  </span>
                )}
              </div>
              <button
                onClick={() => {
                  setShareRole(activeBoard.share?.role || 'editor');
                  setShareMessage('');
                  setShowShare(true);
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#00703a] hover:bg-[#00703a] text-white text-xs font-bold transition-colors"
              >
                <Users className="w-3.5 h-3.5" /> Equipe e acesso
              </button>
              <button onClick={exportBoard} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-line-default bg-surface-raised text-neutral-300 hover:text-white hover:border-line-strong text-xs font-semibold transition-colors">
                <Download className="w-3.5 h-3.5" /> Exportar
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={!canEdit || importing}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-line-default bg-surface-raised text-neutral-300 hover:text-white hover:border-line-strong text-xs font-semibold transition-colors disabled:opacity-40"
              >
                {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                Importar
              </button>
              <input ref={fileInputRef} type="file" accept=".json,application/json" className="hidden" onChange={(event) => void importBackup(event)} />
              {isOwner && (
                <button onClick={() => void deleteBoard()} title="Excluir projeto" className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-line-default bg-surface-raised text-neutral-500 hover:text-rose-400 hover:border-rose-500/40 transition-colors">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {pageError && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/5 px-4 py-3 text-sm text-rose-300">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{pageError}</span>
          <button onClick={() => setPageError('')} className="ml-auto text-rose-300/70 hover:text-rose-200"><X className="w-4 h-4" /></button>
        </div>
      )}
      {inviteError && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-sm text-amber-300">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{inviteError}</span>
          <button onClick={() => setInviteError('')} className="ml-auto"><X className="w-4 h-4" /></button>
        </div>
      )}

      {!boards.length && !showPersonalTodo ? (
        <div className="max-w-3xl mx-auto py-10">
          <div className="text-center rounded-3xl border border-line-default bg-surface-card p-8 sm:p-12">
            <div className="w-16 h-16 rounded-2xl mx-auto mb-5 flex items-center justify-center bg-surface-raised border border-line-default text-[#00703a]">
              <Kanban className="w-8 h-8" />
            </div>
            <p className="text-[10px] font-bold tracking-[0.24em] uppercase text-[#00703a]">TemperDevWorks Workspace</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-white mt-3">Crie seu primeiro quadro</h2>
            <p className="text-sm text-neutral-400 mt-3 max-w-lg mx-auto leading-relaxed">
              Organize suas tarefas por etapas, acompanhe o progresso e convide sua equipe por link.
            </p>
            <button onClick={() => setShowCreateBoard(true)} className="mt-7 inline-flex items-center gap-2 rounded-xl px-5 py-3 bg-[#00703a] hover:bg-[#00703a] text-white font-bold text-sm transition-colors">
              <Plus className="w-4 h-4" /> Criar quadro
            </button>
            {legacyAvailable && localStorage.getItem('forgedev_kanban_cloud_migrated_v1') !== 'true' && (
              <button onClick={() => void importLegacyBoards()} className="mt-4 mx-auto flex items-center gap-2 text-xs text-neutral-400 hover:text-white transition-colors">
                <FileJson className="w-3.5 h-3.5" /> Importar também meus projetos do Kanban antigo
              </button>
            )}
            <p className="text-[11px] text-neutral-500 mt-5">
              Gratuito: {LIMITS.ownedBoards} quadros próprios · {LIMITS.tasksPerBoard} cartões por quadro · {LIMITS.membersPerBoard} pessoas por equipe
            </p>
          </div>
        </div>
      ) : (
        <>
          {(activeBoard || showPersonalTodo) && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {activeBoard && (
                <div className="inline-flex items-center gap-1 rounded-lg border border-line-default bg-surface-card p-1">
                  <button onClick={() => setViewMode('kanban')} className={'inline-flex items-center gap-2 px-3 py-2 rounded-md text-xs font-semibold transition-colors ' + (viewMode === 'kanban' ? 'bg-surface-overlay text-white' : 'text-neutral-500 hover:text-white')}>
                    <Kanban className="w-3.5 h-3.5" /> Quadro
                  </button>
                  <button onClick={() => setViewMode('list')} className={'inline-flex items-center gap-2 px-3 py-2 rounded-md text-xs font-semibold transition-colors ' + (viewMode === 'list' ? 'bg-surface-overlay text-white' : 'text-neutral-500 hover:text-white')}>
                    <ListTodo className="w-3.5 h-3.5" /> Lista
                  </button>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[190px] flex-1 sm:flex-none">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-500" />
                  <input value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder={showPersonalTodo ? 'Buscar tarefa pessoal…' : 'Buscar cartão…'} className="w-full sm:w-[220px] pl-9 pr-3 py-2.5 rounded-lg bg-surface-card border border-line-default text-xs text-white placeholder:text-neutral-600 outline-none focus:border-line-strong" />
                </div>
                <select value={selectedPriority} onChange={(event) => setSelectedPriority(event.target.value as 'all' | TaskPriority)} className="px-3 py-2.5 rounded-lg bg-surface-card border border-line-default text-xs text-neutral-300 outline-none">
                  <option value="all">Todas as prioridades</option>
                  <option value="high">Prioridade alta</option>
                  <option value="medium">Prioridade média</option>
                  <option value="low">Prioridade baixa</option>
                </select>
              </div>
            </div>
          )}

          {showPersonalTodo ? (
            <section className="max-w-4xl mx-auto w-full">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <p className="text-sm font-semibold text-white">Tarefas pessoais</p>
                  <p className="text-xs text-neutral-500 mt-1">
                    {personalTaskValues.filter((task) => task.status !== 'done').length} pendentes · {personalTaskValues.filter((task) => task.status === 'done').length} concluídas
                  </p>
                </div>
                <div className="flex items-center gap-1 rounded-lg border border-line-default bg-surface-card p-1">
                  {(['open', 'all', 'done'] as const).map((filter) => (
                    <button key={filter} onClick={() => setPersonalFilter(filter)} className={'px-3 py-1.5 rounded-md text-[11px] font-semibold transition-colors ' + (personalFilter === filter ? 'bg-surface-overlay text-white' : 'text-neutral-500 hover:text-white')}>
                      {filter === 'open' ? 'Pendentes' : filter === 'all' ? 'Todas' : 'Concluídas'}
                    </button>
                  ))}
                </div>
              </div>

              {personalTodoLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-neutral-500">
                  <Loader2 className="w-4 h-4 animate-spin" /> Carregando seu To-do pessoal…
                </div>
              ) : filteredPersonalTasks.length ? (
                <div className="divide-y divide-[#2e2e2e] rounded-xl border border-line-default bg-surface-card overflow-hidden">
                  {filteredPersonalTasks.map((task) => (
                    <div key={task.id} className="flex items-center gap-3 px-4 py-3.5 hover:bg-surface-raised transition-colors">
                      <input
                        type="checkbox"
                        checked={task.status === 'done'}
                        onChange={() => void moveTask(task, task.status === 'done' ? 'todo' : 'done')}
                        aria-label={task.status === 'done' ? 'Marcar tarefa como pendente' : 'Concluir tarefa'}
                        className="h-[18px] w-[18px] shrink-0 cursor-pointer rounded border-line-strong bg-surface-low accent-[#00703a] focus:ring-2 focus:ring-[#00703a]/30"
                      />
                      <button onClick={() => openTaskEditor(task)} className="min-w-0 flex-1 text-left">
                        <span className={'block text-sm font-medium truncate ' + (task.status === 'done' ? 'text-neutral-500 line-through' : 'text-neutral-100')}>{task.title}</span>
                        {task.description && <span className="block text-[11px] text-neutral-600 truncate mt-1">{task.description}</span>}
                      </button>
                      <span className={'text-[10px] font-semibold px-2 py-1 rounded-md ' + (task.priority === 'high' ? 'bg-rose-500/10 text-rose-300' : task.priority === 'medium' ? 'bg-amber-500/10 text-amber-300' : 'bg-surface-overlay text-neutral-400')}>{PRIORITY_LABELS[task.priority]}</span>
                      <button onClick={() => openTaskEditor(task)} className="p-1.5 text-neutral-600 hover:text-white" title="Editar tarefa"><Pencil className="w-3.5 h-3.5" /></button>
                      <button onClick={() => void deleteTask(task.id)} className="p-1.5 text-neutral-600 hover:text-rose-400" title="Excluir tarefa"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-line-default py-14 text-center">
                  <ListTodo className="w-7 h-7 text-neutral-600 mx-auto" />
                  <p className="text-sm font-medium text-neutral-300 mt-3">{personalFilter === 'done' ? 'Nenhuma tarefa concluída' : 'Sua lista está vazia'}</p>
                  <p className="text-xs text-neutral-600 mt-1">Adicione uma tarefa para organizar seu dia.</p>
                  <button onClick={() => openTaskCreation('todo')} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#00703a] px-4 py-2 text-xs font-bold text-white hover:bg-[#00703a]">
                    <Plus className="w-3.5 h-3.5" /> Criar tarefa
                  </button>
                </div>
              )}

              {personalTaskValues.some((task) => task.status === 'done') && (
                <div className="flex justify-end mt-3">
                  <button onClick={() => void clearCompleted()} className="inline-flex items-center gap-1.5 text-[11px] text-neutral-500 hover:text-rose-400">
                    <Trash2 className="w-3.5 h-3.5" /> Limpar concluídas
                  </button>
                </div>
              )}
              <p className="text-[10px] text-neutral-600 mt-4 flex items-center gap-2">
                <Lock className="w-3 h-3" /> Esta lista é privada e não aparece nos quadros compartilhados.
              </p>
            </section>
          ) : activeBoard ? (

            <>
              {!canEdit && (
                <div className="flex items-center gap-2 rounded-lg border border-line-default bg-surface-raised px-4 py-3 text-xs text-neutral-400">
                  <Eye className="w-4 h-4" /> Você está neste quadro como visualizador. As alterações estão desativadas.
                </div>
              )}

              {viewMode === 'kanban' ? (
                <div className="grid grid-flow-col auto-cols-[minmax(280px,1fr)] gap-4 items-start overflow-x-auto pb-3">
                  {COLUMNS.map((column) => {
                    const columnTasks = filteredTasks.filter((task) => task.status === column.id);
                    return (
                      <section
                        key={column.id}
                        onDragOver={(event) => handleColumnDragOver(event, column.id)}
                        onDrop={(event) => handleColumnDrop(event, column.id)}
                        className={'rounded-2xl border bg-surface-card p-3.5 min-w-0 transition-colors duration-200 ' + (
                          dropTarget?.columnId === column.id
                            ? 'border-line-strong shadow-[inset_0_4px_18px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.025)]'
                            : 'border-line-default shadow-[inset_0_4px_18px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.025)]'
                        )}
                      >
                        <div className="flex items-center justify-between px-1 pb-3 border-b border-line-default">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className={'w-2 h-2 rounded-full ' + (column.id === 'todo' ? 'bg-neutral-400' : column.id === 'in_progress' ? 'bg-amber-400' : 'bg-[#00703a]')} />
                              <h2 className="text-sm font-bold text-white">{column.title}</h2>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-overlay text-neutral-400">{columnTasks.length}</span>
                            </div>
                            <p className="text-[10px] text-neutral-600 mt-1 ml-4">{column.subtitle}</p>
                          </div>
                          {canEdit && <button onClick={() => openTaskCreation(column.id)} className="w-7 h-7 flex items-center justify-center rounded-lg text-neutral-500 hover:text-[#00703a] hover:bg-surface-raised" title="Adicionar tarefa"><Plus className="w-4 h-4" /></button>}
                        </div>

                        <div className="space-y-2.5 py-3 min-h-[100px]">
                          {columnTasks.map((task, index) => (
                            <React.Fragment key={task.id}>
                              {renderDropPlaceholder(column.id, index)}
                              <article
                                data-kanban-card="true"
                                data-task-id={task.id}
                                draggable={canEdit}
                                onDragStart={(event) => handleTaskDragStart(event, task)}
                                onDragEnd={() => { setDraggedTask(null); setDropTarget(null); }}
                                className={'group rounded-xl border border-line-default bg-surface-card shadow-[inset_0_2px_9px_rgba(0,0,0,0.34),inset_0_1px_0_rgba(255,255,255,0.025)] hover:bg-surface-raised hover:border-line-default p-3.5 transition-all duration-200 ease-out ' + (
                                  draggedTask?.id === task.id ? 'opacity-35 scale-[0.985] cursor-grabbing' : canEdit ? 'cursor-grab' : ''
                                )}
                              >
                              <div className="flex items-start gap-2">
                                {canEdit && <GripVertical className="w-3.5 h-4 mt-0.5 text-neutral-700 group-hover:text-neutral-500 cursor-grab shrink-0" />}
                                <button onClick={() => openTaskEditor(task)} className="text-left flex-1 min-w-0">
                                  <span className={'block text-sm font-semibold leading-snug break-words ' + (task.status === 'done' ? 'text-neutral-500 line-through' : 'text-neutral-100')}>{task.title}</span>
                                  {task.description && <span className="block text-[11px] leading-relaxed text-neutral-500 mt-1.5 line-clamp-3">{task.description}</span>}
                                </button>
                                {canEdit && <button onClick={() => openTaskEditor(task)} title="Editar cartão" className="opacity-0 group-hover:opacity-100 text-neutral-600 hover:text-white transition-all"><Pencil className="w-3.5 h-3.5" /></button>}
                              </div>
                              <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-line-default">
                                <span className={'text-[9px] font-bold uppercase tracking-wider px-2 py-1 rounded ' + (task.priority === 'high' ? 'bg-rose-500/10 text-rose-300' : task.priority === 'medium' ? 'bg-amber-500/10 text-amber-300' : 'bg-surface-overlay text-neutral-400')}>{PRIORITY_LABELS[task.priority]}</span>
                                <div className="flex items-center gap-1">
                                  {canEdit && column.id !== 'todo' && <button onClick={() => void moveTask(task, column.id === 'done' ? 'in_progress' : 'todo')} className="text-neutral-600 hover:text-neutral-200 p-1" title="Mover para trás"><ArrowLeft className="w-3.5 h-3.5" /></button>}
                                  {canEdit && column.id !== 'done' && <button onClick={() => void moveTask(task, column.id === 'todo' ? 'in_progress' : 'done')} className="text-neutral-600 hover:text-[#00703a] p-1" title="Avançar"><ArrowRight className="w-3.5 h-3.5" /></button>}
                                  {canEdit && <button onClick={() => void deleteTask(task.id)} className="text-neutral-700 hover:text-rose-400 p-1" title="Excluir cartão"><Trash2 className="w-3.5 h-3.5" /></button>}
                                </div>
                              </div>
                              </article>
                            </React.Fragment>
                          ))}
                          {renderDropPlaceholder(column.id, columnTasks.length)}
                          {columnTasks.length === 0 && !(draggedTask && dropTarget?.columnId === column.id) && <div className="rounded-xl border border-dashed border-line-default p-6 text-center text-[11px] text-neutral-600">Nenhum cartão nesta coluna</div>}
                        </div>

                        {canEdit && (
                          <button onClick={() => openTaskCreation(column.id)} className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-lg border border-dashed border-line-default px-3 py-2.5 text-xs font-medium text-neutral-500 hover:text-[#00703a] hover:border-[#00703a]/50 hover:bg-surface-raised transition-colors">
                            <Plus className="w-3.5 h-3.5" /> Adicionar tarefa
                          </button>
                        )}
                      </section>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-line-default bg-surface-card overflow-hidden">
                  <div className="grid grid-cols-[minmax(0,1fr)_130px_100px_70px] gap-3 px-4 py-3 bg-surface-raised text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    <span>Cartão</span><span>Status</span><span>Prioridade</span><span className="text-right">Ação</span>
                  </div>
                  {filteredTasks.map((task) => (
                    <div key={task.id} className="grid grid-cols-[minmax(0,1fr)_130px_100px_70px] gap-3 items-center px-4 py-3 border-t border-line-default hover:bg-surface-raised">
                      <button onClick={() => openTaskEditor(task)} className="min-w-0 text-left">
                        <span className={'block text-xs font-semibold truncate ' + (task.status === 'done' ? 'line-through text-neutral-500' : 'text-neutral-200')}>{task.title}</span>
                        {task.description && <span className="block text-[10px] text-neutral-600 truncate mt-1">{task.description}</span>}
                      </button>
                      <select disabled={!canEdit} value={task.status} onChange={(event) => void moveTask(task, event.target.value as TaskStatus)} className="bg-surface-low border border-line-default rounded-md px-2 py-1.5 text-[10px] text-neutral-300 disabled:opacity-50">
                        <option value="todo">A fazer</option><option value="in_progress">Em andamento</option><option value="done">Concluído</option>
                      </select>
                      <span className={'text-[10px] font-semibold ' + (task.priority === 'high' ? 'text-rose-300' : task.priority === 'medium' ? 'text-amber-300' : 'text-neutral-500')}>{PRIORITY_LABELS[task.priority]}</span>
                      <div className="flex justify-end gap-2">
                        <button disabled={!canEdit} onClick={() => openTaskEditor(task)} className="text-neutral-500 hover:text-white disabled:opacity-30"><Pencil className="w-3.5 h-3.5" /></button>
                        <button disabled={!canEdit} onClick={() => void deleteTask(task.id)} className="text-neutral-600 hover:text-rose-400 disabled:opacity-30"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                  ))}
                  {!filteredTasks.length && <div className="p-10 text-center text-xs text-neutral-600">Nenhum cartão encontrado.</div>}
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div className="text-[11px] text-neutral-600 flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#00703a]" />
                  Alterações sincronizadas na nuvem para os membros conectados.
                </div>
                {canEdit && counts.done > 0 && (
                  <button onClick={() => void clearCompleted()} className="inline-flex items-center gap-1.5 text-[11px] text-neutral-500 hover:text-rose-400">
                    <Trash2 className="w-3.5 h-3.5" /> Limpar {counts.done} concluídas
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="py-16 text-center text-neutral-500 text-sm">Selecione um quadro para abrir.</div>
          )}
        </>
      )}

      {showCreateBoard && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-surface-raised border border-line-default p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Novo quadro</h2>
              <button onClick={() => setShowCreateBoard(false)} className="text-neutral-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs text-neutral-500 mt-1">Você pode criar até {LIMITS.ownedBoards} quadros próprios.</p>
            <input autoFocus value={newBoardName} onChange={(event) => setNewBoardName(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && void createBoard()} maxLength={80} placeholder="Ex.: Site da empresa" className="mt-5 w-full rounded-xl bg-surface-low border border-line-default px-4 py-3 text-sm text-white placeholder:text-neutral-600 outline-none focus:border-line-strong" />
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setShowCreateBoard(false)} className="px-4 py-2 rounded-lg text-sm text-neutral-400 hover:text-white">Cancelar</button>
              <button onClick={() => void createBoard()} disabled={!newBoardName.trim()} className="px-4 py-2 rounded-lg text-sm font-bold bg-[#00703a] text-white disabled:opacity-40">Criar quadro</button>
            </div>
          </div>
        </div>
      )}

      {showShare && activeBoard && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onMouseDown={(event) => event.target === event.currentTarget && setShowShare(false)}>
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-surface-raised border border-line-default shadow-2xl">
            <div className="flex items-center justify-between p-5 border-b border-line-default">
              <div>
                <div className="flex items-center gap-2 text-[#00703a] text-[10px] font-bold uppercase tracking-[0.2em]"><Users className="w-3.5 h-3.5" /> Equipe do quadro</div>
                <h2 className="text-lg font-bold text-white mt-1">Compartilhar projeto</h2>
              </div>
              <button onClick={() => setShowShare(false)} className="text-neutral-500 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-5">
              <div className="rounded-xl border border-line-default bg-surface-card p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-white">Link de convite</p>
                    <p className="text-[11px] text-neutral-500 mt-1">A pessoa precisa entrar em uma conta TemperDevWorks para participar.</p>
                  </div>
                  <span className="text-[10px] text-neutral-500 whitespace-nowrap">{activeBoard.memberUids.length}/{LIMITS.membersPerBoard} pessoas</span>
                </div>
                {isOwner ? (
                  <>
                    <div className="mt-4 flex flex-col sm:flex-row gap-2">
                      <select value={shareRole} onChange={(event) => setShareRole(event.target.value as 'editor' | 'viewer')} className="flex-1 rounded-lg bg-surface-low border border-line-default text-xs text-neutral-300 px-3 py-2.5 outline-none">
                        <option value="editor">Visualizar e editar</option>
                        <option value="viewer">Somente visualizar</option>
                      </select>
                      <button onClick={() => void createShareLink()} disabled={activeBoard.memberUids.length >= LIMITS.membersPerBoard} className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 bg-[#00703a] text-white text-xs font-bold disabled:opacity-40">
                        <Share2 className="w-3.5 h-3.5" /> {activeBoard.share?.active ? 'Atualizar link' : 'Gerar link'}
                      </button>
                    </div>
                    {activeBoard.share?.active && shareUrl && (
                      <>
                        <div className="flex gap-2 mt-4">
                          <input readOnly value={shareUrl} className="min-w-0 flex-1 rounded-lg bg-surface-low border border-line-default px-3 py-2.5 text-[10px] text-neutral-300 outline-none" />
                          <button onClick={() => void copyShareLink()} className="shrink-0 inline-flex items-center gap-1.5 rounded-lg px-3 py-2 bg-[#00703a] text-white text-xs font-bold"><Copy className="w-3.5 h-3.5" /> Copiar</button>
                        </div>
                        <p className="text-[10px] text-neutral-500 mt-2">
                          Link atual: {activeBoard.share.role === 'editor' ? 'pode visualizar e editar' : 'somente leitura'}. Atualizar o link revoga o anterior.
                        </p>
                        <button onClick={() => void revokeShareLink()} className="mt-3 text-[11px] font-semibold text-rose-400 hover:text-rose-300">Revogar link atual</button>
                      </>
                    )}
                  </>
                ) : (
                  <p className="mt-4 rounded-lg border border-line-default bg-surface-low p-3 text-[11px] leading-relaxed text-neutral-500">
                    Apenas o proprietário pode criar convites. Você está neste projeto como {currentRole === 'editor' ? 'editor' : 'visualizador'}.
                  </p>
                )}
                {shareMessage && <p className="text-[11px] text-neutral-400 mt-3">{shareMessage}</p>}
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400">Membros</h3>
                  <span className="text-[10px] text-neutral-600">Máximo de 8 pessoas</span>
                </div>
                <div className="space-y-2">
                  {Object.values(activeBoard.members || {}).map((member) => (
                    <div key={member.uid} className="flex items-center gap-3 rounded-xl border border-line-default bg-surface-card px-3 py-2.5">
                      <div className="w-8 h-8 rounded-full bg-surface-overlay border border-line-default flex items-center justify-center text-xs font-bold text-neutral-300">{(member.name || member.email || 'M').slice(0, 1).toUpperCase()}</div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-neutral-200 truncate">{member.name || 'Membro'} {member.uid === user.uid && <span className="text-neutral-600">(você)</span>}</p>
                        <p className="text-[10px] text-neutral-600 truncate">{member.email || member.uid}</p>
                      </div>
                      {isOwner && member.uid !== user.uid ? (
                        <select
                          value={member.role === 'viewer' ? 'viewer' : 'editor'}
                          onChange={(event) => void changeMemberRole(member.uid, event.target.value as 'editor' | 'viewer')}
                          className="rounded-lg bg-surface-low border border-line-default px-2 py-1.5 text-[10px] text-neutral-300 outline-none"
                          aria-label={'Permissão de ' + (member.name || 'membro')}
                        >
                          <option value="viewer">Só visualizar</option>
                          <option value="editor">Editar</option>
                        </select>
                      ) : (
                        <span className="text-[9px] uppercase font-bold tracking-wider text-neutral-500">{member.role === 'owner' ? 'Dono' : member.role === 'editor' ? 'Editor' : 'Leitor'}</span>
                      )}
                      {isOwner && member.uid !== user.uid && <button onClick={() => void removeMember(member.uid)} title="Remover membro" className="p-1.5 text-neutral-600 hover:text-rose-400"><X className="w-3.5 h-3.5" /></button>}
                    </div>
                  ))}
                </div>
              </div>
              <p className="text-[10px] leading-relaxed text-neutral-600">O proprietário pode revogar o link ou remover pessoas. Quem já entrou permanece na equipe até ser removido.</p>
            </div>
          </div>
        </div>
      )}

      {showCreateTask && (
        <div className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onMouseDown={(event) => event.target === event.currentTarget && setShowCreateTask(false)}>
          <div className="w-full max-w-md rounded-2xl border border-line-default bg-surface-raised p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] font-bold text-[#00703a]">{showPersonalTodo ? 'To-do pessoal' : 'Projeto'}</p>
                <h2 className="mt-1 text-lg font-bold text-white">{showPersonalTodo ? 'Nova tarefa pessoal' : 'Novo cartão'}</h2>
                <p className="mt-1 text-xs text-neutral-500">{showPersonalTodo ? 'Só você poderá ver esta tarefa.' : 'Adicione uma tarefa a esta coluna.'}</p>
              </div>
              <button onClick={() => setShowCreateTask(false)} className="rounded-lg p-1.5 text-neutral-500 hover:bg-surface-overlay hover:text-white"><X className="w-4 h-4" /></button>
            </div>

            <label className="block mt-5 mb-1.5 text-xs font-semibold text-neutral-300">O que precisa ser feito?</label>
            <input
              autoFocus
              value={createTaskTitle}
              onChange={(event) => setCreateTaskTitle(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && createTaskTitle.trim() && void addTask(createTaskStatus)}
              maxLength={LIMITS.taskTitle}
              placeholder="Ex.: Revisar a página inicial"
              className="w-full rounded-lg border border-line-default bg-surface-low px-3.5 py-3 text-sm text-white placeholder:text-neutral-600 outline-none focus:border-line-strong"
            />

            <label className="block mt-4 mb-1.5 text-xs font-semibold text-neutral-300">Descrição <span className="font-normal text-neutral-600">(opcional)</span></label>
            <textarea
              rows={2}
              maxLength={LIMITS.taskDescription}
              value={createTaskDescription}
              onChange={(event) => setCreateTaskDescription(event.target.value)}
              placeholder="Um pouco mais de contexto…"
              className="w-full resize-none rounded-lg border border-line-default bg-surface-low px-3.5 py-2.5 text-xs text-white placeholder:text-neutral-600 outline-none focus:border-line-strong"
            />

            {!showPersonalTodo && (
              <>
                <label className="block mt-4 mb-1.5 text-xs font-semibold text-neutral-300">Coluna</label>
                <select value={createTaskStatus} onChange={(event) => setCreateTaskStatus(event.target.value as TaskStatus)} className="w-full rounded-lg border border-line-default bg-surface-low px-3 py-2.5 text-xs text-neutral-200 outline-none">
                  <option value="todo">A fazer</option>
                  <option value="in_progress">Em andamento</option>
                  <option value="done">Concluído</option>
                </select>
              </>
            )}

            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold text-neutral-300">Prioridade</p>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { value: 'low', label: 'Baixa', detail: 'Pode esperar' },
                  { value: 'medium', label: 'Média', detail: 'Normal' },
                  { value: 'high', label: 'Alta', detail: 'Urgente' },
                ] as const).map((priority) => (
                  <button
                    key={priority.value}
                    type="button"
                    onClick={() => setNewTaskPriority(priority.value)}
                    className={'rounded-lg border px-2 py-2.5 text-left transition-colors ' + (
                      newTaskPriority === priority.value
                        ? priority.value === 'high'
                          ? 'border-rose-400/60 bg-rose-500/10 text-rose-200'
                          : priority.value === 'medium'
                            ? 'border-amber-400/60 bg-amber-500/10 text-amber-200'
                            : 'border-line-strong bg-surface-overlay text-white'
                        : 'border-line-default bg-surface-card text-neutral-400 hover:border-line-strong'
                    )}
                  >
                    <span className="block text-xs font-bold">{priority.label}</span>
                    <span className="block mt-0.5 text-[9px] opacity-60">{priority.detail}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setShowCreateTask(false)} className="rounded-lg px-4 py-2.5 text-xs font-semibold text-neutral-400 hover:text-white">Cancelar</button>
              <button onClick={() => void addTask(createTaskStatus)} disabled={!createTaskTitle.trim() || saveState === 'saving'} className="inline-flex items-center gap-2 rounded-lg bg-[#00703a] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#00703a] disabled:opacity-40">
                {saveState === 'saving' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Salvar tarefa
              </button>
            </div>
          </div>
        </div>
      )}

      {editingTask && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-surface-raised border border-line-default p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#00703a] font-bold">Cartão</p>
                <h2 className="text-lg font-bold text-white mt-1">Editar tarefa</h2>
              </div>
              <button onClick={() => setEditingTask(null)} className="text-neutral-500 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <label className="block text-[11px] text-neutral-400 mt-5 mb-1.5">Título</label>
            <input autoFocus maxLength={LIMITS.taskTitle} value={editTitle} onChange={(event) => setEditTitle(event.target.value)} className="w-full rounded-lg bg-surface-low border border-line-default px-3 py-2.5 text-sm text-white outline-none focus:border-line-strong" />
            <label className="block text-[11px] text-neutral-400 mt-4 mb-1.5">Descrição (opcional)</label>
            <textarea maxLength={LIMITS.taskDescription} rows={4} value={editDescription} onChange={(event) => setEditDescription(event.target.value)} placeholder="Detalhes desta tarefa…" className="w-full resize-none rounded-lg bg-surface-low border border-line-default px-3 py-2.5 text-xs text-white placeholder:text-neutral-600 outline-none focus:border-line-strong" />
            <label className="block text-[11px] text-neutral-400 mt-4 mb-1.5">Prioridade</label>
            <select value={editPriority} onChange={(event) => setEditPriority(event.target.value as TaskPriority)} className="w-full rounded-lg bg-surface-low border border-line-default px-3 py-2.5 text-xs text-neutral-200 outline-none">
              <option value="low">Baixa</option><option value="medium">Média</option><option value="high">Alta</option>
            </select>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setEditingTask(null)} className="px-4 py-2 rounded-lg text-xs text-neutral-400 hover:text-white">Cancelar</button>
              <button onClick={() => void saveTaskEditor()} disabled={!editTitle.trim()} className="px-4 py-2 rounded-lg text-xs font-bold bg-[#00703a] text-white disabled:opacity-40">Salvar alterações</button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
