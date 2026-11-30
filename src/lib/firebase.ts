import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  onIdTokenChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  verifyPasswordResetCode,
  type Auth,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import firebaseAppletConfig from '../../firebase-applet-config.json';
import type { StudentUser, SubscriptionSnapshot } from '../types/exam.ts';

const envVars = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};

const pickEnv = (key: string, fallback?: string): string => {
  const val = envVars[key];
  return typeof val === 'string' && val.trim() ? val.trim() : (fallback || '');
};

export const FIREBASE_CONFIG = {
  apiKey: pickEnv('VITE_FIREBASE_API_KEY', firebaseAppletConfig.apiKey),
  authDomain: pickEnv('VITE_FIREBASE_AUTH_DOMAIN', firebaseAppletConfig.authDomain),
  projectId: pickEnv('VITE_FIREBASE_PROJECT_ID', firebaseAppletConfig.projectId),
  storageBucket: pickEnv('VITE_FIREBASE_STORAGE_BUCKET', firebaseAppletConfig.storageBucket),
  messagingSenderId: pickEnv('VITE_FIREBASE_MESSAGING_SENDER_ID', firebaseAppletConfig.messagingSenderId),
  appId: pickEnv('VITE_FIREBASE_APP_ID', firebaseAppletConfig.appId),
  measurementId: pickEnv('VITE_FIREBASE_MEASUREMENT_ID', firebaseAppletConfig.measurementId || 'G-2TYVVVRNDM'),
  firestoreDatabaseId: pickEnv('VITE_FIREBASE_DATABASE_ID', firebaseAppletConfig.firestoreDatabaseId),
  oAuthClientId: pickEnv('VITE_GOOGLE_CLIENT_ID', (firebaseAppletConfig as { oAuthClientId?: string }).oAuthClientId),
};

export const firebaseApp: FirebaseApp = getApps().length
  ? getApp()
  : initializeApp({
      apiKey: FIREBASE_CONFIG.apiKey,
      authDomain: FIREBASE_CONFIG.authDomain,
      projectId: FIREBASE_CONFIG.projectId,
      storageBucket: FIREBASE_CONFIG.storageBucket,
      messagingSenderId: FIREBASE_CONFIG.messagingSenderId,
      appId: FIREBASE_CONFIG.appId,
      measurementId: FIREBASE_CONFIG.measurementId,
    });

export const db: Firestore = FIREBASE_CONFIG.firestoreDatabaseId
  ? getFirestore(firebaseApp, FIREBASE_CONFIG.firestoreDatabaseId)
  : getFirestore(firebaseApp);

export const auth: Auth = getAuth(firebaseApp);

let cachedFirebaseIdToken: string | null = null;

export function getCachedFirebaseIdToken(): string | null {
  return cachedFirebaseIdToken;
}

if (typeof window !== 'undefined') {
  void setPersistence(auth, browserLocalPersistence).catch(() => undefined);
  onIdTokenChanged(auth, (user) => {
    if (!user) {
      cachedFirebaseIdToken = null;
      return;
    }
    void user
      .getIdToken()
      .then((tok) => {
        cachedFirebaseIdToken = tok;
      })
      .catch(() => {
        cachedFirebaseIdToken = null;
      });
  });
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<boolean> {
  if (connectionTested) return true;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

void testFirestoreConnection();

export function subscribeFirebaseAuth(cb: (user: FirebaseUser | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function syncFirebaseProfileDocs(user: StudentUser): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser) return;
  const nowIso = new Date().toISOString();
  const safeUid = fbUser.uid;
  const publicPath = `users/${safeUid}/public/profile`;
  const privatePath = `users/${safeUid}/private/info`;

  const displayName = String(user.displayName || user.email?.split('@')[0] || 'Student').slice(0, 120) || 'Student';
  const targetExam = String(user.targetExam || 'SSC & Railway').slice(0, 60);
  const selectedExams = Array.isArray(user.selectedExams)
    ? user.selectedExams.filter((x) => typeof x === 'string').slice(0, 12)
    : [];
  const rawPhoto = typeof user.avatarUrl === 'string' ? user.avatarUrl.trim() : '';
  const safePhotoUrl =
    rawPhoto && rawPhoto.length <= 500 && !rawPhoto.startsWith('data:')
      ? rawPhoto
      : undefined;

  const publicPayload: Record<string, unknown> = {
    uid: safeUid,
    displayName,
    targetExam,
    updatedAt: nowIso,
  };
  if (safePhotoUrl) {
    publicPayload.photoURL = safePhotoUrl;
  }

  try {
    await setDoc(doc(db, 'users', safeUid, 'public', 'profile'), publicPayload, { merge: true });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.WRITE, publicPath);
    }
  }

  try {
    await setDoc(
      doc(db, 'users', safeUid, 'private', 'info'),
      {
        uid: safeUid,
        email: String(user.email || fbUser.email || '').slice(0, 120),
        emailVerified: Boolean(user.emailVerified ?? fbUser.emailVerified),
        selectedExams,
        updatedAt: nowIso,
      },
      { merge: true }
    );
  } catch (error) {
    if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }
  }
}

