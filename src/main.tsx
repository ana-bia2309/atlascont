import { SpeedInsights } from "@vercel/speed-insights/react"
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { instalarCapturaDeErros } from "./lib/registrarErro";
import { recarregarPorVersao } from "./lib/versaoNova";

instalarCapturaDeErros();
// Arquivo de uma versão antiga do site não encontrado (o site foi publicado de novo
// com a aba aberta): busca a versão nova sozinho em vez de quebrar a tela.
window.addEventListener("vite:preloadError", (evento) => {
  if (recarregarPorVersao()) evento.preventDefault();
});
import "@tldraw/tldraw/tldraw.css";

createRoot(document.getElementById("root")!).render(
  <>
    <App />
    <SpeedInsights />
  </>
);
