import { useEffect, useRef, useState, type FormEvent } from "react";
import { useStore } from "../store";
import { PAvatar, type TPlayer } from "../game/Table";
import { serverNow } from "./fb";
import * as backend from "./commsData";
import { MAX_CHAT, type ChatMessage } from "./commsData";
import { VoiceMesh, isVoiceActive, type PeerStatus, type VoiceMember } from "./voiceMesh";
import "./comms.css";

const copy = {
  en: {
    chat: "Chat", voice: "Voice", mic: "Mic", speaker: "Speaker", join: "Join voice", leave: "Leave call",
    muted: "Mic off", live: "Mic on", speakerOn: "Speaker on", speakerOff: "Speaker off", chatTitle: "Room chat",
    voiceTitle: "Room voice call", empty: "Say hello to your court!", message: "Type a message…", send: "Send", close: "Close",
    private: "Messages are saved to this room. The game continues while you chat.",
    voiceHint: "Join to listen. Turn on your mic when you want to speak. Audio is not recorded by the game.",
    restricted: "Voice needs a supported browser and HTTPS. Some networks may block direct calls.",
    calling: "Joining…", listening: "Listening", connected: "Connected", connecting: "Connecting…", failed: "Connection failed",
    chatError: "Chat is unavailable. Check your connection or ask the game admin to enable chat.",
    sendError: "Message not sent. Try again.", voiceError: "Voice is unavailable. Check your connection or ask the game admin to enable voice.",
    micError: "Microphone unavailable. Allow microphone access in your browser and try again.",
    replaced: "This voice session ended or was opened on another device. Join again.",
    blocked: "Tap Speaker to enable incoming audio.", turnSpeaker: "Turn incoming audio on or off",
    noCall: "Join voice to use the microphone and speaker.", noOthers: "Waiting for others to join.", you: "You", player: "Player",
    retry: "If a connection fails, leave and rejoin. Some networks need a relay server.",
    unavailable: "Call unavailable", online: "in call", ready: "Ready to join",
  },
  te: {
    chat: "చాట్", voice: "వాయిస్", mic: "మైక్", speaker: "స్పీకర్", join: "కాల్‌లో చేరండి", leave: "కాల్ ముగించండి",
    muted: "మైక్ ఆఫ్", live: "మైక్ ఆన్", speakerOn: "స్పీకర్ ఆన్", speakerOff: "స్పీకర్ ఆఫ్", chatTitle: "రూమ్ చాట్",
    voiceTitle: "రూమ్ వాయిస్ కాల్", empty: "మీ స్నేహితులకు హలో చెప్పండి!", message: "సందేశం రాయండి…", send: "పంపండి", close: "మూసివేయండి",
    private: "ఈ రూమ్‌లోని ఆటగాళ్లకు మాత్రమే. చాట్ చేస్తూనే ఆట కొనసాగుతుంది.",
    voiceHint: "వినడానికి కాల్‌లో చేరండి. మాట్లాడడానికి మైక్ ఆన్ చేయండి. గేమ్ ఆడియోను రికార్డ్ చేయదు.",
    restricted: "వాయిస్‌కు HTTPS, అనుకూల బ్రౌజర్ అవసరం. కొన్ని నెట్‌వర్క్‌లలో కాల్ పనిచేయకపోవచ్చు.",
    calling: "చేరుతున్నారు…", listening: "వింటున్నారు", connected: "కనెక్ట్ అయింది", connecting: "కనెక్ట్ అవుతోంది…", failed: "కనెక్షన్ విఫలమైంది",
    chatError: "చాట్ అందుబాటులో లేదు. కనెక్షన్ లేదా గేమ్ నిర్వాహకుడిని సంప్రదించండి.",
    sendError: "సందేశం పంపలేదు. మళ్లీ ప్రయత్నించండి.", voiceError: "వాయిస్ అందుబాటులో లేదు. కనెక్షన్ లేదా గేమ్ నిర్వాహకుడిని సంప్రదించండి.",
    micError: "మైక్ అందుబాటులో లేదు. బ్రౌజర్‌లో మైక్ అనుమతిని ఇచ్చి మళ్లీ ప్రయత్నించండి.",
    replaced: "వాయిస్ సెషన్ ముగిసింది లేదా మరో పరికరంలో తెరవబడింది. మళ్లీ చేరండి.",
    blocked: "ఆడియో వినడానికి స్పీకర్ నొక్కండి.", turnSpeaker: "వచ్చే ఆడియో ఆన్ లేదా ఆఫ్ చేయండి",
    noCall: "మైక్, స్పీకర్ కోసం కాల్‌లో చేరండి.", noOthers: "ఇతర ఆటగాళ్ల కోసం వేచి ఉంది.", you: "మీరు", player: "ఆటగాడు",
    retry: "కనెక్షన్ విఫలమైతే కాల్ నుండి బయటకు వచ్చి మళ్లీ చేరండి.",
    unavailable: "కాల్ అందుబాటులో లేదు", online: "కాల్‌లో", ready: "చేరడానికి సిద్ధం",
  }
} as const;

