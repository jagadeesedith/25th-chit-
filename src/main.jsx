import React from "react";
import { createRoot } from "react-dom/client";
import CloudApp from "./CloudApp.jsx";
import PublicHistory from "./components/PublicHistory.jsx";
import "./styles.css";
import "./premium.css";

const shareToken = new URLSearchParams(window.location.search).get("share");

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {shareToken ? <PublicHistory token={shareToken} /> : <CloudApp />}
  </React.StrictMode>,
);
