import { SpeedInsights } from "@vercel/speed-insights/react"
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { instalarCapturaDeErros } from "./lib/registrarErro";

instalarCapturaDeErros();
import "@tldraw/tldraw/tldraw.css";

createRoot(document.getElementById("root")!).render(
  <>
    <App />
    <SpeedInsights />
  </>
);
