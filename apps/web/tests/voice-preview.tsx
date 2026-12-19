import React from "react";
import { createRoot } from "react-dom/client";
import { VoiceMesh, type PairSignal, type PairTransport, type VoiceMember, type PeerStatus } from "../src/online/voiceMesh";
import { RoomComms, type CommsApi } from "../src/online/RoomComms";
import "../src/theme.css";

const player = (uid: string): VoiceMember => ({ uid, session: "session-" + uid, muted: true, seen: Date.now() });
const A = player("a"), B = player("b");
const signals = new Map<string, PairSignal>();
const watchers = new Map<string, Set<(s: PairSignal|null) => void>>();
const key = (a: string, b: string) => a + ":" + b;
function publish(a: string, b: string, s: PairSignal|null) {
  const k = key(a,b);
  if(s) signals.set(k,s); else signals.delete(k);
  for(const fn of watchers.get(k) ?? []) queueMicrotask(() => fn(s));
}
const transport: PairTransport = {
  watch(a,b,next) {
    const k=key(a,b), set=watchers.get(k) ?? new Set();
    watchers.set(k,set); set.add(next); queueMicrotask(()=>next(signals.get(k)??null));
    return ()=>set.delete(next);
  },
  async offer(a,b,s) { publish(a,b,s); },
  async answer(a,b,s) { publish(a,b,s); },
  async clear(a,b,as,bs) {
    const s=signals.get(key(a,b)); if(s?.aSession===as && s?.bSession===bs) publish(a,b,null);
  }
};
const listening = new Set<(members: VoiceMember[]) => void>();
const chatListeners = new Set<(messages: import("../src/online/commsData").ChatMessage[]) => void>();
let messages: import("../src/online/commsData").ChatMessage[] = [], members: VoiceMember[] = [];
const notifyMembers = () => { for (const fn of listening) fn([...members]); };
const api: CommsApi = {
  watchChat(code, since, cb) { chatListeners.add(cb); cb([...messages]); return ()=>{chatListeners.delete(cb)}; },
  async sendChat(code, uid, text) { messages.push({ id: String(messages.length), uid, text, at: Date.now() }); for(const fn of chatListeners) fn([...messages]); },
  watchVoice(code, cb) { listening.add(cb); cb([...members]); return ()=>{listening.delete(cb)}; },
  async joinVoice(code, m) { members = [...members.filter(x=>x.uid!==m.uid), {...m}]; notifyMembers(); },
  async beatVoice(code, m) { members = members.map(x=>x.uid===m.uid?{...m}:x); notifyMembers(); },
  async leaveVoice(code, m) { members = members.filter(x=>x.uid!==m.uid); notifyMembers(); },
  pairTransport: ()=>transport
};
(window as any).simulateMessage = (text: string) => api.sendChat("MOCK01","b",text);
const statuses: Record<string, Record<string, PeerStatus>> = {};
let m1: VoiceMesh, m2: VoiceMesh, ctx: AudioContext;
async function test() {
  ctx = new AudioContext(); await ctx.resume();
  m1 = new VoiceMesh(A, transport, s=>statuses.a=s, ()=>{}, { iceServers: [] });
  m2 = new VoiceMesh(B, transport, s=>statuses.b=s, ()=>{}, { iceServers: [] });
  m1.setPeers([A,B]); m2.setPeers([A,B]);
  const oscillator = ctx.createOscillator(), gain = ctx.createGain(), dest=ctx.createMediaStreamDestination();
  gain.gain.value=.1; oscillator.connect(gain).connect(dest); oscillator.start();
  const t = dest.stream.getAudioTracks()[0];
  m2.setTrack(t);
  (window as any).voiceTest = { statuses, negotiated() { return [m1,m2].every(m => [...(m as any).peers.values()].every(p => p.pc.signalingState === "stable" && !!p.pc.remoteDescription && !!p.pc.localDescription)); }, debug() { return [m1,m2].map(m => [...(m as any).peers.values()].map(p => ({connection:p.pc.connectionState, ice:p.pc.iceConnectionState, gathering:p.pc.iceGatheringState,signaling:p.pc.signalingState, local:p.pc.localDescription?.sdp, remote:p.pc.remoteDescription?.sdp}))); }, async stats() {
    const p = [...(m1 as any).peers.values()][0].pc as RTCPeerConnection;
    const stats = await p.getStats(); let bytes=0;
    stats.forEach(s=>{ if(s.type==="inbound-rtp" && s.kind==="audio") bytes+=s.bytesReceived??0; });
    return bytes;
  }, stop() { m1.close();m2.close();t.stop();oscillator.stop();void ctx.close(); }};
}
createRoot(document.getElementById("root")!).render(<div className="room-with-comms"><RoomComms code="MOCK01" uid="a" createdAt={0} api={api} players={[
  {id:"a",name:"Sagar",color:"#caa64c"}, {id:"b",name:"Friend",color:"#883366"}
]}/><div className="screen"><h1>Room communications preview</h1><button id="test-voice" onClick={()=>void test()}>Run direct audio test</button></div></div>);
