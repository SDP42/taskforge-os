import { QueryClientProvider } from "@tanstack/react-query";
import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./design/fonts";
import "./design/tokens.css";
import "./styles.css";
import { applyTheme, getTheme } from "./lib/theme";
import { queryClient } from "./kernel/query";
applyTheme(getTheme());

// Routes are lazy (Phase 0): /os does not download the landing page's three.js/gsap story, and vice versa.
const Landing = lazy(() => import("./landing/Landing"));
const Shell = lazy(() => import("./shell/Shell"));   // The Foundry shell (docs/16 §5)
const TwinPage = lazy(() => import("./twin/TwinPage"));
const Kit = lazy(() => import("./design/Kit"));   // Foundry kit review page (Phase A)

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Suspense fallback={<div className="route-loading" aria-busy="true" />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/os" element={<Shell />} />
            <Route path="/twin" element={<TwinPage />} />
            <Route path="/kit" element={<Kit />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);
