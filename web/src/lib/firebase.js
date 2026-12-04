import { getApp, getApps, initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
}

export const isFirebaseAuthConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.authDomain &&
  firebaseConfig.projectId &&
  firebaseConfig.appId
)

function getFirebaseAuthInstance() {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig)
  return getAuth(app)
}

export async function signInWithGoogle() {
  if (!isFirebaseAuthConfigured) {
    throw new Error('Firebase web config is missing. Set the VITE_FIREBASE_* values in web/.env.')
  }

  const auth = getFirebaseAuthInstance()
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })

  try {
    const result = await signInWithPopup(auth, provider)
    return await result.user.getIdToken()
  } catch (err) {
    const code = err?.code || ''
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Google sign-in was cancelled. Please try again.')
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Sign-in popup was blocked by your browser. Please allow popups for this site.')
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error('This domain is not authorized in Firebase Console Authentication settings.')
    }
    throw err
  }
}

export async function signOutFirebase() {
  if (!isFirebaseAuthConfigured || !getApps().length) return
  try {
    await signOut(getFirebaseAuthInstance())
  } catch {
    // Non-blocking Firebase client sign-out
  }
}
