import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { X, Lock, Mail, User, KeyRound, Eye, EyeOff, Loader2, AlertTriangle } from 'lucide-react';

export const AuthModal: React.FC = () => {
  const {
    isAuthModalOpen, authModalMode, closeAuthModal, signInWithGoogle, signInWithApple,
    signInWithEmail, signUpWithEmail, openAuthModal, emailVerificationPending,
    pendingVerificationEmail, resendVerificationEmail, refreshEmailVerification,
    cancelPendingEmailVerification, appleAuthError, clearAppleAuthError,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [acceptedPrivacyPolicy, setAcceptedPrivacyPolicy] = useState(false);

  if (!isAuthModalOpen) return null;
  const isSignUp = authModalMode === 'signup';

  const resetForm = () => {
    setEmail(''); setPassword(''); setDisplayName('');
    setErrorMessage(null); setInfoMessage(null); setShowPassword(false); setAcceptedPrivacyPolicy(false);
  };
  const handleClose = () => { resetForm(); closeAuthModal(); };

  const formatAppleAuthError = (err: any): string => {
    const code = typeof err?.code === 'string' ? err.code : 'auth/unknown';
    const detail = typeof err?.message === 'string' ? err.message : '';

    switch (code) {
      case 'auth/operation-not-allowed':
        return 'O Firebase recusou o login Apple porque esse provedor não está habilitado no projeto Firebase usado por esta versão do site. Confirme o projeto ativo em Authentication > Sign-in method. Código: ' + code;
      case 'auth/configuration-not-found':
        return 'O Firebase não encontrou uma configuração OAuth válida para Apple. Confira as credenciais Apple (Services ID, Team ID, Key ID e chave privada) no mesmo projeto Firebase utilizado pelo site. Código: ' + code;
      case 'auth/invalid-oauth-client-id':
        return 'O Client ID/Services ID configurado para Apple é inválido ou não corresponde à configuração do Firebase. Código: ' + code;
      case 'auth/invalid-oauth-provider':
        return 'O provedor OAuth Apple foi rejeitado pela configuração atual do Firebase. Código: ' + code;
      case 'auth/unauthorized-domain':
        return 'O domínio que iniciou o login não está autorizado no Firebase Authentication. Código: ' + code;
      case 'auth/popup-blocked':
        return 'O navegador bloqueou a janela de autenticação Apple. Permita pop-ups e tente novamente.';
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return '';
      case 'auth/network-request-failed':
        return 'Falha de rede durante a autenticação Apple. Verifique a conexão e tente novamente. Código: ' + code;
      default:
        return 'Não foi possível concluir o login com Apple. Código: ' + code + (detail ? ' — ' + detail : '');
    }
  };

  const displayedErrorMessage = errorMessage || (appleAuthError ? formatAppleAuthError(appleAuthError) : null);

  const formatAuthError = (err: any): string => {
    switch (err?.code || '') {
      case 'auth/email-already-in-use': return 'Este e-mail já está cadastrado. Alterne para a aba "Entrar".';
      case 'auth/invalid-email': return 'Digite um endereço de e-mail válido.';
      case 'auth/weak-password': return 'A senha precisa ter no mínimo 6 caracteres.';
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential': return 'E-mail ou senha incorretos. Verifique suas credenciais.';
      case 'privacy/not-accepted': return 'Leia e aceite os Termos de Uso e a Política de Privacidade para criar sua conta.';
      case 'auth/email-not-verified': return 'Confirme seu endereço pelo link enviado. Depois, clique em “Já confirmei”.';
      case 'email/verification-not-configured':
  return 'O envio personalizado de confirmação ainda não foi configurado. Tente novamente mais tarde.';
case 'email/verification-send-failed':
  return err?.message || 'Não foi possível enviar a confirmação agora. Tente novamente.';
case 'auth/invalid-session':
  return 'Sua sessão expirou. Entre novamente para solicitar a confirmação.';
      case 'auth/too-many-requests': return 'Muitas tentativas. Aguarde alguns instantes antes de tentar novamente.';
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request': return '';
      case 'auth/popup-blocked': return 'O pop-up de login foi bloqueado pelo navegador. Permita pop-ups para autenticar.';
      case 'auth/unauthorized-domain': return 'Este domínio não está autorizado para autenticação no Firebase. Adicione-o aos domínios autorizados em Authentication > Settings.';
      case 'auth/network-request-failed': return 'Falha na conexão de rede. Verifique sua internet e tente novamente.';
      default: return err?.message || 'Falha ao autenticar. Tente novamente.';
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setErrorMessage(null); setInfoMessage(null);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setErrorMessage('Informe um endereço de e-mail em formato válido.'); return;
    }
    if (!password || password.length < 6) {
      setErrorMessage('A senha deve conter no mínimo 6 caracteres.'); return;
    }
    if (isSignUp && !acceptedPrivacyPolicy) {
      setErrorMessage('Leia e aceite os Termos de Uso e a Política de Privacidade para criar sua conta.'); return;
    }
    setIsLoading('email');
    try {
      if (isSignUp) {
        await signUpWithEmail(email, password, displayName, acceptedPrivacyPolicy);
        setInfoMessage('Enviamos um link de confirmação para seu e-mail. Abra a mensagem e confirme o endereço antes de entrar no TemperDevWorks.');
        setPassword('');
      } else {
        await signInWithEmail(email, password);
        resetForm();
      }
    } catch (err: any) {
      const msg = formatAuthError(err);
      if (msg) setErrorMessage(msg);
    } finally { setIsLoading(null); }
  };

  const handleResend = async () => {
    setIsLoading('resend'); setErrorMessage(null); setInfoMessage(null);
    try {
      await resendVerificationEmail();
      setInfoMessage('E-mail de confirmação enviado. Verifique também a pasta de spam.');
    } catch (err: any) {
      setErrorMessage(err?.code === 'auth/too-many-requests'
        ? 'Aguarde antes de solicitar outro e-mail de confirmação.'
        : (err?.message || 'Não foi possível reenviar o e-mail agora.'));
    } finally { setIsLoading(null); }
  };

  const handleCancelPendingVerification = async () => {
    setIsLoading('cancel'); setErrorMessage(null); setInfoMessage(null);
    try {
      await cancelPendingEmailVerification();
      resetForm();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Não foi possível encerrar essa sessão. Tente novamente.');
    } finally { setIsLoading(null); }
  };

  const handleCheckVerification = async () => {
    setIsLoading('check'); setErrorMessage(null); setInfoMessage(null);
    try {
      const verified = await refreshEmailVerification();
      if (verified) resetForm();
      else setErrorMessage('Ainda não identificamos a confirmação. Abra o link recebido e tente novamente.');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Não foi possível verificar agora. Tente novamente.');
    } finally { setIsLoading(null); }
  };

  const handleGoogleLogin = async () => {
    clearAppleAuthError();
    setIsLoading('google'); setErrorMessage(null);
    try { if (await signInWithGoogle()) resetForm(); }
    catch (err: any) { const msg = formatAuthError(err); if (msg) setErrorMessage(msg); }
    finally { setIsLoading(null); }
  };
  const handleAppleLogin = async () => {
    clearAppleAuthError();
    setIsLoading('apple'); setErrorMessage(null); setInfoMessage(null);
    try { if (await signInWithApple()) resetForm(); }
    catch (err: any) {
      setErrorMessage(formatAppleAuthError(err));
    } finally { setIsLoading(null); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity" onClick={handleClose} />
      <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl border border-line-default bg-surface-card p-6 sm:p-7 shadow-xl z-10">
        <button onClick={handleClose} className="absolute top-4 right-4 rounded-lg p-2 text-neutral-400 hover:text-white hover:bg-surface-raised transition-colors" title="Fechar">
          <X className="w-5 h-5" />
        </button>

        <div className="text-center mb-5">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-surface-raised border border-line-default text-neutral-300 mb-2.5"><Lock className="w-5 h-5" /></div>
          <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight text-white">
            {emailVerificationPending ? 'Confirme seu e-mail' : isSignUp ? 'Criar Conta no TemperDevWorks' : 'Entrar no TemperDevWorks'}
          </h2>
          <p className="mt-1 text-xs text-neutral-400">
            {emailVerificationPending
              ? `Aguardando confirmação de ${pendingVerificationEmail || 'seu endereço de e-mail'}.`
              : isSignUp ? 'Crie sua conta gratuitamente.' : 'Entre na sua conta para continuar.'}
          </p>
        </div>

        {emailVerificationPending ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-line-default bg-surface-raised p-4 text-sm text-neutral-200">
              Para proteger as contas, o acesso por e-mail só é liberado depois que você comprovar que consegue receber mensagens nesse endereço.
            </div>
            {infoMessage && <p className="text-xs text-[#00703a]">{infoMessage}</p>}
            {errorMessage && <p className="text-xs text-red-300">{errorMessage}</p>}
            <button type="button" onClick={handleCheckVerification} disabled={isLoading !== null} className="w-full py-2.5 rounded-xl bg-[#00703a] text-white text-xs font-bold uppercase disabled:opacity-50">
              {isLoading === 'check' ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : 'Já confirmei, verificar agora'}
            </button>
            <button type="button" onClick={handleResend} disabled={isLoading !== null} className="w-full py-2.5 rounded-xl border border-line-default bg-surface-raised text-white text-xs font-bold disabled:opacity-50">
              {isLoading === 'resend' ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : 'Reenviar e-mail de confirmação'}
            </button>
            <button type="button" onClick={handleCancelPendingVerification} disabled={isLoading !== null} className="w-full py-2.5 rounded-xl border border-line-default bg-surface-raised text-xs font-bold text-neutral-200 hover:bg-surface-overlay hover:text-white disabled:opacity-50">
              {isLoading === 'cancel' ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : 'Cancelar e voltar ao login'}
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 p-1 rounded-xl bg-surface-raised border border-line-subtle mb-4">
              <button type="button" onClick={() => { setErrorMessage(null); setInfoMessage(null); openAuthModal('signin'); }} className={`py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${!isSignUp ? 'bg-surface-overlay text-white shadow-sm' : 'text-neutral-400 hover:text-neutral-200'}`}>Entrar</button>
              <button type="button" onClick={() => { setErrorMessage(null); setInfoMessage(null); openAuthModal('signup'); }} className={`py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${isSignUp ? 'bg-surface-overlay text-white shadow-sm' : 'text-neutral-400 hover:text-neutral-200'}`}>Criar Conta</button>
            </div>
            {displayedErrorMessage && <div role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-300 flex items-start gap-2"><AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" /><span>{displayedErrorMessage}</span></div>}
            {infoMessage && <div className="mb-4 rounded-lg border border-[#00703a]/20 bg-[#00703a]/5 p-3 text-xs text-[#00703a]">{infoMessage}</div>}
            <form onSubmit={handleEmailSubmit} className="space-y-3 mb-4">
              {isSignUp && <div><label className="block text-[11px] font-semibold text-neutral-300 mb-1">Nome (opcional)</label><div className="relative"><User className="w-4 h-4 text-neutral-500 absolute left-3 top-2.5" /><input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Seu nome ou apelido" className="w-full pl-9 pr-3 py-2 rounded-lg bg-surface-raised border border-line-default text-white text-xs placeholder-neutral-500 focus:outline-none focus:border-[#00703a]" disabled={isLoading !== null} /></div></div>}
              <div><label className="block text-[11px] font-semibold text-neutral-300 mb-1">E-mail</label><div className="relative"><Mail className="w-4 h-4 text-neutral-500 absolute left-3 top-2.5" /><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="exemplo@email.com" className="w-full pl-9 pr-3 py-2 rounded-lg bg-surface-raised border border-line-default text-white text-xs placeholder-neutral-500 focus:outline-none focus:border-[#00703a]" disabled={isLoading !== null} /></div></div>
              <div><label className="block text-[11px] font-semibold text-neutral-300 mb-1">Senha {isSignUp && <span className="text-neutral-500 font-normal">(mín. 6 caracteres)</span>}</label><div className="relative"><KeyRound className="w-4 h-4 text-neutral-500 absolute left-3 top-2.5" /><input type={showPassword ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" minLength={6} className="w-full pl-9 pr-10 py-2 rounded-lg bg-surface-raised border border-line-default text-white text-xs placeholder-neutral-500 focus:outline-none focus:border-[#00703a]" disabled={isLoading !== null} /><button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-2.5 text-neutral-500 hover:text-neutral-300">{showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button></div></div>
              <>{isSignUp && (
                <label className="flex items-start gap-2.5 rounded-lg border border-white/10 bg-surface-low p-3 text-[11px] leading-relaxed text-neutral-300">
                  <input type="checkbox" checked={acceptedPrivacyPolicy} onChange={(event) => setAcceptedPrivacyPolicy(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#00703a]" />
                  <span>Li e aceito os <a href="/privacidade" target="_blank" rel="noreferrer" className="font-semibold text-[#00703a] underline">Termos de Uso</a> e declaro que estou ciente da <a href="/privacidade" target="_blank" rel="noreferrer" className="font-semibold text-[#00703a] underline">Política de Privacidade</a>.</span>
                </label>
              )}
              <button type="submit" disabled={isLoading !== null || (isSignUp && !acceptedPrivacyPolicy)} className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#00703a] hover:bg-[#00703a] text-white text-xs font-bold uppercase tracking-wider disabled:opacity-50">
                {isLoading === 'email' && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isSignUp ? 'Criar Minha Conta' : 'Entrar com E-mail'}</span>
              </button></>
            </form>
            <div className="relative my-4 text-center"><div className="absolute inset-0 flex items-center"><div className="w-full border-t border-line-subtle" /></div><span className="relative bg-surface-card px-3 text-[10px] uppercase tracking-wider text-neutral-500 font-semibold">Ou acesse com</span></div>
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" onClick={handleGoogleLogin} disabled={isLoading !== null} className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-line-default bg-surface-raised hover:bg-surface-overlay text-white text-xs font-bold disabled:opacity-50">
                {isLoading === 'google' ? <Loader2 className="w-4 h-4 animate-spin" /> : <svg className="w-4 h-4" viewBox="0 0 24 24"><path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.4 9 5 12 5z" /><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.7-.2-2.3H12v4.6h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.9z" /><path fill="#FBBC05" d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.8s.2-2.1.4-2.8L1.9 6.3C.7 8.7 0 10.3 0 12s.7 3.3 1.9 5.7l3.7-2.9z" /><path fill="#00703a" d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2-6.4-4.8L1.9 16.4C3.7 20.4 7.5 23 12 23z" /></svg>}
                Google
              </button>
              <button type="button" onClick={handleAppleLogin} disabled={isLoading !== null} className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-line-default bg-surface-raised hover:bg-surface-overlay text-white text-xs font-bold disabled:opacity-50">
                {isLoading === 'apple' ? <Loader2 className="w-4 h-4 animate-spin" /> : <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.84c.64-.78 1.08-1.87.96-2.96-.93.04-2.06.62-2.73 1.4-.59.68-1.11 1.77-.97 2.83 1.04.08 2.1-.49 2.74-1.27z" /></svg>}
                Apple
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
