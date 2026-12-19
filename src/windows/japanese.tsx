import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "../styles/tokens.css";
import "../styles/shell.css";
import { JapaneseWindow } from "../components/japanese/JapaneseWindow";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <JapaneseWindow />
  </StrictMode>,
);
