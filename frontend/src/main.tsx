import { QueryClientProvider } from "@tanstack/react-query";
import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./styles.css";
import { applyTheme, getTheme } from "./lib/theme";
import { queryClient } from "./os/kernel/query";
applyTheme(getTheme());

// Routes are lazy (Phase 0): /os does not download the landing page's three.js/gsap story, and vice versa.
const Landing = lazy(() => import("./landing/Landing"));
const Desktop = lazy(() => import("./os/Desktop"));
const TwinPage = lazy(() => import("./twin/TwinPage"));

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Suspense fallback={<div className="route-loading" aria-busy="true" />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/os" element={<Desktop />} />
            <Route path="/twin" element={<TwinPage />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);
