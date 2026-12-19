import {
  addDoc, collection, doc, limit, onSnapshot, orderBy, query, runTransaction,
  serverTimestamp, setDoc, updateDoc, type Timestamp,
} from "firebase/firestore";
import { db } from "./fb";
import type { PairSignal, PairTransport, VoiceMember } from "./voiceMesh";

export const MAX_CHAT = 400;
export type ChatMessage = { id: string; uid: string; text: string; at: number };
const roomCollection = (code: string, path: string) => collection(db, "rooms", code, path);
const voiceRef = (code: string, uid: string) => doc(db, "rooms", code, "voiceMembers", uid);
const signalRef = (code: string, a: string, b: string) => doc(db, "rooms", code, "voicePeers", a, "peers", b);
const millis = (at: unknown) => (at as Timestamp | null)?.toMillis?.() ?? 0;

export const watchChat = (code: string, since: number, next: (messages: ChatMessage[]) => void, error: () => void) =>
  onSnapshot(query(roomCollection(code, "chat"), orderBy("at", "desc"), limit(80)), snap => {
    const messages = snap.docs.map(d => {
      const v = d.data({ serverTimestamps: "estimate" });
      return { id: d.id, uid: String(v.uid), text: String(v.text), at: millis(v.at) };
    }).filter(m => m.at >= since).reverse();
    next(messages);
  }, error);

export async function sendChat(code: string, uid: string, text: string) {
  const clean = text.trim();
  if (!clean || clean.length > MAX_CHAT) throw new Error("Invalid message");
  await addDoc(roomCollection(code, "chat"), { uid, text: clean, at: serverTimestamp() });
}

export const watchVoice = (code: string, next: (members: VoiceMember[]) => void, error: () => void) =>
  onSnapshot(roomCollection(code, "voiceMembers"), snap => {
    next(snap.docs.map(d => {
      const v = d.data({ serverTimestamps: "estimate" });
      return { uid: d.id, session: String(v.session), muted: v.muted !== false, seen: millis(v.seen) };
    }));
  }, error);

export async function joinVoice(code: string, member: VoiceMember) {
  await setDoc(voiceRef(code, member.uid), { session: member.session, muted: member.muted, seen: serverTimestamp() });
}
export async function beatVoice(code: string, member: VoiceMember) {
  // A tab that was superseded by another session must not take ownership back.
  await runTransaction(db, async tx => {
    const ref = voiceRef(code, member.uid), snap = await tx.get(ref);
    if (!snap.exists() || snap.data().session !== member.session) throw new Error("Voice session replaced");
    tx.update(ref, { muted: member.muted, seen: serverTimestamp() });
  });
}
export async function leaveVoice(code: string, member: VoiceMember) {
  await runTransaction(db, async tx => {
    const ref = voiceRef(code, member.uid), snap = await tx.get(ref);
    if (snap.exists() && snap.data().session === member.session) tx.delete(ref);
  });
}
export const pairTransport = (code: string): PairTransport => ({
  watch: (a, b, next, error) => onSnapshot(signalRef(code, a, b), s => next(s.exists() ? s.data() as PairSignal : null), error),
  offer: (a, b, signal) => setDoc(signalRef(code, a, b), { ...signal, at: serverTimestamp() }),
  answer: (a, b, signal) => runTransaction(db, async tx => {
    const ref = signalRef(code, a, b), snap = await tx.get(ref);
    const v = snap.data() as PairSignal | undefined;
    if (v?.aSession !== signal.aSession || v?.bSession !== signal.bSession || v.offer !== signal.offer) return;
    tx.update(ref, { answer: signal.answer, at: serverTimestamp() });
  }),
  clear: (a, b, aSession, bSession) => runTransaction(db, async tx => {
    const ref = signalRef(code, a, b), snap = await tx.get(ref);
    const v = snap.data() as PairSignal | undefined;
    if (v?.aSession === aSession && v?.bSession === bSession) tx.delete(ref);
  }),
});
