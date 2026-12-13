import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile, signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, onSnapshot, runTransaction, writeBatch,
  collection, addDoc, query, orderBy, limit, getDocs, serverTimestamp, increment
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

/* ---------- game constants ---------- */
const ROLES = {
  raju:   { name: "Raju",   emoji: "👑", pts: 1000 },
  rani:   { name: "Rani",   emoji: "👸", pts: 900 },
  mantri: { name: "Mantri", emoji: "🎩", pts: 800 },
  police: { name: "Police", emoji: "👮", pts: 100 },
  chor:   { name: "Chor",   emoji: "🦹", pts: 0 }
};
const ROLE_SETS = {
  4: ["raju", "rani", "police", "chor"],
  5: ["raju", "rani", "mantri", "police", "chor"]
};

/* ---------- state ---------- */
let me = null;            // firebase user
let code = null;          // current room code
let room = null;          // current room data
let myHand = null;        // {round, role}
let rounds = [];          // round records
let unsubs = [];
let hostBusy = false;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const roomRef = c => doc(db, "rooms", c);
const nameOf = uid => (room?.players.find(p => p.uid === uid)?.name) || "?";
const inviteLink = c => `${location.origin}${location.pathname}?room=${c}`;

function show(id) {
  ["scrAuth", "scrHome", "scrLobby", "scrGame", "scrEnd"].forEach(s => $(s).classList.toggle("hidden", s !== id));
}

/* ---------- auth ---------- */
$("googleBtn").onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).catch(e => $("authErr").textContent = niceErr(e));
$("emailLoginBtn").onclick = () =>
  signInWithEmailAndPassword(auth, $("authEmail").value.trim(), $("authPass").value).catch(e => $("authErr").textContent = niceErr(e));
$("emailSignupBtn").onclick = async () => {
  const name = $("authName").value.trim();
  if (!name) { $("authErr").textContent = "Please type your name to create an account."; return; }
  try {
    const cred = await createUserWithEmailAndPassword(auth, $("authEmail").value.trim(), $("authPass").value);
    await updateProfile(cred.user, { displayName: name });
    await saveProfile(cred.user);
    $("meName").textContent = name;
  } catch (e) { $("authErr").textContent = niceErr(e); }
};
$("signOutBtn").onclick = () => { leaveListeners(); signOut(auth); };

function niceErr(e) {
  const m = e?.code || e?.message || String(e);
  if (m.includes("invalid-credential") || m.includes("wrong-password")) return "Wrong email or password.";
  if (m.includes("email-already-in-use")) return "That email already has an account — use Sign in.";
  if (m.includes("weak-password")) return "Password must be at least 6 characters.";
  if (m.includes("popup-closed")) return "Sign-in window was closed.";
  if (m.includes("unauthorized-domain")) return "This website address isn't allowed yet — add it in Firebase → Authentication → Settings → Authorized domains.";
  return m;
}

async function saveProfile(u) {
  await setDoc(doc(db, "users", u.uid), {
    name: u.displayName || u.email.split("@")[0],
    email: u.email || "",
    photo: u.photoURL || "",
    lastLogin: serverTimestamp()
  }, { merge: true });
}

onAuthStateChanged(auth, async u => {
  me = u;
  if (!u) { $("meBox").classList.add("hidden"); show("scrAuth"); return; }
  $("meBox").classList.remove("hidden");
  $("meName").textContent = u.displayName || u.email;
  $("meImg").src = u.photoURL || "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>";
  await saveProfile(u);
  // join from invite link ?room=CODE
  const linkCode = new URLSearchParams(location.search).get("room");
  if (linkCode) {
    history.replaceState(null, "", location.pathname);
    return joinRoom(linkCode.toUpperCase());
  }
  goHome();
});

const myName = () => me.displayName || me.email.split("@")[0];

