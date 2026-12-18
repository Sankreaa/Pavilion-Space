import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "../styles/tokens.css";
import "../styles/shell.css";
import { TopBar } from "../components/topbar/TopBar";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TopBar />
  </StrictMode>,
);