export async function syncFirebaseSubscriptionDoc(sub: SubscriptionSnapshot): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser) return;
  if (!sub.isPremium && sub.status === 'free' && !sub.planId) return;

  const nowIso = new Date().toISOString();
  const safeUid = fbUser.uid;
  const subPath = `users/${safeUid}/private/subscription`;

  const latestPaid =
    sub.paymentHistory?.find((p) => p.status === 'paid') ||
    sub.recentPayments?.find((p) => p.status === 'paid') ||
    null;
  const latestSubRecord = sub.subscriptionHistory?.[0] || null;
  const amountPaise = Number(latestSubRecord?.amountPaise ?? latestPaid?.amountPaise ?? 0);
  const statusNormalized: 'active' | 'cancelled' | 'expired' | 'free' =
    sub.status === 'active' || sub.status === 'cancelled' || sub.status === 'expired'
      ? sub.status
      : 'free';

  try {
    await setDoc(
      doc(db, 'users', safeUid, 'private', 'subscription'),
      {
        uid: safeUid,
        paymentId: String(latestPaid?.paymentId || latestSubRecord?.paymentId || '').slice(0, 80),
        orderId: String(latestPaid?.orderId || latestSubRecord?.orderId || '').slice(0, 80),
        planId: String(sub.planId || 'free').slice(0, 32),
        planName: String(sub.planName || 'Free Membership').slice(0, 80),
        amountInr: Math.max(0, Math.round(amountPaise / 100)),
        startedAt: String(sub.startedAt || nowIso).slice(0, 64),
        expiresAt: String(sub.expiresAt || nowIso).slice(0, 64),
        status: statusNormalized,
        updatedAt: nowIso,
      },
      { merge: true }
    );
  } catch (error) {
    if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.WRITE, subPath);
    }
  }
}

export async function syncFirebaseSignup(
  email: string,
  password: string,
  user: StudentUser
): Promise<{ synced: boolean; reason?: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) return { synced: false, reason: 'missing_credentials' };
  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    if (user.displayName && cred.user) {
      await updateProfile(cred.user, { displayName: user.displayName.slice(0, 60) }).catch(
        () => undefined
      );
    }
    await syncFirebaseProfileDocs(user).catch(() => undefined);
    return { synced: true };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/email-already-in-use') {
      try {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
        await syncFirebaseProfileDocs(user).catch(() => undefined);
        return { synced: true };
      } catch {
        return { synced: false, reason: code };
      }
    }
    return { synced: false, reason: code || 'firebase_signup_sync_skipped' };
  }
}

export async function syncFirebaseLogin(
  email: string | null | undefined,
  password: string,
  user: StudentUser
): Promise<{ synced: boolean; reason?: string }> {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !password) return { synced: false, reason: 'no_email_for_legacy_user' };
  try {
    await signInWithEmailAndPassword(auth, cleanEmail, password);
    await syncFirebaseProfileDocs(user).catch(() => undefined);
    return { synced: true };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    // Preserve existing legacy SQLite users by provisioning their Firebase Auth record on first verified login
    if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (user.displayName && cred.user) {
          await updateProfile(cred.user, { displayName: user.displayName.slice(0, 60) }).catch(
            () => undefined
          );
        }
        await syncFirebaseProfileDocs(user).catch(() => undefined);
        return { synced: true };
      } catch (createErr: unknown) {
        return {
          synced: false,
          reason: (createErr as { code?: string })?.code || code,
        };
      }
    }
    return { synced: false, reason: code || 'firebase_login_sync_skipped' };
  }
}

