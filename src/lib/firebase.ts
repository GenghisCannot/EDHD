import { initializeApp, getApps, getApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore'

const firebaseConfig = {
  apiKey: 'AIzaSyBTmxU3MbVapMMCGmkf3SENi3jUfllypVE',
  authDomain: 'edhd-73b6b.firebaseapp.com',
  projectId: 'edhd-73b6b',
  storageBucket: 'edhd-73b6b.firebasestorage.app',
  messagingSenderId: '487972737695',
  appId: '1:487972737695:web:7c60edf12419d7e0da08aa',
}

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    })
  } catch {
    return getFirestore(app)
  }
}

export const db = createFirestoreInstance()