/* ---------- home ---------- */
async function goHome() {
  leaveListeners();
  code = null; room = null;
  show("scrHome");
  $("homeErr").textContent = "";
  // record + history
  const u = await getDoc(doc(db, "users", me.uid));
  const d = u.data() || {};
  $("stGames").textContent = d.gamesPlayed || 0;
  $("stWins").textContent = d.wins || 0;
  $("stPoints").textContent = d.totalPoints || 0;
  const games = await getDocs(query(collection(db, "users", me.uid, "games"), orderBy("at", "desc"), limit(20)));
  if (games.empty) $("historyBox").innerHTML = `<p style="color:var(--muted)">No games yet — create a room and invite friends!</p>`;
  else {
    let h = "<table><tr><th>Date</th><th>Room</th><th>Players</th><th>My points</th><th>Rank</th><th>Winner</th></tr>";
    games.forEach(g => {
      const x = g.data();
      const dt = x.at?.toDate ? x.at.toDate().toLocaleDateString() : "";
      h += `<tr><td>${dt}</td><td>${esc(g.id)}</td><td>${x.players}</td><td>${x.points}</td><td>${x.rank === 1 ? "🥇" : "#" + x.rank}</td><td>${esc(x.winner)}</td></tr>`;
    });
    $("historyBox").innerHTML = h + "</table>";
  }
  // rejoin an unfinished room
  const last = localStorage.getItem("rrmp_room");
  $("rejoinBox").classList.add("hidden");
  if (last) {
    const r = await getDoc(roomRef(last)).catch(() => null);
    if (r?.exists() && r.data().status !== "finished" && r.data().playerUids.includes(me.uid)) {
      $("rejoinBtn").textContent = `↩ Go back to room ${last}`;
      $("rejoinBtn").onclick = () => enterRoom(last);
      $("rejoinBox").classList.remove("hidden");
    }
  }
}

$("createBtn").onclick = createRoom;
$("joinBtn").onclick = () => joinRoom($("joinCode").value.trim().toUpperCase());
$("homeBtn").onclick = goHome;

function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

async function createRoom() {
  let c, exists = true;
  while (exists) { c = makeCode(); exists = (await getDoc(roomRef(c))).exists(); }
  await setDoc(roomRef(c), {
    code: c, hostUid: me.uid, hostName: myName(),
    status: "lobby", createdAt: serverTimestamp(),
    players: [{ uid: me.uid, name: myName(), photo: me.photoURL || "" }],
    playerUids: [me.uid],
    numRounds: 10, round: 0, phase: "lobby",
    picks: {}, scores: {}, rajuUid: null, policeUid: null, guessUid: null, lastResult: null
  });
  enterRoom(c);
}

async function joinRoom(c) {
  $("homeErr").textContent = "";
  if (!/^[A-Z0-9]{6}$/.test(c)) { show("scrHome"); $("homeErr").textContent = "Room codes have 6 letters/numbers."; return; }
  try {
    await runTransaction(db, async tx => {
      const s = await tx.get(roomRef(c));
      if (!s.exists()) throw new Error("No room with that code.");
      const r = s.data();
      if (r.playerUids.includes(me.uid)) return;               // already in
      if (r.status !== "lobby") throw new Error("That game has already started.");
      if (r.players.length >= 5) throw new Error("That room is full (5 players).");
      tx.update(roomRef(c), {
        players: [...r.players, { uid: me.uid, name: myName(), photo: me.photoURL || "" }],
        playerUids: [...r.playerUids, me.uid]
      });
    });
    enterRoom(c);
  } catch (e) { goHome().then(() => $("homeErr").textContent = e.message); }
}

/* ---------- room listeners ---------- */
function leaveListeners() { unsubs.forEach(u => u()); unsubs = []; }

function enterRoom(c) {
  leaveListeners();
  code = c; myHand = null; rounds = [];
  localStorage.setItem("rrmp_room", c);
  unsubs.push(onSnapshot(roomRef(c), s => {
    if (!s.exists()) { goHome(); return; }
    room = s.data();
    if (!room.playerUids.includes(me.uid)) { goHome(); return; }
    render();
    hostDuties();
  }));
  unsubs.push(onSnapshot(doc(db, "rooms", c, "hands", me.uid), s => { myHand = s.exists() ? s.data() : null; if (room) render(); }));
  unsubs.push(onSnapshot(query(collection(db, "rooms", c, "rounds"), orderBy("round")), s => {
    rounds = s.docs.map(d => d.data()); if (room) render();
  }));
}

function render() {
  if (room.status === "lobby") return renderLobby();
  if (room.status === "finished") return renderEnd();
  renderGame();
}

/* ---------- lobby ---------- */
function renderLobby() {
  show("scrLobby");
  const isHost = room.hostUid === me.uid;
  $("lobbyCode").textContent = code;
  $("pCount").textContent = room.players.length;
  $("lobbyPlayers").innerHTML = room.players.map(p =>
    `<li>${p.photo ? `<img src="${esc(p.photo)}" alt="">` : "🙂"} ${esc(p.name)} ${p.uid === room.hostUid ? '<span class="tag">HOST</span>' : ""} ${p.uid === me.uid ? '<span style="color:var(--muted)">(you)</span>' : ""}</li>`
  ).join("");
  $("hostControls").classList.toggle("hidden", !isHost);
  $("startBtn").classList.toggle("hidden", !isHost);
  const n = room.players.length;
  $("startBtn").disabled = !(n === 4 || n === 5);
  $("lobbyNote").textContent = n < 4 ? `Need ${4 - n} more player${4 - n > 1 ? "s" : ""} to start (4 or 5 players).`
    : isHost ? "Ready! Press Start when everyone is in." : "Waiting for the host to start…";
}

