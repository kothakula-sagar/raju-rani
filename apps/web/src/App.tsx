import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import type { MatchState } from "@rrm/engine";
import { Background } from "./ui";
import { MotionConfig } from "framer-motion";
import { useInteractionSounds } from "./sound";
import { useStore, AVATAR_COLORS } from "./store";
import { Splash, Welcome, ProfileSetup, Home, type HomeAction } from "./screens/Menus";
import { Setup } from "./screens/Setup";
import { Game, type GameConfig } from "./screens/Game";
import { Winner } from "./screens/Winner";
import { store } from "./store";
const OnlineApp = lazy(() => import("./online/OnlineApp"));
import { HowToPlay, Characters } from "./screens/Learn";
import { Settings } from "./screens/Settings";

type Screen =
  | { k: "splash" } | { k: "welcome" } | { k: "profile"; back?: boolean } | { k: "home" }
  | { k: "setup"; mode: "computer" | "local" } | { k: "game"; config: GameConfig; key: number }
  | { k: "winner"; match: MatchState; config: GameConfig }
  | { k: "howto" } | { k: "characters" } | { k: "settings" } | { k: "online"; code?: string | null };

const PRACTICE_BOTS = ["Suresh", "Anu", "Kiran"];

export default function App() {
  const { settings, profile } = useStore();
  useInteractionSounds();
  const [screen, setScreen] = useState<Screen>(() => {
    const code = new URLSearchParams(location.search).get("room");
    return code ? { k: "online", code: code.toUpperCase() } : { k: "splash" };
  });

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.lang = settings.lang;
    document.documentElement.classList.toggle("reduced", settings.reducedMotion);
  }, [settings.theme, settings.lang, settings.reducedMotion]);

  useEffect(() => { window.scrollTo(0, 0); }, [screen.k]);

  const afterSplash = useCallback(() => setScreen(profile ? { k: "home" } : { k: "welcome" }), [profile]);

  const startGame = (config: GameConfig) => setScreen({ k: "game", config, key: Date.now() });

  function practice() {
    const p = profile!;
    const others = AVATAR_COLORS.filter((_, i) => i !== p.color);
    startGame({
      mode: "practice", rounds: 3, guessSeconds: 30, difficulty: "easy",
      players: [{ id: "me", name: p.name, color: AVATAR_COLORS[p.color], bot: false },
        ...PRACTICE_BOTS.map((name, i) => ({ id: `bot${i}`, name, color: others[i], bot: true }))],
    });
  }

  function onHome(a: HomeAction) {
    if (a === "computer" || a === "local") setScreen({ k: "setup", mode: a });
    else if (a === "practice") practice();
    else if (a === "online") setScreen({ k: "online" });
    else setScreen({ k: a });
  }

  const home = () => setScreen({ k: "home" });
  let view: JSX.Element;
  switch (screen.k) {
    case "splash": view = <Splash onDone={afterSplash} />; break;
    case "welcome": view = <Welcome onNext={() => setScreen({ k: "profile" })} />; break;
    case "profile": view = <ProfileSetup onDone={home} onBack={screen.back ? () => setScreen({ k: "settings" }) : () => setScreen({ k: "welcome" })} />; break;
    case "home": view = <Home go={onHome} />; break;
    case "setup": view = <Setup mode={screen.mode} onStart={startGame} onBack={home} />; break;
    case "game": view = <Game key={screen.key} config={screen.config} onExit={home} onFinish={(match) => setScreen({ k: "winner", match, config: screen.config })} />; break;
    case "winner": {
      const cfg = screen.config, m = screen.match;
      const meId = cfg.mode === "local" ? null : cfg.players.find((p) => !p.bot)!.id;
      view = <Winner summary={{ players: cfg.players, meId, totals: m.totals, history: m.history }} onAgain={() => startGame(cfg)} onHome={home}
        onRecord={cfg.mode === "computer" ? (score, won) => store.addGame(score, won) : undefined} />;
      break;
    }
    case "online": {
      const leave = () => { history.replaceState(null, "", location.pathname + (location.search.includes("emu") ? "?emu=1" : "")); setScreen(profile ? { k: "home" } : { k: "welcome" }); };
      view = <Suspense fallback={<div className="screen center"><p className="on-bg-muted">…</p></div>}><OnlineApp onExit={leave} initialCode={screen.code} /></Suspense>;
      break;
    }
    case "howto": view = <HowToPlay onBack={home} onPractice={practice} />; break;
    case "characters": view = <Characters onBack={home} />; break;
    case "settings": view = <Settings onBack={home} onEditProfile={() => setScreen({ k: "profile", back: true })} />; break;
  }
  return <MotionConfig reducedMotion={settings.reducedMotion ? "always" : "user"}><Background /><main>{view}</main></MotionConfig>;
}
