import { useState } from "react";
import { createRoot } from "react-dom/client";
import { LobbyCountdown, LobbyExpiredScreen } from "../src/online/LobbyExpiry";
import { Background } from "../src/ui";
import { store } from "../src/store";
import "../src/theme.css";
const lang = new URLSearchParams(location.search).get("lang") === "te" ? "te" : "en";
document.documentElement.lang = lang; store.setSettings({ lang, reducedMotion: true });
function Fixture() {
  const [seconds, setSeconds] = useState(300);
  return <><Background/>{seconds === 0 ? <LobbyExpiredScreen code="ABCDEF" onCreate={() => setSeconds(300)} onBack={() => setSeconds(300)}/> : <div className="screen"><LobbyCountdown seconds={seconds}/><button id="last-minute" onClick={() => setSeconds(59)}>Last minute</button><button id="expire" onClick={() => setSeconds(0)}>Expire</button></div>}</>;
}
createRoot(document.getElementById("root")!).render(<Fixture/>);
