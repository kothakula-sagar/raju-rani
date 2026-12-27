import { useState } from "react";
import { createRoot } from "react-dom/client";
import { prepareOutcomeSounds, sfx, useInteractionSounds } from "../src/sound";
import { store } from "../src/store";
function Fixture() {
  const [ready, setReady] = useState(false);
  useInteractionSounds();
  return <div>
    <button onClick={() => { void prepareOutcomeSounds().then(() => setReady(true)); }}>Prepare</button>
    <p>{ready ? "Prepared" : "Waiting"}</p>
    <button onClick={sfx.fail}>Wrong</button><button onClick={sfx.success}>Correct</button><button onClick={sfx.victory}>Win</button><button onClick={sfx.donga}>Donga</button>
    <button onClick={() => store.setSettings({ sound: false })}>Mute</button>
    <button onClick={() => store.setSettings({ sound: true })}>Unmute</button>
    <button onClick={() => store.setSettings({ volume: 0.25 })}>Quarter volume</button>
  </div>;
}
createRoot(document.getElementById("root")!).render(<Fixture/>);
