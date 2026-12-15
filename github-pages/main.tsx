import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HistoricalGlobePrototype } from "../src/components/prototype/HistoricalGlobePrototype";
import "../src/styles.css";

const root = document.getElementById("root");

if (!root) throw new Error("页面入口加载失败");

createRoot(root).render(
  <StrictMode>
    <HistoricalGlobePrototype homeHref={null} />
  </StrictMode>,
);
