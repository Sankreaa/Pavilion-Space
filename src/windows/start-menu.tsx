import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "../styles/tokens.css";
import "../styles/startmenu.css";
import { StartMenuWindow } from "../components/startmenu/StartMenuWindow";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <StartMenuWindow />
  </StrictMode>,
);
