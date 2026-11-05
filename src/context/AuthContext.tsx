import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  googleProvider,
  appleProvider,
  syncUserProfile,
  getUserAiQuota,
  consumeUserAiQuota,
  AI_TOOL_LIMIT,
  type UserQuotaResult,
} from '../lib/firebase';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isAuthModalOpen: boolean;
  authModalMode: 'signin' | 'signup';
  authReason: string | null;
  openAuthModal: (mode?: 'signin' | 'signup', reason?: string) => void;
  closeAuthModal: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signInWithApple: () => Promise<User | null>;
  signInWithEmail: (email: string, pass: string) => Promise<User | null>;
  signUpWithEmail: (email: string, pass: string, displayName?: string) => Promise<User | null>;
  signOut: () => Promise<void>;
  requireAuth: (action: () => void, toolName?: string) => boolean;
  getUserQuota: (toolId: 'ui-builder' | 'error-explainer') => Promise<UserQuotaResult>;
  consumeUserQuota: (toolId: 'ui-builder' | 'error-explainer') => Promise<{ allowed: boolean; quota: UserQuotaResult }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup'>('signin');
  const [authReason, setAuthReason] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setLoading(false);
      if (currentUser) {
        try {
          await syncUserProfile(currentUser);
        } catch (err) {
          console.warn('Failed to sync profile:', err);
        }
      }
    });

    return () => unsubscribe();
  }, []);

  const openAuthModal = (mode: 'signin' | 'signup' = 'signin', reason?: string) => {
    setAuthModalMode(mode);
    setAuthReason(reason || null);
    setIsAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setIsAuthModalOpen(false);
    setAuthReason(null);
  };

  const signInWithGoogle = async (): Promise<User | null> => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        await syncUserProfile(result.user);
        setIsAuthModalOpen(false);
        setAuthReason(null);
        return result.user;
      }
      return null;
    } catch (error: any) {
      if (
        error?.code === 'auth/popup-closed-by-user' ||
        error?.code === 'auth/cancelled-popup-request'
      ) {
        // User voluntarily closed or cancelled the popup window. This is normal user behavior.
        return null;
      }
      console.warn('Google Sign-In:', error?.message || error);
      throw error;
    }
  };

  const signInWithApple = async (): Promise<User | null> => {
    try {
      const result = await signInWithPopup(auth, appleProvider);
      if (result.user) {
        await syncUserProfile(result.user);
        setIsAuthModalOpen(false);
        setAuthReason(null);
        return result.user;
      }
      return null;
    } catch (error: any) {
      if (
        error?.code === 'auth/popup-closed-by-user' ||
        error?.code === 'auth/cancelled-popup-request'
      ) {
        // User voluntarily closed or cancelled the popup window.
        return null;
      }
      console.warn('Apple Sign-In:', error?.message || error);
      throw error;
    }
  };

  const signInWithEmail = async (email: string, pass: string): Promise<User | null> => {
    try {
      const result = await signInWithEmailAndPassword(auth, email.trim(), pass);
      if (result.user) {
        await syncUserProfile(result.user);
        setIsAuthModalOpen(false);
        setAuthReason(null);
        return result.user;
      }
      return null;
    } catch (error: any) {
      console.warn('Email Sign-In:', error?.message || error);
      throw error;
    }
  };

  const signUpWithEmail = async (email: string, pass: string, displayName?: string): Promise<User | null> => {
    try {
      const result = await createUserWithEmailAndPassword(auth, email.trim(), pass);
      if (result.user) {
        if (displayName && displayName.trim()) {
          try {
            await updateProfile(result.user, { displayName: displayName.trim() });
          } catch (profileErr) {
            console.warn('Could not update displayName profile:', profileErr);
          }
        }
        await syncUserProfile(result.user, { displayName: displayName?.trim() });
        setIsAuthModalOpen(false);
        setAuthReason(null);
        return result.user;
      }
      return null;
    } catch (error: any) {
      console.warn('Email Sign-Up:', error?.message || error);
      throw error;
    }
  };

  const signOut = async () => {
    try {
      await firebaseSignOut(auth);
    } catch (error: any) {
      console.warn('Sign-Out:', error?.message || error);
    }
  };

  const requireAuth = (action: () => void, toolName?: string): boolean => {
    if (user) {
      action();
      return true;
    }

    const message = toolName
      ? `Para utilizar o ${toolName} com Inteligência Artificial, é obrigatório entrar com sua conta.`
      : 'Esta ferramenta com Inteligência Artificial requer login gratuito.';
    openAuthModal('signin', message);
    return false;
  };

  const getUserQuota = useCallback(
    async (toolId: 'ui-builder' | 'error-explainer'): Promise<UserQuotaResult> => {
      if (!user) {
        return { limit: AI_TOOL_LIMIT, used: 0, remaining: AI_TOOL_LIMIT, resetAt: null };
      }
      try {
        return await getUserAiQuota(user.uid, toolId);
      } catch (err) {
        console.warn('Error reading user quota:', err);
        return { limit: AI_TOOL_LIMIT, used: 0, remaining: AI_TOOL_LIMIT, resetAt: null };
      }
    },
    [user]
  );

  const consumeUserQuota = useCallback(
    async (toolId: 'ui-builder' | 'error-explainer'): Promise<{ allowed: boolean; quota: UserQuotaResult }> => {
      if (!user) {
        return {
          allowed: false,
          quota: { limit: AI_TOOL_LIMIT, used: AI_TOOL_LIMIT, remaining: 0, resetAt: null },
        };
      }
      return await consumeUserAiQuota(user.uid, toolId);
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthModalOpen,
        authModalMode,
        authReason,
        openAuthModal,
        closeAuthModal,
        signInWithGoogle,
        signInWithApple,
        signInWithEmail,
        signUpWithEmail,
        signOut,
        requireAuth,
        getUserQuota,
        consumeUserQuota,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