export async function waitForInitialFirebaseUser(timeoutMs = 2500): Promise<FirebaseUser | null> {
  if (auth.currentUser) return auth.currentUser;
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      unsub();
      resolve(auth.currentUser);
    }, timeoutMs);
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsub();
      resolve(fbUser);
    });
  });
}

export async function getFreshFirebaseIdToken(): Promise<string | null> {
  try {
    const user = auth.currentUser || (await waitForInitialFirebaseUser(1500));
    if (!user) return null;
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export async function signInWithFirebaseEmailPassword(
  email: string,
  password: string
): Promise<{ idToken: string } | null> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) return null;
  const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
  const idToken = await cred.user.getIdToken();
  return { idToken };
}

export async function consumeFirebaseGoogleRedirect(): Promise<{ idToken: string } | null> {
  try {
    const result = await getRedirectResult(auth);
    if (!result?.user) return null;
    const idToken = await result.user.getIdToken();
    return { idToken };
  } catch (err) {
    console.warn('Google redirect completion notice:', err instanceof Error ? err.message : String(err));
    return null;
  }
}

export async function signInWithFirebaseGoogle(): Promise<
  { idToken: string; redirected?: false } | { redirected: true } | null
> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const isStandalonePWA =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true);

  if (isStandalonePWA) {
    await signInWithRedirect(auth, provider);
    return { redirected: true };
  }

  try {
    const result = await signInWithPopup(auth, provider);
    const idToken = await result.user.getIdToken();
    return { idToken, redirected: false };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, provider);
      return { redirected: true };
    }
    if (code === 'auth/unauthorized-domain' && typeof window !== 'undefined') {
      throw new Error(
        `Domain "${window.location.hostname}" is not yet authorized in Firebase Authentication → Authorized Domains.`
      );
    }
    throw err;
  }
}

export async function signInWithFirebaseGooglePopup(): Promise<{ idToken: string } | null> {
  const res = await signInWithFirebaseGoogle();
  if (!res || res.redirected) return null;
  return { idToken: res.idToken };
}

export async function signOutFirebase(): Promise<void> {
  cachedFirebaseIdToken = null;
  try {
    if (auth.currentUser) {
      await signOut(auth);
    }
  } catch {
    // ignore sign-out error
  }
}

export async function requestFirebasePasswordReset(
  email: string,
  continueUrl?: string
): Promise<{ sent: boolean }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    throw new Error('Please enter a valid email address.');
  }

  const targetContinueUrl =
    continueUrl ||
    (typeof window !== 'undefined' ? window.location.origin : `https://${FIREBASE_CONFIG.authDomain}`);

  try {
    await sendPasswordResetEmail(auth, cleanEmail, {
      url: targetContinueUrl,
      handleCodeInApp: true,
    });
    return { sent: true };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
      // Fallback cleanly to Firebase's default continue URL when the preview origin domain is not yet whitelisted
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        return { sent: true };
      } catch (fallbackErr: unknown) {
        const fallbackCode = (fallbackErr as { code?: string })?.code || '';
        if (fallbackCode === 'auth/user-not-found') {
          return { sent: true };
        }
        throw fallbackErr;
      }
    }
    if (code === 'auth/user-not-found') {
      // Prevent account enumeration: report same success state
      return { sent: true };
    }
    throw err;
  }
}

export async function verifyFirebaseResetCode(oobCode: string): Promise<string> {
  return verifyPasswordResetCode(auth, oobCode);
}

export async function confirmFirebaseNewPassword(
  oobCode: string,
  newPassword: string
): Promise<{ email: string; idToken: string | null }> {
  const accountEmail = await verifyPasswordResetCode(auth, oobCode);
  await confirmPasswordReset(auth, oobCode, newPassword);

  let idToken: string | null = null;
  try {
    const cred = await signInWithEmailAndPassword(auth, accountEmail, newPassword);
    idToken = await cred.user.getIdToken();
  } catch {
    idToken = null;
  } finally {
    await signOutFirebase();
  }

  return { email: accountEmail, idToken };
}
