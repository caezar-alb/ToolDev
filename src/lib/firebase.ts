import { initializeApp } from 'firebase/app';
import {
  getToken as getAppCheckToken,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';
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

// App Check starts only after a reCAPTCHA Enterprise site key is configured in
// Firebase Console and provided as VITE_RECAPTCHA_ENTERPRISE_SITE_KEY (or in
// firebase-applet-config.json). The server enforcement flag remains separate.
const recaptchaEnterpriseSiteKey = String(
  import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY || firebaseConfig.recaptchaSiteKey || ''
).trim();
export const appCheck: AppCheck | null = recaptchaEnterpriseSiteKey
  ? initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(recaptchaEnterpriseSiteKey),
      isTokenAutoRefreshEnabled: true,
    })
  : null;

export async function getAppCheckHeaders(): Promise<Record<string, string>> {
  if (!appCheck) return {};
  const result = await getAppCheckToken(appCheck, false);
  return { 'X-Firebase-AppCheck': result.token };
}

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
