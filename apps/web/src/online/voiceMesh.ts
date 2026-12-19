// A small audio-only WebRTC mesh (one direct connection per other player).
// Firestore transports session metadata and SDP only, never audio.
export type VoiceMember = { uid: string; session: string; muted: boolean; seen: number };
export type PairSignal = { aSession: string; bSession: string; offer: string; answer: string };
export interface PairTransport {
  watch(a: string, b: string, next: (signal: PairSignal | null) => void, error: () => void): () => void;
  offer(a: string, b: string, signal: PairSignal): Promise<void>;
  answer(a: string, b: string, signal: PairSignal): Promise<void>;
  clear(a: string, b: string, aSession: string, bSession: string): Promise<void>;
}
export type PeerStatus = "connecting" | "connected" | "failed";
export const VOICE_STALE_MS = 50_000;
export const isVoiceActive = (member: VoiceMember, now: number) => member.seen > now - VOICE_STALE_MS;
export const orderedPair = (me: string, other: string): [string, string] => me < other ? [me, other] : [other, me];
export const signalMatches = (signal: PairSignal, aSession: string, bSession: string) =>
  signal.aSession === aSession && signal.bSession === bSession;

// Non-trickle ICE avoids many Firestore writes and candidate-order races.
export function gatherIce(pc: RTCPeerConnection, timeout = 8_000): Promise<string> {
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout>;
    const finish = () => {
      clearTimeout(timer);
      pc.removeEventListener("icegatheringstatechange", change);
      const sdp = pc.localDescription?.sdp;
      if (sdp) resolve(sdp); else reject(new Error("No local audio negotiation"));
    };
    const change = () => { if (pc.iceGatheringState === "complete") finish(); };
    timer = setTimeout(finish, timeout);
    pc.addEventListener("icegatheringstatechange", change);
    if (pc.iceGatheringState === "complete") finish();
  });
}

type Peer = {
  uid: string; session: string; a: string; b: string; aSession: string; bSession: string; pc: RTCPeerConnection;
  sender: RTCRtpSender | null; stop: () => void; audio: HTMLAudioElement; closed: boolean; busy: boolean;
  status: PeerStatus; timer?: ReturnType<typeof setTimeout>;
};

export class VoiceMesh {
  private peers = new Map<string, Peer>();
  private track: MediaStreamTrack | null = null;
  private speaker = true;
  private closed = false;
  constructor(private me: VoiceMember, private transport: PairTransport,
    private onStatus: (status: Record<string, PeerStatus>) => void,
    private onBlocked: () => void,
    private rtcConfig: RTCConfiguration = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] }) {}

  setPeers(members: VoiceMember[]) {
    if (this.closed) return;
    const eligible = new Map(members.filter(m => m.uid !== this.me.uid).map(m => [m.uid, m]));
    for (const [uid, p] of this.peers) {
      if (eligible.get(uid)?.session !== p.session) this.remove(p);
    }
    for (const m of eligible.values()) {
      if (!this.peers.has(m.uid)) this.add(m);
    }
    this.report();
  }

  setTrack(track: MediaStreamTrack | null) {
    this.track = track;
    for (const p of this.peers.values()) if (p.sender) void p.sender.replaceTrack(track).catch(() => this.fail(p));
  }

  setSpeaker(enabled: boolean) {
    this.speaker = enabled;
    for (const p of this.peers.values()) {
      p.audio.muted = !enabled;
      if (enabled && p.audio.srcObject) void p.audio.play().catch(() => this.onBlocked());
    }
  }

  close() {
    this.closed = true;
    for (const p of [...this.peers.values()]) this.remove(p);
    this.report();
  }

  private report() {
    this.onStatus(Object.fromEntries([...this.peers].map(([uid, p]) => [uid, p.status])));
  }

  private fail(p: Peer) {
    if (p.closed) return;
    p.status = "failed"; this.report();
  }

  private remove(p: Peer) {
    p.closed = true;
    p.stop();
    if (p.timer) clearTimeout(p.timer);
    p.audio.pause(); p.audio.srcObject = null; p.audio.remove();
    p.pc.close();
    this.peers.delete(p.uid);
    // Do not remove a newer session's offer.
    void this.transport.clear(p.a, p.b, p.aSession, p.bSession).catch(() => {});
  }

  private add(other: VoiceMember) {
    const [a, b] = orderedPair(this.me.uid, other.uid);
    const initiator = a === this.me.uid;
    const aSession = initiator ? this.me.session : other.session;
    const bSession = initiator ? other.session : this.me.session;
    let pc: RTCPeerConnection;
    try { pc = new RTCPeerConnection(this.rtcConfig); }
    catch { this.onStatus({ [other.uid]: "failed" }); return; }
    const audio = document.createElement("audio");
    audio.autoplay = true; audio.muted = !this.speaker; audio.setAttribute("playsinline", ""); audio.hidden = true;
    document.body.appendChild(audio);
    const sender = initiator ? pc.addTransceiver("audio", { direction: "sendrecv" }).sender : null;
    const p: Peer = { uid: other.uid, session: other.session, a, b, aSession, bSession, pc, sender, audio,
      stop: () => {}, closed: false, busy: false, status: "connecting" };
    this.peers.set(other.uid, p);
    if (this.track && sender) void sender.replaceTrack(this.track).catch(() => this.fail(p));
    pc.ontrack = event => {
      if (p.closed) return;
      audio.srcObject = event.streams[0] ?? new MediaStream([event.track]);
      if (this.speaker) void audio.play().catch(() => this.onBlocked());
    };
    pc.onconnectionstatechange = () => {
      if (p.closed) return;
      if (pc.connectionState === "connected") {
        if (p.timer) clearTimeout(p.timer);
        p.status = "connected"; this.report();
      } else if (pc.connectionState === "failed" || pc.connectionState === "closed") this.fail(p);
      else if (pc.connectionState === "disconnected") {
        p.status = "connecting"; this.report();
        if (p.timer) clearTimeout(p.timer);
        p.timer = setTimeout(() => this.fail(p), 20_000);
      }
    };
    p.timer = setTimeout(() => { if (p.status !== "connected") this.fail(p); }, 30_000);
    p.stop = this.transport.watch(a, b, signal => {
      if (!signal || p.closed || p.busy || !signalMatches(signal, aSession, bSession)) return;
      if (initiator && signal.answer && pc.signalingState === "have-local-offer") {
        p.busy = true;
        void pc.setRemoteDescription({ type: "answer", sdp: signal.answer })
          .catch(() => this.fail(p)).finally(() => { p.busy = false; });
      } else if (!initiator && signal.offer && !pc.remoteDescription) {
        p.busy = true;
        void (async () => {
          await pc.setRemoteDescription({ type: "offer", sdp: signal.offer });
          if (p.closed) return;
          const transceiver = pc.getTransceivers().find(t => t.receiver.track.kind === "audio");
          if (!transceiver) throw new Error("No audio transceiver");
          transceiver.direction = "sendrecv";
          p.sender = transceiver.sender;
          await p.sender.replaceTrack(this.track);
          await pc.setLocalDescription(await pc.createAnswer());
          const answer = await gatherIce(pc);
          if (!p.closed) await this.transport.answer(a, b, { ...signal, answer });
        })().catch(() => this.fail(p)).finally(() => { p.busy = false; });
      }
    }, () => this.fail(p));
    if (initiator) void (async () => {
      await pc.setLocalDescription(await pc.createOffer());
      const offer = await gatherIce(pc);
      if (!p.closed) await this.transport.offer(a, b, { aSession, bSession, offer, answer: "" });
    })().catch(() => this.fail(p));
  }
}