$("copyLinkBtn").onclick = async () => {
  await navigator.clipboard.writeText(inviteLink(code));
  $("inviteMsg").textContent = "Invite link copied!";
};
$("waBtn").onclick = () => {
  const t = `Come play Raju Rani Mantri Police with me! Room code: ${code}\n${inviteLink(code)}`;
  window.open("https://wa.me/?text=" + encodeURIComponent(t), "_blank");
};
$("inviteBtn").onclick = async () => {
  const to = $("inviteEmail").value.trim();
  if (!/^\S+@\S+\.\S+$/.test(to)) { $("inviteMsg").textContent = "Please type a valid email."; return; }
  const link = inviteLink(code);
  const subject = `${myName()} invited you to Raju Rani Mantri Police`;
  // 1) record the invite
  await addDoc(collection(db, "invites"), { roomCode: code, fromUid: me.uid, fromName: myName(), to, at: serverTimestamp() });
  // 2) queue the email (sent automatically by the Firebase "Trigger Email" extension)
  await addDoc(collection(db, "mail"), {
    to,
    message: {
      subject,
      html: `<p>${esc(myName())} wants to play <b>Raju Rani Mantri Police</b> with you!</p>
             <p>Room code: <b style="font-size:20px;letter-spacing:3px">${code}</b></p>
             <p><a href="${link}">Click here to join the game</a></p>`
    }
  });
  $("inviteMsg").innerHTML = `Invite sent to ${esc(to)}. Not arriving? <a style="color:var(--gold)" href="mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`Join my game! Room code: ${code}\n${link}`)}">Send from your email app</a>`;
  $("inviteEmail").value = "";
};

$("leaveBtn").onclick = async () => {
  const c = code;
  await runTransaction(db, async tx => {
    const s = await tx.get(roomRef(c)); if (!s.exists()) return;
    const r = s.data();
    const players = r.players.filter(p => p.uid !== me.uid);
    if (!players.length) { tx.delete(roomRef(c)); return; }
    tx.update(roomRef(c), {
      players, playerUids: players.map(p => p.uid),
      hostUid: r.hostUid === me.uid ? players[0].uid : r.hostUid   // pass host on
    });
  });
  localStorage.removeItem("rrmp_room");
  goHome();
};

$("startBtn").onclick = async () => {
  const n = room.players.length;
  if (n !== 4 && n !== 5) return;
  const scores = {}; room.playerUids.forEach(u => scores[u] = 0);
  await updateDoc(roomRef(code), { status: "playing", numRounds: +$("roundsSel").value, scores, startedAt: serverTimestamp() });
  await newDeal(1);
};

/* ---------- host-only logic (dealer) ---------- */
async function newDeal(r) {
  const chitRoles = shuffle([...ROLE_SETS[room.players.length]]);
  await setDoc(doc(db, "rooms", code, "private", "deal"), { round: r, chitRoles });
  await updateDoc(roomRef(code), { round: r, phase: "pick", picks: {}, rajuUid: null, policeUid: null, guessUid: null, lastResult: null });
}

async function hostDuties() {
  if (room.hostUid !== me.uid || room.status !== "playing" || hostBusy) return;
  const n = room.players.length;
  try {
    if (room.phase === "pick" && Object.keys(room.picks || {}).length === n) {
      hostBusy = true;
      const deal = (await getDoc(doc(db, "rooms", code, "private", "deal"))).data();
      const b = writeBatch(db);
      let rajuUid, policeUid;
      for (const [idx, uid] of Object.entries(room.picks)) {
        const role = deal.chitRoles[+idx];
        b.set(doc(db, "rooms", code, "hands", uid), { round: room.round, role });
        if (role === "raju") rajuUid = uid;
        if (role === "police") policeUid = uid;
      }
      b.update(roomRef(code), { phase: "guess", rajuUid, policeUid });
      await b.commit();
    } else if (room.phase === "judging") {
      hostBusy = true;
      const deal = (await getDoc(doc(db, "rooms", code, "private", "deal"))).data();
      const roles = {};
      for (const [idx, uid] of Object.entries(room.picks)) roles[uid] = deal.chitRoles[+idx];
      const chorUid = Object.keys(roles).find(u => roles[u] === "chor");
      const correct = room.guessUid === chorUid;
      const gains = {};
      for (const u in roles) gains[u] = ROLES[roles[u]].pts;
      if (!correct) { gains[room.policeUid] = 0; gains[chorUid] = 100; }
      const b = writeBatch(db);
      b.set(doc(db, "rooms", code, "rounds", String(room.round)), {
        round: room.round, roles, gains, correct, policeUid: room.policeUid, chorUid, guessUid: room.guessUid, at: serverTimestamp()
      });
      const upd = { phase: "result", lastResult: { roles, gains, correct, chorUid } };
      for (const u in gains) upd[`scores.${u}`] = increment(gains[u]);
      b.update(roomRef(code), upd);
      await b.commit();
    }
  } catch (e) { console.error(e); }
  finally { hostBusy = false; }
}

