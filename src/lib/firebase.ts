import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import { initializeFirestore, doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

// CRITICAL: Must use firestoreDatabaseId from firebase-applet-config.json.
// experimentalForceLongPolling prevents WebChannel 10-second streaming timeout
// in sandboxed browser / Cloud Run iframe environments.
export const db = initializeFirestore(
  app,
  {
    experimentalForceLongPolling: true,
  },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);

export const PRIVACY_POLICY_VERSION = '2026-11-13-local-rewriter';

export async function hasAcceptedPrivacyPolicy(userId: string): Promise<boolean> {
  const snapshot = await getDoc(doc(db, 'users', userId));
  return snapshot.exists()
    && snapshot.data().privacyPolicyVersion === PRIVACY_POLICY_VERSION
    && snapshot.data().privacyPolicyAcceptedAt != null;
}

export async function recordPrivacyPolicyAcceptance(userId: string): Promise<void> {
  await setDoc(doc(db, 'users', userId), {
    uid: userId,
    privacyPolicyVersion: PRIVACY_POLICY_VERSION,
    privacyPolicyAcceptedAt: serverTimestamp(),
  }, { merge: true });
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const appleProvider = new OAuthProvider('apple.com');
appleProvider.addScope('email');
appleProvider.addScope('name');

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  // Never write account identifiers, email addresses, provider data or auth state
  // to the browser console. Detailed diagnostics belong in access-controlled logs.
  const safeError = error instanceof Error ? error.message : 'Erro desconhecido';
  console.error('Firestore operation failed:', {
    operationType,
    path,
    code: (error as { code?: string } | null)?.code || 'unknown',
  });
  throw new Error(`Falha na operação ${operationType} do Firestore (${path || 'caminho não informado'}): ${safeError}`);
}

// Sync user profile to Firestore
export async function syncUserProfile(user: User, additionalData?: { displayName?: string }): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const resolvedName =
      additionalData?.displayName ||
      user.displayName ||
      user.email?.split('@')[0] ||
      'Usuário';

    await setDoc(
      userRef,
      {
        uid: user.uid,
        email: user.email || '',
        displayName: resolvedName,
        photoURL: user.photoURL || '',
        lastLoginAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (error) {
    // Profile sync is optional. Authentication must remain usable while Firestore
    // rules are being updated in Firebase Console / Google AI Studio.
    console.warn("Could not sync the optional Firestore profile:", error);
  }
}

// Quota tracking for AI Tools (Limit 7 requests per 24 hours)
export const AI_TOOL_LIMIT = 7;
export const AI_WINDOW_MS = 24 * 60 * 60 * 1000; // 24-hour rolling window

export interface ToolUsageRecord {
  used: number;
  windowStartedAt: number;
  lastUsedAt?: string;
}

export interface UserQuotaResult {
  limit: number;
  used: number;
  remaining: number;
  resetAt: string | null;
}

export async function getUserAiQuota(
  userId: string,
  toolId: 'ui-builder' | 'error-explainer'
): Promise<UserQuotaResult> {
  const path = `users/${userId}`;
  try {
    const userRef = doc(db, 'users', userId);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      return { limit: AI_TOOL_LIMIT, used: 0, remaining: AI_TOOL_LIMIT, resetAt: null };
    }

    const data = snap.data();
    const toolUsage: ToolUsageRecord | undefined = data?.aiUsage?.[toolId];
    if (!toolUsage) {
      return { limit: AI_TOOL_LIMIT, used: 0, remaining: AI_TOOL_LIMIT, resetAt: null };
    }

    const now = Date.now();
    const windowAge = now - (toolUsage.windowStartedAt || 0);

    // If 24h passed, window is expired
    if (windowAge >= AI_WINDOW_MS) {
      return { limit: AI_TOOL_LIMIT, used: 0, remaining: AI_TOOL_LIMIT, resetAt: null };
    }

    const used = Math.min(Math.max(0, toolUsage.used || 0), AI_TOOL_LIMIT);
    const remaining = Math.max(0, AI_TOOL_LIMIT - used);
    const resetAt = new Date(toolUsage.windowStartedAt + AI_WINDOW_MS).toISOString();

    return {
      limit: AI_TOOL_LIMIT,
      used,
      remaining,
      resetAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function consumeUserAiQuota(
  userId: string,
  toolId: 'ui-builder' | 'error-explainer'
): Promise<{ allowed: boolean; quota: UserQuotaResult }> {
  const path = `users/${userId}`;
  try {
    const userRef = doc(db, 'users', userId);
    const snap = await getDoc(userRef);

    const data = snap.exists() ? snap.data() : {};
    const now = Date.now();
    const existingUsage: ToolUsageRecord | undefined = data?.aiUsage?.[toolId];

    let windowStartedAt = existingUsage?.windowStartedAt || now;
    let used = existingUsage?.used || 0;

    if (now - windowStartedAt >= AI_WINDOW_MS) {
      // Window expired, reset window and count
      windowStartedAt = now;
      used = 0;
    }

    if (used >= AI_TOOL_LIMIT) {
      const resetAt = new Date(windowStartedAt + AI_WINDOW_MS).toISOString();
      return {
        allowed: false,
        quota: {
          limit: AI_TOOL_LIMIT,
          used: AI_TOOL_LIMIT,
          remaining: 0,
          resetAt,
        },
      };
    }

    const newUsed = used + 1;
    const remaining = Math.max(0, AI_TOOL_LIMIT - newUsed);
    const resetAt = new Date(windowStartedAt + AI_WINDOW_MS).toISOString();
    const lastUsedAt = new Date().toISOString();

    const updatedAiUsage = {
      ...(data?.aiUsage || {}),
      [toolId]: {
        used: newUsed,
        windowStartedAt,
        lastUsedAt,
      },
    };

    await setDoc(
      userRef,
      {
        uid: userId,
        email: data.email || auth.currentUser?.email || '',
        displayName: data.displayName || auth.currentUser?.displayName || 'Usuário',
        photoURL: data.photoURL || auth.currentUser?.photoURL || '',
        lastLoginAt: new Date().toISOString(),
        aiUsage: updatedAiUsage,
      },
      { merge: true }
    );

    return {
      allowed: true,
      quota: {
        limit: AI_TOOL_LIMIT,
        used: newUsed,
        remaining,
        resetAt,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Optional troubleshooting helper: verify connection on demand
export async function testConnection(): Promise<boolean> {
  try {
    if (!auth.currentUser) return true;
    const snap = await getDoc(doc(db, 'users', auth.currentUser.uid));
    return snap.exists();
  } catch (error) {
    if (error instanceof Error && error.message.includes('offline')) {
      console.warn('Firebase client operating in offline mode.');
    }
    return false;
  }
}
