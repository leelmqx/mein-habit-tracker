import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  persistentSingleTabManager,
  type Firestore,
} from 'firebase/firestore';

const firebaseApiKey = (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined)?.trim() ?? '';

export const isFirebaseConfigured = firebaseApiKey.length > 0;

export const firebaseConfig = {
  apiKey: firebaseApiKey,
  authDomain: 'mein-habit-tracker.firebaseapp.com',
  projectId: 'mein-habit-tracker',
  storageBucket: 'mein-habit-tracker.firebasestorage.app',
  messagingSenderId: '917476966984',
  appId: '1:917476966984:web:f397fe8c3e08cc2cff0e7d',
};

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

function createFirestoreWithOfflinePersistence(app: FirebaseApp): Firestore {
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    try {
      return initializeFirestore(app, {
        localCache: persistentLocalCache({
          tabManager: persistentSingleTabManager({}),
        }),
      });
    } catch {
      return getFirestore(app);
    }
  }
}

if (isFirebaseConfigured) {
  appInstance = initializeApp(firebaseConfig);
  authInstance = getAuth(appInstance);
  void setPersistence(authInstance, browserLocalPersistence).catch(() => {
    // Fallback to default persistence if browser storage is restricted
  });
  dbInstance = createFirestoreWithOfflinePersistence(appInstance);
}

export const firebaseApp = appInstance;
export const auth = authInstance;
export const db = dbInstance;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
