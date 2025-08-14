// src/lib/firebase.ts
import { initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  connectAuthEmulator
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'fake',
  authDomain: 'localhost',
  projectId: 'connection-puzzle'
};

// Initialize
const app = initializeApp(firebaseConfig);

// Firestore
const db = getFirestore(app);
if (import.meta.env.DEV) {
  // Use localhost (not 127.0.0.1) to avoid cross-origin frame issues
  connectFirestoreEmulator(db, 'localhost', 8080);
}

// Auth
const auth = getAuth(app);
// Persist user across reloads
setPersistence(auth, browserLocalPersistence);
if (import.meta.env.DEV) {
  // Use redirect flow while on the emulator to avoid "No matching frame"
  connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
}

export { app, db, auth };

