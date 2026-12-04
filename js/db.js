// Firestore·로그인 공통 함수
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, doc, getDoc, getDocs, collection, setDoc, writeBatch, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

// ── 로그인 ──
export const login = () => signInWithPopup(auth, new GoogleAuthProvider());
export const logout = () => signOut(auth);
export const onUser = cb => onAuthStateChanged(auth, cb);

// ── 문제 읽기 ──
// 장 목록: chapters 컬렉션 (장 수만큼 읽기)
export async function loadChapters() {
  const snap = await getDocs(collection(db, "chapters"));
  return snap.docs.map(d => d.data()).sort((a, b) => a.no - b.no);
}
// 한 장의 문제: chapters/chN/packs (묶음 수만큼 읽기). 같은 장은 다시 읽지 않음
const cache = {};
export async function loadChapter(no) {
  if (cache[no]) return cache[no];
  const snap = await getDocs(collection(db, "chapters", `ch${no}`, "packs"));
  const items = snap.docs
    .sort((a, b) => a.id.localeCompare(b.id))
    .flatMap(d => d.data().questions);
  return (cache[no] = items);
}

// ── 풀이 기록 (로그인했을 때만) ── users/{uid}/progress/chN = { items: { "c1-0001": {...} } }
export async function loadProgress(uid, no) {
  const s = await getDoc(doc(db, "users", uid, "progress", `ch${no}`));
  return s.exists() ? (s.data().items || {}) : {};
}
export async function saveProgress(uid, no, items) {
  await setDoc(doc(db, "users", uid, "progress", `ch${no}`), { items, updatedAt: serverTimestamp() });
}

// ── 관리자 업로드 (admin.html에서 사용) ──
export async function uploadAll(base, log) {
  const chapters = await (await fetch(`${base}chapters.json`, { cache: "no-store" })).json();
  let writes = 0;
  for (const ch of chapters) {
    const batch = writeBatch(db);
    batch.set(doc(db, "chapters", ch.id), { ...ch, updatedAt: serverTimestamp() });
    for (const pid of ch.packs) {
      const pack = await (await fetch(`${base}${ch.id}_${pid}.json`, { cache: "no-store" })).json();
      batch.set(doc(db, "chapters", ch.id, "packs", pid), pack);
    }
    await batch.commit();
    writes += 1 + ch.packs.length;
    log(`${ch.id} 완료 — 문제 ${ch.total}개, 묶음 ${ch.packs.length}개`);
  }
  return { chapters: chapters.length, writes };
}
