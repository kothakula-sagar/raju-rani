import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ROLE_ORDER } from "@rrm/engine";
import { CharacterArt } from "../characters";
import { Avatar, Seg, TopBar, useT } from "../ui";
import { AVATAR_COLORS, store, useStore } from "../store";
import { sfx } from "../sound";
import type { Lang } from "../i18n";

export function Splash({ onDone }: { onDone: () => void }) {
  const { d } = useT();
  const { settings } = useStore();
  useEffect(() => { const t = setTimeout(onDone, settings.reducedMotion ? 600 : 2200); return () => clearTimeout(t); }, [onDone, settings.reducedMotion]);
  return (
    <button className="screen center" style={{ background: "none", border: 0, color: "inherit", cursor: "pointer" }} onClick={onDone} aria-label={d.continue}>
      <motion.svg viewBox="0 0 120 80" width="140" initial={{ y: -30, opacity: 0, scale: .8 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ duration: .9, type: "spring" }} aria-hidden="true">
        <path d="M14 66 L20 20 L40 44 L60 10 L80 44 L100 20 L106 66 Z" fill="#F3D77A" stroke="#8C6A17" strokeWidth="3" />
        <rect x="12" y="62" width="96" height="12" rx="3" fill="#E2B84A" stroke="#8C6A17" strokeWidth="3" />
        <circle cx="60" cy="68" r="4" fill="#d6283c" /><circle cx="36" cy="68" r="3" fill="#2f9e6b" /><circle cx="84" cy="68" r="3" fill="#2f9e6b" />
        <circle cx="60" cy="10" r="4" fill="#d6283c" /><circle cx="20" cy="20" r="3.5" fill="#fff" /><circle cx="100" cy="20" r="3.5" fill="#fff" />
      </motion.svg>
      <motion.h1 className="logo lg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .4, duration: .8 }}>{d.gameName}</motion.h1>
      <span className="sub-ribbon">{d.subtitle}</span>
      <p className="on-bg-muted" style={{ marginTop: 30 }}>{d.loading}</p>
      <div style={{ width: 180, height: 6, borderRadius: 3, background: "rgba(255,255,255,.15)", overflow: "hidden" }}>
        <motion.div style={{ height: "100%", background: "linear-gradient(90deg,#8C6A17,#F3D77A)" }} initial={{ width: 0 }} animate={{ width: "100%" }} transition={{ duration: settings.reducedMotion ? .5 : 2 }} />
      </div>
    </button>
  );
}

export function LangPicker() {
  const { d } = useT();
  const { settings } = useStore();
  return (
    <Seg<Lang> label={d.language} value={settings.lang} onChange={(lang) => store.setSettings({ lang })}
      options={[{ v: "en", label: "English" }, { v: "te", label: "తెలుగు" }]} />
  );
}

export function Welcome({ onNext }: { onNext: () => void }) {
  const { d } = useT();
  const swipeAt = useRef(0);
  return (
    <div className="screen center">
      <h1 className="logo lg">{d.gameName}</h1>
      <span className="sub-ribbon">{d.subtitle}</span>
      <p className="tagline">{d.tagline}</p>
      <div className="banner small" style={{ marginTop: 6 }}>{d.welcomeTitle}</div>
      <div onScroll={() => { if (Date.now() - swipeAt.current > 300) { swipeAt.current = Date.now(); sfx.swipe(); } }} style={{ display: "flex", gap: 8, overflowX: "auto", width: "100%", padding: "6px 2px 10px", scrollSnapType: "x mandatory" }}>
        {ROLE_ORDER.map((r, i) => (
          <motion.div key={r} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * .08 }}
            style={{ flex: "0 0 86px", borderRadius: 12, overflow: "hidden", border: "2px solid var(--gold)", scrollSnapAlign: "start", background: "var(--panel)" }}>
            <CharacterArt role={r} size={86} />
            <div style={{ background: "#5c0f1d", color: "var(--gold-hi)", fontFamily: "var(--font-head)", fontWeight: 700, fontSize: 11.5, padding: "3px 0" }}>{d.roles[r].name}</div>
          </motion.div>
        ))}
      </div>
      <div className="frame" style={{ width: "100%" }}>
        <span className="field-label">{d.language}</span>
        <LangPicker />
      </div>
      <button className="btn" onClick={() => { sfx.tap(); onNext(); }}>{d.getStarted}</button>
    </div>
  );
}

