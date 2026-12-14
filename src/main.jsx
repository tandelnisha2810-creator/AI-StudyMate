import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./styles/theme.css";
import "./styles/visibility-fix.css";
import { initThemeToggle } from "./theme-toggle";
import App from "./App.jsx";

initThemeToggle();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
