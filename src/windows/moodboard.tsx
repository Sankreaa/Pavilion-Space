import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "../styles/tokens.css";
import "../styles/shell.css";
import "../styles/moodboard.css";
import { MoodboardWindow } from "../components/moodboard/MoodboardWindow";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MoodboardWindow />
  </StrictMode>,
);