async function hostNext() {
  if (room.round >= room.numRounds) {
    const s = room.scores; const top = Math.max(...Object.values(s));
    await updateDoc(roomRef(code), { status: "finished", phase: "done", winnerUids: Object.keys(s).filter(u => s[u] === top), finishedAt: serverTimestamp() });
  } else await newDeal(room.round + 1);
}

/* ---------- player actions ---------- */
async function pickChit(idx) {
  await runTransaction(db, async tx => {
    const s = await tx.get(roomRef(code)); const r = s.data();
    if (r.phase !== "pick") return;
    const picks = r.picks || {};
    if (picks[idx] || Object.values(picks).includes(me.uid)) return;
    tx.update(roomRef(code), { [`picks.${idx}`]: me.uid });
  });
}

async function guess(uid) {
  if (room.phase !== "guess" || room.policeUid !== me.uid) return;
  await updateDoc(roomRef(code), { guessUid: uid, phase: "judging" });
}

/* ---------- game screen ---------- */
function renderGame() {
  show("scrGame");
  $("roundLbl").textContent = `Round ${room.round} / ${room.numRounds}`;
  $("gameCode").textContent = code;
  const n = room.players.length;
  const picks = room.picks || {};
  const pickedCount = Object.keys(picks).length;
  const iPicked = Object.values(picks).includes(me.uid);
  const handOk = myHand && myHand.round === room.round;
  const res = room.phase === "result" ? room.lastResult : null;

  // message
  let msg = "";
  if (room.phase === "pick") msg = iPicked ? `Waiting for others to pick… (${pickedCount}/${n})` : `Chits are shuffled! <b>Tap one</b> to pick yours.`;
  else if (room.phase === "guess") {
    const raju = room.rajuUid === me.uid ? "You are" : `<b>${esc(nameOf(room.rajuUid))}</b> is`;
    msg = `👑 ${raju} Raju! "Police, Chor ko pakdo!"<br>`;
    msg += room.policeUid === me.uid ? `👮 You are the <b>Police</b> — tap who you think is the <b>Chor</b>.`
      : `👮 <b>${esc(nameOf(room.policeUid))}</b> is the Police and is thinking… 🤔`;
  } else if (room.phase === "judging") msg = "Opening the chits… 🥁";
  else if (res) {
    const pn = room.policeUid === me.uid ? "You" : esc(nameOf(room.policeUid));
    const cn = res.chorUid === me.uid ? "you" : esc(nameOf(res.chorUid));
    msg = res.correct ? `✅ ${pn} caught the Chor — it was <b>${cn}</b>! Police keeps 100.`
      : `❌ Wrong! ${pn} accused ${room.guessUid === me.uid ? "you" : esc(nameOf(room.guessUid))}, but the Chor was <b>${cn}</b>. Points swap — Chor gets 100!`;
  }
  $("msg").innerHTML = msg;

  // my card
  $("myCardBox").innerHTML = handOk && room.phase !== "pick"
    ? `<div class="mycard"><div class="e">${ROLES[myHand.role].emoji}</div><div class="n">${ROLES[myHand.role].name}</div><div class="p">Your chit · ${ROLES[myHand.role].pts} pts</div></div>` : "";

  // chits
  const chits = $("chits");
  chits.innerHTML = "";
  if (room.phase === "pick") {
    for (let i = 0; i < n; i++) {
      const owner = picks[i];
      const c = document.createElement("div");
      c.className = "chit" + (owner ? " taken" : "") + (owner === me.uid ? " mine" : "");
      c.innerHTML = `✉${owner ? `<small>${esc(owner === me.uid ? "You" : nameOf(owner))}</small>` : ""}`;
      if (!owner && !iPicked) c.onclick = () => pickChit(i);
      chits.appendChild(c);
    }
  }

  // players
  const box = $("players"); box.innerHTML = "";
  room.players.forEach(p => {
    const u = p.uid;
    let role = null;
    if (res) role = res.roles[u];
    else if (room.phase !== "pick") {
      if (u === room.rajuUid) role = "raju";
      else if (u === room.policeUid) role = "police";
      else if (u === me.uid && handOk) role = myHand.role;
    }
    const d = document.createElement("div");
    d.className = "pl";
    const pickable = room.phase === "guess" && room.policeUid === me.uid && u !== me.uid && u !== room.rajuUid;
    if (pickable) { d.classList.add("pickable"); d.onclick = () => guess(u); }
    if (res && room.guessUid === u) d.classList.add(res.correct ? "caught" : "accused");
    d.innerHTML = `<div class="you">${u === me.uid ? "YOU" : u === room.hostUid ? "HOST" : ""}</div>
      <div class="nm">${esc(p.name)}</div>
      <div class="role">${role ? ROLES[role].emoji : "❔"}</div>
      <div class="rn">${role ? ROLES[role].name : (room.phase === "pick" ? (Object.values(picks).includes(u) ? "picked ✓" : "picking…") : "hidden")}</div>
      <div class="pts">Total: ${room.scores?.[u] || 0}</div>
      ${res ? `<div class="gain ${res.gains[u] === 0 ? "zero" : ""}">+${res.gains[u]}</div>` : ""}`;
    box.appendChild(d);
  });

  // actions
  const acts = $("actions"); acts.innerHTML = "";
  if (room.phase === "result") {
    if (room.hostUid === me.uid) {
      const b = document.createElement("button");
      b.textContent = room.round >= room.numRounds ? "Finish Game 🏆" : "Next Round ▶";
      b.onclick = () => { b.disabled = true; hostNext(); };
      acts.appendChild(b);
    } else acts.innerHTML = `<span style="color:var(--muted)">Waiting for ${esc(nameOf(room.hostUid))} (host) to start the next round…</span>`;
  }
  $("score").innerHTML = scoreTable();
}

