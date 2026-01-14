// src/firebase/config.ts
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: "AIzaSyBK27A63NXUTmrU-QohtsHdGbZcLFdGjdQ",
  authDomain: "pura-trip-firebase.firebaseapp.com",
  databaseURL: "https://pura-trip-firebase-default-rtdb.firebaseio.com",
  projectId: "pura-trip-firebase",
  storageBucket: "pura-trip-firebase.firebasestorage.app",
  messagingSenderId: "495005860711",
  appId: "1:495005860711:web:696c81fb3c5ae80ce1e5c2",
  measurementId: "G-EFYFVZLLYP"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);