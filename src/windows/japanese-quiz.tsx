import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "../styles/tokens.css";
import "../styles/shell.css";
import { JapaneseQuizPopup } from "../components/japanese/JapaneseQuizPopup";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <JapaneseQuizPopup />
  </StrictMode>,
);