export function ProfileSetup({ onDone, onBack }: { onDone: () => void; onBack?: () => void }) {
  const { d } = useT();
  const { profile } = useStore();
  const [name, setName] = useState(profile?.name ?? "");
  const [color, setColor] = useState(profile?.color ?? 0);
  const clean = name.replace(/[<>]/g, "").trim().slice(0, 16);
  return (
    <div className="screen">
      <TopBar title={d.yourName} onBack={onBack} />
      <div style={{ display: "grid", placeItems: "center", marginTop: 10 }}><Avatar name={clean || "?"} color={AVATAR_COLORS[color]} size="lg" /></div>
      <div className="frame">
        <label className="field-label" htmlFor="pname">{d.yourName}</label>
        <input id="pname" className="text" value={name} maxLength={16} placeholder={d.namePlaceholder} onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
        <span className="field-label">{d.chooseAvatar}</span>
        <div className="swatches" role="group" aria-label={d.chooseAvatar}>
          {AVATAR_COLORS.map((c, i) => <button key={c} style={{ background: c }} aria-pressed={i === color} aria-label={`${i + 1}`} onClick={() => { sfx.tap(); setColor(i); }} />)}
        </div>
      </div>
      <button className="btn" disabled={!clean} onClick={() => { sfx.success(); store.setProfile({ name: clean, color }); onDone(); }}>{d.enterKingdom}</button>
    </div>
  );
}

export type HomeAction = "computer" | "local" | "practice" | "online" | "howto" | "characters" | "settings";

export function Home({ go }: { go: (a: HomeAction) => void }) {
  const { d, f } = useT();
  const { profile, record } = useStore();
  const p = profile!;
  const tap = (a: HomeAction) => () => { sfx.tap(); go(a); };
  return (
    <div className="screen">
      <div className="row" style={{ minHeight: 56 }}>
        <Avatar name={p.name} color={AVATAR_COLORS[p.color]} />
        <div className="grow">
          <div style={{ fontFamily: "var(--font-head)", fontWeight: 700, color: "var(--gold-hi)", fontSize: 18 }}>{f(d.hello, { name: p.name })}</div>
          <div className="on-bg-muted" style={{ fontSize: 13 }}>{d.subtitle}</div>
        </div>
        <button className="icon-btn" aria-label={d.settings} onClick={tap("settings")}>⚙</button>
      </div>
      <h1 className="logo md" style={{ margin: "4px 0 2px" }}>{d.gameName}</h1>

      <button className="menu-btn" onClick={tap("online")} style={{ background: "linear-gradient(#2f6fa8,#173a5e)" }}><span className="ico" aria-hidden="true">👥</span><span><b>{d.playFriends}</b><small>{d.playFriendsSub}</small></span></button>
      <button className="menu-btn green" onClick={tap("computer")}><span className="ico" aria-hidden="true">♚</span><span><b>{d.playComputer}</b><small>{d.playComputerSub}</small></span></button>
      <button className="menu-btn" onClick={tap("local")}><span className="ico" aria-hidden="true">⇄</span><span><b>{d.playLocal}</b><small>{d.playLocalSub}</small></span></button>
      <button className="menu-btn purple" onClick={tap("practice")}><span className="ico" aria-hidden="true">✎</span><span><b>{d.practice}</b><small>{d.practiceSub}</small></span></button>

      {[d.playOnline, d.tournament].map((t) => (
        <button key={t} className="menu-btn" disabled style={{ minHeight: 56 }} aria-label={`${t}: ${d.comingSoon}`}>
          <span className="grow"><b style={{ fontSize: 16 }}>{t}</b></span><span className="soon">{d.comingSoon}</span>
        </button>
      ))}

      <div className="frame">
        <h3>{d.record}</h3>
        <div className="stats">
          <div><b>{record.games}</b><span className="muted">{d.games}</span></div>
          <div><b>{record.wins}</b><span className="muted">{d.wins}</span></div>
          <div><b>{record.best.toLocaleString("en-IN")}</b><span className="muted">{d.bestScore}</span></div>
        </div>
      </div>

      <nav className="tabbar" aria-label="More">
        <button onClick={tap("howto")}><span aria-hidden="true">📜</span>{d.howToPlay}</button>
        <button onClick={tap("characters")}><span aria-hidden="true">👑</span>{d.characters}</button>
        <button onClick={tap("settings")}><span aria-hidden="true">⚙</span>{d.settings}</button>
      </nav>
    </div>
  );
}
