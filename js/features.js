import { db } from "./firebase.js";
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Faner som kan skrus av/på fra admin.html. Standard: av ("kommer snart").
export const FEATURES = [
  ["billedlotto", "Billedlotto"],
  ["puslespill", "Puslespill"],
  ["quiz", "Quiz"],
];

const ref = () => doc(db, "settings", "features");

export async function getFeatures() {
  try {
    const s = await getDoc(ref());
    return s.exists() ? s.data() : {};
  } catch (e) { console.warn(e); return {}; }
}

export const setFeatures = (flags) => setDoc(ref(), flags, { merge: true });
