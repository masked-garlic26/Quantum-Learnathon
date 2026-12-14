import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./ui/tokens.css";
import "./ui/controls.css";
import { installGrain } from "./ui/grainTile";
import { PageGrain } from "./ui/Grain";
import { Lab } from "./ui/Lab";
import { Player } from "./film/Player";
import { SCENES } from "./scenes";
import { installSound } from "./sound/engine";
import { Notes } from "./notes/Notes";
import { startMeters } from "./scenes/noise/meterStore";

installGrain();
installSound();
// Scene 5's meters: real trials, worked out in the background as the app loads.
startMeters();

function App() {
  // /lab is the development test page for the building blocks (steps 1.1, 1.2).
  if (location.pathname === "/lab") return <Lab />;
  // /notes is the presenter page, opened in a second window (section 10).
  if (location.pathname === "/notes") return <Notes />;
  const loop = new URLSearchParams(location.search).has("loop");
  return <Player scenes={SCENES} loop={loop} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    <PageGrain />
  </StrictMode>,
);
