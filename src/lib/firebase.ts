// src/lib/firebase.ts
import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  connectAuthEmulator
} from 'firebase/auth';
import { browser } from '$app/environment';

// ✅ Read env from SvelteKit's $env/static/public so values exist in SSR too
import {
  PUBLIC_FIREBASE_API_KEY,
  PUBLIC_FIREBASE_AUTH_DOMAIN,
  PUBLIC_FIREBASE_PROJECT_ID,
  PUBLIC_FIREBASE_STORAGE_BUCKET,
  PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  PUBLIC_FIREBASE_APP_ID,
  PUBLIC_USE_EMULATORS
} from '$env/static/public';

// Normalize emulator flag
const USE_EMULATORS =
  String(PUBLIC_USE_EMULATORS ?? '0').toLowerCase() === '1' ||
  String(PUBLIC_USE_EMULATORS ?? '0').toLowerCase() === 'true';

// Build config from env
const firebaseConfig: FirebaseOptions = {
  apiKey: PUBLIC_FIREBASE_API_KEY,
  authDomain: PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: PUBLIC_FIREBASE_APP_ID
};

// 🔒 Validate required fields early -> avoids "invalid-api-key"
function assertConfig(cfg: FirebaseOptions) {
  const missing = Object.entries(cfg)
    .filter(([k, v]) => !v || String(v).trim() === '')
    .map(([k]) => k);
  if (missing.length) {
    // Log the exact missing keys to make fixes obvious
    console.error('[Firebase] Missing env keys:', missing);
    throw new Error(
      '[Firebase] Missing configuration. Check your .env for PUBLIC_FIREBASE_* values.'
    );
  }
}
assertConfig(firebaseConfig);

// Init app once per Vite/SvelteKit process
const app = initializeApp(firebaseConfig);

// Firestore
const db = getFirestore(app);
if (USE_EMULATORS && browser) {
  // Only try localhost from the browser, not during SSR
  connectFirestoreEmulator(db, 'localhost', 8080);
}

// Auth
const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence);
if (USE_EMULATORS && browser) {
  connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
}

export { app, db, auth };


