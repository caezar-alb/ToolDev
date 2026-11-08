import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  reload,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  auth, googleProvider, appleProvider, syncUserProfile, getUserAiQuota,
  hasAcceptedPrivacyPolicy, recordPrivacyPolicyAcceptance,
  consumeUserAiQuota, AI_TOOL_LIMIT, type UserQuotaResult,
} from '../lib/firebase';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isAuthModalOpen: boolean;
  authModalMode: 'signin' | 'signup';
  authReason: string | null;
  emailVerificationPending: boolean;
  privacyAcceptanceRequired: boolean;
  acceptPrivacyPolicy: () => Promise<void>;
  pendingVerificationEmail: string | null;
  openAuthModal: (mode?: 'signin' | 'signup', reason?: string) => void;
  closeAuthModal: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signInWithApple: () => Promise<User | null>;
  signInWithEmail: (email: string, pass: string) => Promise<User | null>;
  signUpWithEmail: (email: string, pass: string, displayName: string | undefined, acceptedPrivacyPolicy: boolean) => Promise<User | null>;
  resendVerificationEmail: () => Promise<void>;
  refreshEmailVerification: () => Promise<boolean>;
  cancelPendingEmailVerification: () => Promise<void>;
  signOut: () => Promise<void>;
  requireAuth: (action: () => void, toolName?: string) => boolean;
  getUserQuota: (toolId: 'ui-builder' | 'error-explainer') => Promise<UserQuotaResult>;
  consumeUserQuota: (toolId: 'ui-builder' | 'error-explainer') => Promise<{ allowed: boolean; quota: UserQuotaResult }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup'>('signin');
  const [authReason, setAuthReason] = useState<string | null>(null);
  const [emailVerificationPending, setEmailVerificationPending] = useState(false);
  const [privacyAcceptanceRequired, setPrivacyAcceptanceRequired] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);

  const isPasswordAccount = (candidate: User) =>
    candidate.providerData.some((provider) => provider.providerId === 'password');

  const refreshPrivacyAcceptance = async (candidate: User) => {
    await syncUserProfile(candidate);
    try {
      setPrivacyAcceptanceRequired(!(await hasAcceptedPrivacyPolicy(candidate.uid)));
    } catch (error) {
      // Fail closed: when acceptance cannot be read, ask the signed-in user to
      // acknowledge the current policy before using account-backed features.
      console.warn('Could not verify privacy policy acceptance:', error);
      setPrivacyAcceptanceRequired(true);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setLoading(true);
      if (currentUser && isPasswordAccount(currentUser)) {
        try { await reload(currentUser); } catch { /* Server-side token validation remains authoritative. */ }
        if (!currentUser.emailVerified) {
          setUser(null);
          setPrivacyAcceptanceRequired(false);
          setEmailVerificationPending(true);
          setPendingVerificationEmail(currentUser.email);
          setLoading(false);
          return;
        }
      }

      setEmailVerificationPending(false);
      setPendingVerificationEmail(null);
      setUser(currentUser);
      if (currentUser) {
        await refreshPrivacyAcceptance(currentUser);
      } else {
        setPrivacyAcceptanceRequired(false);
      }
      setLoading(false);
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
      if (!result.user) return null;
      setPrivacyAcceptanceRequired(true);
      setUser(result.user);
      await refreshPrivacyAcceptance(result.user);
      setEmailVerificationPending(false);
      setPendingVerificationEmail(null);
      setIsAuthModalOpen(false);
      setAuthReason(null);
      return result.user;
    } catch (err: any) {
      if (
        err?.code === 'auth/popup-closed-by-user' ||
        err?.code === 'auth/cancelled-popup-request'
      ) {
        return null;
      }
      throw err;
    }
  };

  const signInWithApple = async (): Promise<User | null> => {
    try {
      const result = await signInWithPopup(auth, appleProvider);
      if (!result.user) return null;
      setPrivacyAcceptanceRequired(true);
      setUser(result.user);
      await refreshPrivacyAcceptance(result.user);
      setEmailVerificationPending(false);
      setPendingVerificationEmail(null);
      setIsAuthModalOpen(false);
      setAuthReason(null);
      return result.user;
    } catch (err: any) {
      if (
        err?.code === 'auth/popup-closed-by-user' ||
        err?.code === 'auth/cancelled-popup-request'
      ) {
        return null;
      }
      throw err;
    }
  };

  const signInWithEmail = async (email: string, pass: string): Promise<User | null> => {
    const result = await signInWithEmailAndPassword(auth, email.trim(), pass);
    await reload(result.user);
    if (!result.user.emailVerified) {
      await sendEmailVerification(result.user);
      setUser(null);
      setEmailVerificationPending(true);
      setPendingVerificationEmail(result.user.email);
      throw Object.assign(new Error('Confirme seu e-mail pelo link enviado antes de entrar.'), { code: 'auth/email-not-verified' });
    }
    setPrivacyAcceptanceRequired(true);
    setUser(result.user);
    await refreshPrivacyAcceptance(result.user);
    setEmailVerificationPending(false);
    setPendingVerificationEmail(null);
    setIsAuthModalOpen(false);
    setAuthReason(null);
    return result.user;
  };

  const signUpWithEmail = async (email: string, pass: string, displayName: string | undefined, acceptedPrivacyPolicy: boolean): Promise<User | null> => {
    if (!acceptedPrivacyPolicy) {
      throw Object.assign(new Error('Você precisa aceitar os Termos de Uso e confirmar que leu a Política de Privacidade.'), { code: 'privacy/not-accepted' });
    }
    const result = await createUserWithEmailAndPassword(auth, email.trim(), pass);
    if (displayName?.trim()) {
      try { await updateProfile(result.user, { displayName: displayName.trim() }); }
      catch (profileErr) { console.warn('Could not update displayName profile:', profileErr); }
    }
    // Record the explicit checkbox acceptance even before e-mail verification.
    // If Firestore is temporarily unavailable, the post-login gate will request
    // the same acceptance after the account is verified.
    try { await recordPrivacyPolicyAcceptance(result.user.uid); }
    catch (error) { console.warn('Privacy acceptance will be requested after verification:', error); }
    await sendEmailVerification(result.user);
    setUser(null);
    setEmailVerificationPending(true);
    setPendingVerificationEmail(result.user.email);
    return result.user;
  };

  const resendVerificationEmail = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser || !isPasswordAccount(currentUser)) {
      throw new Error('Entre novamente com o e-mail e a senha para reenviar a confirmação.');
    }
    await reload(currentUser);
    if (currentUser.emailVerified) {
      await currentUser.getIdToken(true);
      setEmailVerificationPending(false);
      setPendingVerificationEmail(null);
      setPrivacyAcceptanceRequired(true);
      setUser(currentUser);
      await refreshPrivacyAcceptance(currentUser);
      return;
    }
    await sendEmailVerification(currentUser);
  };

  const refreshEmailVerification = async (): Promise<boolean> => {
    const currentUser = auth.currentUser;
    if (!currentUser) return false;
    await reload(currentUser);
    if (!currentUser.emailVerified) return false;
    await currentUser.getIdToken(true);
    setEmailVerificationPending(false);
    setPendingVerificationEmail(null);
    setPrivacyAcceptanceRequired(true);
    setUser(currentUser);
    await refreshPrivacyAcceptance(currentUser);
    setIsAuthModalOpen(false);
    setAuthReason(null);
    return true;
  };

  const cancelPendingEmailVerification = async () => {
    // Termina a sessão não verificada para permitir que a pessoa escolha outra conta.
    await firebaseSignOut(auth);
    setUser(null);
    setEmailVerificationPending(false);
    setPendingVerificationEmail(null);
    setAuthModalMode('signin');
    setAuthReason(null);
    setIsAuthModalOpen(true);
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
    setUser(null);
    setEmailVerificationPending(false);
    setPendingVerificationEmail(null);
    setPrivacyAcceptanceRequired(false);
  };

  const acceptPrivacyPolicy = async () => {
    if (!user) throw new Error('Entre na sua conta para registrar o aceite.');
    await recordPrivacyPolicyAcceptance(user.uid);
    setPrivacyAcceptanceRequired(false);
  };

  const requireAuth = (action: () => void, toolName?: string): boolean => {
    if (user) { action(); return true; }
    const message = toolName
      ? `Para utilizar o ${toolName} com Inteligência Artificial, é obrigatório entrar com sua conta.`
      : 'Esta ferramenta com Inteligência Artificial requer login gratuito.';
    openAuthModal('signin', message);
    return false;
  };

  const getUserQuota = useCallback(async (toolId: 'ui-builder' | 'error-explainer'): Promise<UserQuotaResult> => {
    if (!user) return { limit: AI_TOOL_LIMIT, used: 0, remaining: AI_TOOL_LIMIT, resetAt: null };
    try { return await getUserAiQuota(user.uid, toolId); }
    catch (err) {
      console.warn('Error reading user quota:', err);
      return { limit: AI_TOOL_LIMIT, used: 0, remaining: AI_TOOL_LIMIT, resetAt: null };
    }
  }, [user]);

  const consumeUserQuota = useCallback(async (toolId: 'ui-builder' | 'error-explainer') => {
    if (!user) return { allowed: false, quota: { limit: AI_TOOL_LIMIT, used: AI_TOOL_LIMIT, remaining: 0, resetAt: null } };
    return await consumeUserAiQuota(user.uid, toolId);
  }, [user]);

  return (
    <AuthContext.Provider value={{
      user, loading, isAuthModalOpen, authModalMode, authReason,
      emailVerificationPending, pendingVerificationEmail,
      privacyAcceptanceRequired, acceptPrivacyPolicy,
      openAuthModal, closeAuthModal, signInWithGoogle, signInWithApple,
      signInWithEmail, signUpWithEmail, resendVerificationEmail,
      refreshEmailVerification, cancelPendingEmailVerification,
      signOut, requireAuth, getUserQuota, consumeUserQuota,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