type IconName = "chat" | "phone" | "hang" | "mic" | "micOff" | "speaker" | "speakerOff" | "close" | "send";
function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, React.ReactNode> = {
    chat: <><path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5H5l1.6-3.5A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8 11.5h8M8 15h5"/></>,
    phone: <path d="M5 3h4l2 5-3 2c1.4 3 3 4.6 6 6l2-3 5 2v4c0 1.1-.8 2-2 2C10.2 21 3 13.8 3 5c0-1.2.9-2 2-2Z"/>,
    hang: <path d="M3 15h5l1-4a14 14 0 0 1 6 0l1 4h5v-3a2 2 0 0 0-.7-1.5C15.8 6.5 8.2 6.5 3.7 10.5A2 2 0 0 0 3 12Z"/>,
    mic: <><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3M8 22h8"/></>,
    micOff: <><path d="m3 3 18 18M9 9v3a3 3 0 0 0 4 2.8M9 5V6M15 11V6a3 3 0 0 0-5-2.2M5 11v1a7 7 0 0 0 12 5M19 11v1c0 1-.2 2-.6 2.8M12 19v3M8 22h8"/></>,
    speaker: <><path d="M3 9h4l5-4v14l-5-4H3Z"/><path d="M16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/></>,
    speakerOff: <><path d="M3 9h4l5-4v14l-5-4H3ZM16 9l5 6m0-6-5 6"/></>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    send: <><path d="m3 4 18 8-18 8 3-8Z"/><path d="M6 12h15"/></>,
  };
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export type CommsApi = Pick<typeof backend, "watchChat" | "sendChat" | "watchVoice" | "joinVoice" | "beatVoice" | "leaveVoice" | "pairTransport">;
export function RoomComms({ code, uid, players, createdAt, api = backend }: { code: string; uid: string; players: TPlayer[]; createdAt: number; api?: CommsApi }) {
  const { settings } = useStore();
  const t = copy[settings.lang];
  const [pane, setPane] = useState<"chat" | "voice" | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<"chatError" | "sendError" | null>(null);
  const [unread, setUnread] = useState(0);
  const paneRef = useRef(pane); paneRef.current = pane;
  const bottom = useRef<HTMLDivElement>(null);
  const messageList = useRef<HTMLDivElement>(null);
  const initialized = useRef(false);
  const previous = useRef(new Set<string>());
  const [members, setMembers] = useState<VoiceMember[]>([]);
  const [clock, setClock] = useState(serverNow);
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [mic, setMic] = useState(false);
  const [micBusy, setMicBusy] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [status, setStatus] = useState<Record<string, PeerStatus>>({});
  const [voiceError, setVoiceError] = useState<"voiceError" | "micError" | "replaced" | null>(null);
  const [blocked, setBlocked] = useState(false);
  const current = useRef<VoiceMember | null>(null);
  const mesh = useRef<VoiceMesh | null>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const alive = useRef(true);
  const generation = useRef(0);
  const supported = typeof RTCPeerConnection !== "undefined" && window.isSecureContext;
  const playerKeys = players.map(p => p.id).sort().join("|");
  const active = members.filter(m => players.some(p => p.id === m.uid) && isVoiceActive(m, clock));
  const activeKey = active.map(m => m.uid + ":" + m.session).sort().join("|");
  const by = Object.fromEntries(players.map(p => [p.id, p]));
  const name = (id: string) => id === uid ? t.you : by[id]?.name ?? t.player;

  const stop = (clean = true) => {
    generation.current++;
    const old = current.current; current.current = null;
    track.current?.stop(); track.current = null;
    mesh.current?.close(); mesh.current = null;
    if (alive.current) { setJoined(false); setJoining(false); setMic(false); setMicBusy(false); setStatus({}); setBlocked(false); }
    if (clean && old) void api.leaveVoice(code, old).catch(() => {});
  };

  useEffect(() => {
    alive.current = true;
    const refresh = () => setClock(serverNow());
    const timer = window.setInterval(refresh, 5_000);
    const hide = () => stop();
    window.addEventListener("pagehide", hide);
    return () => { alive.current = false; stop(); clearInterval(timer); window.removeEventListener("pagehide", hide); };
    // RoomComms is keyed by room and account.
  }, [code, uid]);

  useEffect(() => api.watchChat(code, createdAt, next => {
    setChatError(null);
    if (initialized.current && paneRef.current !== "chat") {
      const fresh = next.filter(m => !previous.current.has(m.id) && m.uid !== uid).length;
      if (fresh) setUnread(u => u + fresh);
    }
    initialized.current = true;
    previous.current = new Set(next.map(m => m.id));
    setMessages(next);
  }, () => setChatError("chatError")), [code, uid, createdAt]);

  useEffect(() => api.watchVoice(code, next => {
    setMembers(next); setClock(serverNow());
    const mine = current.current;
    if (mine && !next.some(m => m.uid === uid && m.session === mine.session)) {
      // Presence is confirmed by joinVoice before current is assigned.
      stop(false); setVoiceError("replaced");
    }
  }, () => { stop(); setVoiceError("voiceError"); }), [code, uid]);

  useEffect(() => {
    if (pane === "chat") { setUnread(0); if (messageList.current) messageList.current.scrollTop = messageList.current.scrollHeight; }
  }, [messages, pane]);

  useEffect(() => {
    if (joined) mesh.current?.setPeers(active);
  }, [joined, activeKey, playerKeys]);

  useEffect(() => {
    if (!joined) return;
    const timer = window.setInterval(() => {
      const mine = current.current;
      if (mine) void api.beatVoice(code, mine).catch(e => {
        if (current.current !== mine) return;
        if (String(e).includes("replaced")) { stop(false); setVoiceError("replaced"); }
        else setVoiceError("voiceError");
      });
    }, 15_000);
    return () => clearInterval(timer);
  }, [joined, code]);

  function togglePane(next: "chat" | "voice") {
    setPane(v => v === next ? null : next);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending || !draft.trim()) return;
    setSending(true); setChatError(null);
    try { await api.sendChat(code, uid, draft); if (alive.current) setDraft(""); }
    catch { if (alive.current) setChatError("sendError"); }
    finally { if (alive.current) setSending(false); }
  }

  async function enterCall() {
    setPane("voice");
    if (!supported || joining || joined) return;
    setJoining(true); setVoiceError(null); setBlocked(false);
    const ticket = ++generation.current;
    const mine: VoiceMember = { uid, session: crypto.randomUUID(), muted: true, seen: serverNow() };
    try {
      await api.joinVoice(code, mine);
      if (!alive.current || ticket !== generation.current) { void api.leaveVoice(code, mine).catch(() => {}); return; }
      current.current = mine;
      mesh.current = new VoiceMesh(mine, api.pairTransport(code), s => { if (alive.current) setStatus(s); }, () => { if (alive.current) setBlocked(true); });
      setSpeaker(true); setMic(false); setJoined(true);
    } catch { if (alive.current && ticket === generation.current) setVoiceError("voiceError"); }
    finally { if (alive.current && ticket === generation.current) setJoining(false); }
  }

  async function toggleMic() {
    const mine = current.current;
    if (!mine || micBusy) return;
    setVoiceError(null);
    if (track.current) {
      track.current.stop(); track.current = null; mine.muted = true; mesh.current?.setTrack(null); setMic(false);
      void api.beatVoice(code, mine).catch(() => setVoiceError("voiceError")); return;
    }
    setMicBusy(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      if (!alive.current || current.current !== mine) { stream.getTracks().forEach(tr => tr.stop()); return; }
      const tr = stream.getAudioTracks()[0];
      if (!tr) throw new Error("No microphone");
      track.current = tr; mine.muted = false; mesh.current?.setTrack(tr); setMic(true);
      tr.onended = () => {
        if (track.current !== tr || current.current !== mine) return;
        track.current = null; mine.muted = true; mesh.current?.setTrack(null); setMic(false);
        void api.beatVoice(code, mine).catch(() => {});
      };
      void api.beatVoice(code, mine).catch(() => setVoiceError("voiceError"));
    } catch { if (current.current === mine) setVoiceError("micError"); }
    finally { if (current.current === mine) setMicBusy(false); }
  }

  function toggleSpeaker() {
    const next = blocked ? true : !speaker;
    setBlocked(false); setSpeaker(next); mesh.current?.setSpeaker(next);
  }

  return <>
    {pane && <section className="comms-drawer" aria-label={pane === "chat" ? t.chatTitle : t.voiceTitle}>
      <div className="comms-drawer-head">
        <div><h3>{pane === "chat" ? t.chatTitle : t.voiceTitle}</h3><small>{pane === "chat" ? code : `${active.length} ${t.online}`}</small></div>
        <button className="comms-close" aria-label={t.close} onClick={() => setPane(null)}><Icon name="close"/></button>
      </div>
      {pane === "chat" ? <>
        <p className="comms-note">{t.private}</p>
        <div className="comms-messages" ref={messageList} role="log" aria-label={t.chatTitle} aria-live="polite">
          {!messages.length && !chatError && <p className="comms-empty">{t.empty}</p>}
          {messages.map(m => <div key={m.id} className={`comms-message ${m.uid === uid ? "mine" : ""}`}>
            <div className="comms-message-meta"><b>{name(m.uid)}</b><time>{m.at ? new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}</time></div>
            <div className="comms-bubble">{m.text}</div>
          </div>)}
          <div ref={bottom}/>
        </div>
        {chatError && <p className="comms-error" role="alert">{t[chatError]}</p>}
        <form className="comms-compose" onSubmit={submit}>
          <input value={draft} onChange={e => setDraft(e.target.value)} aria-label={t.message} placeholder={t.message} maxLength={MAX_CHAT} autoComplete="off"/>
          <button className="comms-send" aria-label={t.send} disabled={sending || !draft.trim() || chatError === "chatError"} type="submit"><Icon name="send"/></button>
        </form>
      </> : <>
        <p className="comms-note">{t.voiceHint}</p>
        {!supported && <p className="comms-error">{t.restricted}</p>}
        {voiceError && <p className="comms-error" role="alert">{t[voiceError]}</p>}
        {blocked && <p className="comms-note" role="status">{t.blocked}</p>}
        <div className="comms-people">
          {active.length === 0 && <p className="comms-empty">{t.noOthers}</p>}
          {active.map(m => <div className="comms-person" key={m.uid}>
            {by[m.uid] && <PAvatar p={by[m.uid]}/>}
            <div><b>{name(m.uid)}</b><small>{m.uid === uid ? (mic ? t.live : t.listening) : joined ? t[status[m.uid] ?? "connecting"] : t.online}</small></div>
            <span className={m.muted ? "comms-muted-icon" : "comms-live-icon"} title={m.muted ? t.muted : t.live}><Icon name={m.muted ? "micOff" : "mic"}/></span>
          </div>)}
        </div>
        {Object.values(status).includes("failed") && <p className="comms-note">{t.retry}</p>}
        <button className={`btn ${joined ? "maroon" : "green"}`} disabled={!supported || joining} onClick={() => joined ? stop() : void enterCall()}>{joining ? t.calling : joined ? t.leave : t.join}</button>
      </>}
    </section>}
    <nav className="comms-bar" aria-label={t.voiceTitle}>
      <button className={pane === "chat" ? "selected" : ""} aria-pressed={pane === "chat"} onClick={() => togglePane("chat")}><Icon name="chat"/><span>{t.chat}</span>{unread > 0 && <sup>{Math.min(unread, 99)}</sup>}</button>
      <button className={`${pane === "voice" ? "selected" : ""} ${joined ? "in-call" : ""}`} aria-pressed={pane === "voice"} onClick={() => togglePane("voice")}><Icon name="phone"/><span>{t.voice}{active.length ? ` · ${active.length}` : ""}</span>{joined && <i/>}</button>
      <button className={mic ? "in-call" : ""} disabled={!joined || micBusy} title={joined ? (mic ? t.muted : t.live) : t.noCall} aria-label={mic ? t.muted : t.live} aria-pressed={mic} onClick={() => void toggleMic()}><Icon name={mic ? "mic" : "micOff"}/><span>{t.mic}</span></button>
      <button className={joined && speaker && !blocked ? "in-call" : ""} disabled={!joined} title={t.turnSpeaker} aria-label={speaker && !blocked ? t.speakerOff : t.speakerOn} aria-pressed={joined && speaker && !blocked} onClick={toggleSpeaker}><Icon name={joined && speaker && !blocked ? "speaker" : "speakerOff"}/><span>{t.speaker}</span></button>
      {joined && <button className="hang-up" aria-label={t.leave} onClick={() => stop()}><Icon name="hang"/><span>{t.leave}</span></button>}
    </nav>
  </>;
}
