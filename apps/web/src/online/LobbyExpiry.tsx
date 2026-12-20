import { CharacterArt } from "../characters";
import { TopBar, useT } from "../ui";
import { formatLobbyTime } from "./lobbyExpiry";
import "./lobbyExpiry.css";

export function LobbyCountdown({ seconds }: { seconds: number }) {
  const { d } = useT();
  return <section className={`lobby-clock ${seconds <= 60 ? "urgent" : ""}`} aria-label={d.lobbyTimer}>
    <div className="lobby-clock-row">
      <div><strong>{d.lobbyTimer}</strong><small>{seconds <= 60 ? d.lobbyHurry : d.lobbyTimerHint}</small></div>
      <time role="timer" aria-label={d.lobbyTimer}>{formatLobbyTime(seconds)}</time>
    </div>
    <div className="lobby-clock-track" aria-hidden="true"><span style={{ width: `${seconds / 3}%` }}/></div>
  </section>;
}

export function LobbyExpiredScreen({ code, onCreate, onBack, busy = false, error = "" }: { code: string; onCreate: () => void; onBack: () => void; busy?: boolean; error?: string }) {
  const { d } = useT();
  return <div className="screen expired-screen">
    <TopBar title={d.lobby} onBack={onBack}/>
    <div className="expired-hero">
      <div className="expired-portrait" aria-hidden="true"><div className="expired-portrait-art"><CharacterArt role="raju" size={140}/></div><span className="expired-seal">⌛</span></div>
      <div className="expired-time">00:00</div>
      <h1>{d.lobbyExpiredTitle}</h1>
      <p>{d.lobbyExpiredBody}</p>
      <div className="expired-room"><span>{d.roomCode}</span><strong>{code}</strong></div>
    </div>
    <div className="expired-actions">
      <button className="btn green" disabled={busy} onClick={onCreate}>{d.createRoom}</button>
      <button className="btn ghost" disabled={busy} onClick={onBack}>{d.backOnline}</button>
    </div>
    {error && <p className="err" role="alert">{error}</p>}
  </div>;
}
