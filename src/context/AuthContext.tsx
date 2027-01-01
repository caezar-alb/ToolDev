import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  reload,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  auth, googleProvider, appleProvider, syncUserProfile,
  hasAcceptedPrivacyPolicy, recordPrivacyPolicyAcceptance, getAppCheckHeaders,
} from '../lib/firebase';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isAuthModalOpen: boolean;
  authModalMode: 'signin' | 'signup';
  authReason: string | null;
  appleAuthError: { code: string; message: string } | null;
  clearAppleAuthError: () => void;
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
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup'>('signin');
  const [authReason, setAuthReason] = useState<string | null>(null);
  const [appleAuthError, setAppleAuthError] = useState<{ code: string; message: string } | null>(null);
  const [emailVerificationPending, setEmailVerificationPending] = useState(false);
  const [privacyAcceptanceRequired, setPrivacyAcceptanceRequired] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);

  const isPasswordAccount = (candidate: User) =>
    candidate.providerData.some((provider) => provider.providerId === 'password');

  const sendCustomVerificationEmail = async (candidate: User): Promise<void> => {
    const idToken = await candidate.getIdToken(true);
    const response = await fetch('/api/auth/verification-email', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + idToken,
        'Content-Type': 'application/json',
        ...(await getAppCheckHeaders()),
      },
      body: JSON.stringify({}),
    });

    let payload: { code?: string; error?: string } = {};
    try {
      payload = await response.json();
    } catch {
      // The endpoint must return JSON, but retain a safe fallback for proxy errors.
    }

    if (!response.ok) {
      throw Object.assign(
        new Error(payload.error || 'Não foi possível enviar o e-mail de confirmação. Tente novamente.'),
        { code: payload.code || 'email/verification-send-failed' }
      );
    }
  };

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

  // Complete OAuth redirects after the browser returns from the provider.
  // onAuthStateChanged remains the single source of truth for the signed-in user.
  useEffect(() => {
    let active = true;

    void getRedirectResult(auth).then((result) => {
      if (!active || !result?.user) return;
      setAppleAuthError(null);
      setIsAuthModalOpen(false);
      setAuthReason(null);
    }).catch((error: unknown) => {
      if (!active) return;
      const authError = error as { code?: unknown; message?: unknown };
      const code = typeof authError?.code === 'string' ? authError.code : 'auth/unknown';
      const message = typeof authError?.message === 'string'
        ? authError.message
        : 'Não foi possível concluir o retorno da autenticação Apple.';

      console.error('Apple OAuth redirect failed:', { code, message });
      setAppleAuthError({ code, message });
      setAuthModalMode('signin');
      setIsAuthModalOpen(true);
      setAuthReason(null);
    });

    return () => { active = false; };
  }, []);

  const clearAppleAuthError = () => setAppleAuthError(null);

  const openAuthModal = (mode: 'signin' | 'signup' = 'signin', reason?: string) => {
    setAppleAuthError(null);
    setAuthModalMode(mode);
    setAuthReason(reason || null);
    setIsAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setAppleAuthError(null);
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
      if (err?.code === 'auth/popup-blocked') {
        await signInWithRedirect(auth, appleProvider);
        return null;
      }
      throw err;
    }
  };

  const signInWithEmail = async (email: string, pass: string): Promise<User | null> => {
    const result = await signInWithEmailAndPassword(auth, email.trim(), pass);
    await reload(result.user);
    if (!result.user.emailVerified) {
      setUser(null);
      setEmailVerificationPending(true);
      setPendingVerificationEmail(result.user.email);
      await sendCustomVerificationEmail(result.user);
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
    setUser(null);
    setEmailVerificationPending(true);
    setPendingVerificationEmail(result.user.email);
    await sendCustomVerificationEmail(result.user);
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
    await sendCustomVerificationEmail(currentUser);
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

  return (
    <AuthContext.Provider value={{
      user, loading, isAuthModalOpen, authModalMode, authReason,
      appleAuthError, clearAppleAuthError,
      emailVerificationPending, pendingVerificationEmail,
      privacyAcceptanceRequired, acceptPrivacyPolicy,
      openAuthModal, closeAuthModal, signInWithGoogle, signInWithApple,
      signInWithEmail, signUpWithEmail, resendVerificationEmail,
      refreshEmailVerification, cancelPendingEmailVerification,
      signOut, requireAuth,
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
