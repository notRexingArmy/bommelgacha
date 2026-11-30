import React from "react";
import ReactDOM from "react-dom/client";
import "./i18n";
import "./index.css";
import "./config/cosmetics.css";
import { ErrorBoundary } from "@/app/ErrorBoundary";
import { Providers } from "@/app/Providers";
import { App } from "@/app/App";
import { lockPortraitOrientation } from "@/utils/platform";

lockPortraitOrientation();

const syncWindowVisibility = () => {
  document.documentElement.classList.toggle("window-hidden", document.hidden);
};
document.addEventListener("visibilitychange", syncWindowVisibility);
syncWindowVisibility();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <Providers>
        <App />
      </Providers>
    </ErrorBoundary>
  </React.StrictMode>,
);