function scoreTable() {
  if (!rounds.length) return "";
  const ps = room.players;
  let h = "<table><tr><th>Round</th>" + ps.map(p => `<th>${esc(p.name)}</th>`).join("") + "</tr>";
  rounds.forEach(r => {
    h += `<tr><td>${r.round}</td>` + ps.map(p => `<td title="${ROLES[r.roles[p.uid]]?.name || ""}">${ROLES[r.roles[p.uid]]?.emoji || ""} ${r.gains[p.uid] ?? ""}</td>`).join("") + "</tr>";
  });
  h += `<tr class="total"><td>Total</td>` + ps.map(p => `<td>${room.scores?.[p.uid] || 0}</td>`).join("") + "</tr></table>";
  return h;
}

/* ---------- end ---------- */
function renderEnd() {
  show("scrEnd");
  const ranked = room.players.map(p => ({ ...p, t: room.scores?.[p.uid] || 0 })).sort((a, b) => b.t - a.t);
  const medals = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣"];
  const winners = room.winnerUids || [ranked[0].uid];
  const iWon = winners.includes(me.uid);
  $("podium").innerHTML = `<div style="color:var(--gold);font-size:26px">${iWon ? "You win! 🎉" : esc(nameOf(winners[0])) + " wins!"}</div>` +
    ranked.map((r, k) => `${medals[k]} ${esc(r.name)}${r.uid === me.uid ? " (you)" : ""} — ${r.t}`).join("<br>");
  $("finalScore").innerHTML = scoreTable();
  recordMyGame(ranked, winners);
  localStorage.removeItem("rrmp_room");
}

// Saves this finished game to the player's own record exactly once.
async function recordMyGame(ranked, winners) {
  const gRef = doc(db, "users", me.uid, "games", code);
  const uRef = doc(db, "users", me.uid);
  try {
    await runTransaction(db, async tx => {
      if ((await tx.get(gRef)).exists()) return;
      const myPts = room.scores?.[me.uid] || 0;
      tx.set(gRef, {
        at: serverTimestamp(), points: myPts, players: room.players.length, rounds: room.numRounds,
        rank: ranked.findIndex(r => r.uid === me.uid) + 1,
        winner: winners.map(nameOf).join(", "), won: winners.includes(me.uid)
      });
      tx.set(uRef, { gamesPlayed: increment(1), wins: increment(winners.includes(me.uid) ? 1 : 0), totalPoints: increment(myPts) }, { merge: true });
    });
  } catch (e) { console.error(e); }
}
