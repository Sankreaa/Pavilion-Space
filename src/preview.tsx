import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "./styles/tokens.css";
import "./styles/shell.css";
import "./styles/preview.css";
import { TopBar } from "./components/topbar/TopBar";
import { Dock } from "./components/dock/Dock";

function PreviewDesktop() {
  return (
    <div className="preview-desktop">
      <div className="preview-panels">
        <div className="preview-panel" />
        <div className="preview-panel preview-panel--center">
          <span>Taruh wallpaper kamu di sini</span>
        </div>
        <div className="preview-panel" />
      </div>

      <div className="preview-topbar-slot">
        <TopBar />
      </div>
      <div className="preview-dock-slot">
        <Dock />
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PreviewDesktop />
  </StrictMode>,
);
