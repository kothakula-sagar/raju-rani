import { useState } from "react";
import { TopBar, useT } from "../ui";
import { store, useStore, type ThemeId } from "../store";
import { sfx } from "../sound";
import { LangPicker } from "./Menus";

export const APP_VERSION = "0.5.0";

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  const { d } = useT();
  return <button className="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => { onChange(!on); sfx.tap(); }}>{on ? d.on : d.off}</button>;
}

export function Settings({ onBack, onEditProfile }: { onBack: () => void; onEditProfile: () => void }) {
  const { d, f } = useT();
  const { settings } = useStore();
  const [confirm, setConfirm] = useState(false);
  const themes: ThemeId[] = ["maroon", "midnight", "emerald", "golden", "ivory"];
  return (
    <div className="screen">
      <TopBar title={d.settings} onBack={onBack} />
      <div className="frame">
        <span className="field-label">{d.language}</span>
        <LangPicker />
        <span className="field-label">{d.theme}</span>
        <div className="seg" role="group" aria-label={d.theme}>
          {themes.map((t) => (
            <button key={t} aria-pressed={settings.theme === t} onClick={() => { sfx.tap(); store.setSettings({ theme: t }); }} style={{ flexBasis: "45%" }}>{d.themes[t]}</button>
          ))}
        </div>
      </div>
      <div className="frame" style={{ paddingTop: 6, paddingBottom: 6 }}>
        <div className="setting-row"><span>{d.sound}</span><Switch label={d.sound} on={settings.sound} onChange={(v) => store.setSettings({ sound: v })} /></div>
        <div className="setting-row">
          <span>{d.volume}</span>
          <input type="range" min={0} max={1} step={0.05} value={settings.volume} aria-label={d.volume} disabled={!settings.sound}
            onChange={(e) => store.setSettings({ volume: Number(e.target.value) })} onMouseUp={() => sfx.select()} onTouchEnd={() => sfx.select()} />
        </div>
        <div className="setting-row"><span>{d.vibration}</span><Switch label={d.vibration} on={settings.vibration} onChange={(v) => store.setSettings({ vibration: v })} /></div>
        <div className="setting-row"><span>{d.reducedMotion}</span><Switch label={d.reducedMotion} on={settings.reducedMotion} onChange={(v) => store.setSettings({ reducedMotion: v })} /></div>
      </div>
      <button className="btn ghost" onClick={() => { sfx.tap(); onEditProfile(); }}>{d.editProfile}</button>
      {confirm ? (
        <div className="frame" role="alertdialog" aria-label={d.resetData}>
          <p style={{ margin: "0 0 12px", textAlign: "center", fontWeight: 600 }}>{d.resetConfirm}</p>
          <div className="row">
            <button className="btn maroon small grow" onClick={() => { store.resetRecord(); setConfirm(false); }}>{d.resetData}</button>
            <button className="btn small grow" onClick={() => setConfirm(false)}>{d.back}</button>
          </div>
        </div>
      ) : (
        <button className="btn ghost" onClick={() => setConfirm(true)}>{d.resetData}</button>
      )}
      <p className="on-bg-muted" style={{ textAlign: "center", fontSize: 12.5 }}>{f(d.about, { v: APP_VERSION })}</p>
    </div>
  );
}
