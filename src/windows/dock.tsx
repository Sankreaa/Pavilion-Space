import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "../styles/tokens.css";
import "../styles/shell.css";
import "../styles/dock-window.css";
import { Dock } from "../components/dock/Dock";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <div className="dock-window">
      <Dock />
    </div>
  </StrictMode>,
);
