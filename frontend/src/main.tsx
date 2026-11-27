import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import Landing from "./landing/Landing";
import Desktop from "./os/Desktop";
import TwinPage from "./twin/TwinPage";
import "./styles.css";
import { applyTheme, getTheme } from "./lib/theme";
applyTheme(getTheme());

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/os" element={<Desktop />} />
        <Route path="/twin" element={<TwinPage />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);
