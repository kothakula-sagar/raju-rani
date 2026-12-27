import { initializeApp } from "firebase/app";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, onAuthStateChanged, signOut as fbSignOut,
  connectAuthEmulator, type User,
} from "firebase/auth";
import { getFirestore, connectFirestoreEmulator, doc, setDoc, serverTimestamp } from "firebase/firestore";
import { useEffect, useState } from "react";
import type { RoleId } from "@rrm/engine";
import type { ChainEvent } from "../game/Table";

export const firebaseConfig = {
  apiKey: "AIzaSyBheR65ReuPuLgsMo5Whgh7gAQnl-SK0Qw",
  authDomain: "raju-rani-police.firebaseapp.com",
  projectId: "raju-rani-police",
  storageBucket: "raju-rani-police.firebasestorage.app",
  messagingSenderId: "336008787649",
  appId: "1:336008787649:web:60d91489774b4375b20640",
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Local testing against the Firebase emulators: open the game with ?emu=1
const EMU = typeof location !== "undefined" && new URLSearchParams(location.search).has("emu");
if (EMU) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}
export const isEmulator = EMU;

export async function signInGoogle(): Promise<void> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    await signInWithPopup(auth, provider);
  } catch (e: unknown) {
    const code = (e as { code?: string }).code ?? "";
    if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
      await signInWithRedirect(auth, provider);
      return;
    }
    throw e;
  }
}

export const signOut = () => fbSignOut(auth);

export function useUser(): { user: User | null; ready: boolean } {
  const [state, setState] = useState<{ user: User | null; ready: boolean }>({ user: auth.currentUser, ready: false });
  useEffect(() => onAuthStateChanged(auth, (u) => {
    setState({ user: u, ready: true });
    if (u) void setDoc(doc(db, "users", u.uid), { name: u.displayName ?? "Player", email: u.email ?? "", photo: u.photoURL ?? "", lastLogin: serverTimestamp() }, { merge: true }).catch(() => {});
  }), []);
  return state;
}

/* ---------- shared types ---------- */

export interface RoomPlayer { uid: string; name: string; photo: string; color: string; }

export interface RoundRec {
  round: number;
  king: string;
  final: Record<string, RoleId>;
  points: Record<string, number>;
  totalsBefore: Record<string, number>;
  totalsAfter: Record<string, number>;
  guesses: { correct: boolean }[];
}

export type Phase = "lobby" | "pick" | "announce" | "chain" | "flash" | "donga" | "roundEnd" | "done";

export interface Room {
  code: string;
  hostUid: string;
  status: "lobby" | "playing" | "finished";
  players: RoomPlayer[];
  playerUids: string[];
  settings: { rounds: number; guessSeconds: number };
  round: number;
  phase: Phase;
  picks: Record<string, string>;
  deadline: number;
  revealed: Record<string, RoleId>;
  finder: string | null;
  target: RoleId | null;
  guessNo: number;
  guessReq: { by: string; accused: string; guessNo: number } | null;
  events: ChainEvent[];
  totals: Record<string, number>;
  history: RoundRec[];
  winners?: string[];
  startedAt?: number;
  createdAt?: { toMillis: () => number };
  lobbyOpenedAt?: { toMillis: () => number };
  seen?: Record<string, { toMillis: () => number } | null>;
}

export interface PrivateDeal {
  round: number;
  cards: RoleId[];
  initial: Record<string, RoleId> | null;
  accused: string[];
}

/* ---------- server clock ----------
   Phones' clocks can be minutes apart, so all timers and the "online" check use
   an estimate of Google's server time: serverNow() = Date.now() + offset. */
let serverOffset = 0;
export const setServerOffset = (ms: number) => { serverOffset = ms; };
export const serverNow = () => Date.now() + serverOffset;

export const PICK_MS = 15000;
export const ANNOUNCE_MS = 5500;     // 2.5 s to see your card, then the 3-second royal announcement
export const FLASH_MS = 2600;
export const NEXT_MS = 4000;
export const ONLINE_WINDOW_MS = 40000;
export const HEARTBEAT_MS = 15000;
