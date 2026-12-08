// Firebase: anonymous sign-in, saving best scores, reading the top 10.
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, collection, query, orderBy, limit, getDocs, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

if (!firebaseConfig.apiKey) throw new Error("Firebase config is empty");

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Resolves with the signed-in anonymous user's uid.
const ready = new Promise((resolve, reject) => {
  const stop = onAuthStateChanged(auth, (user) => {
    if (user) { stop(); resolve(user.uid); }
  });
  signInAnonymously(auth).catch(reject);
});

export async function uid() {
  return ready;
}

// Returns { nickname, best } for this player, or null if they have no saved score yet.
export async function loadMe() {
  const id = await ready;
  const snap = await getDoc(doc(db, "players", id));
  return snap.exists() ? { nickname: snap.data().nickname, best: snap.data().best } : null;
}

// Writes the player's best score (the rules reject lower values).
export async function saveBest(nickname, best) {
  const id = await ready;
  await setDoc(doc(db, "players", id), { nickname, best, updatedAt: serverTimestamp() });
}

// Top 10 players: [{ id, nickname, best }]
export async function loadTop10() {
  await ready;
  const q = query(collection(db, "players"), orderBy("best", "desc"), limit(10));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, nickname: String(d.data().nickname), best: Number(d.data().best) }));
}
