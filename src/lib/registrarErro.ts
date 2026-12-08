/**
 * Registro de erros que acontecem na tela dos usuários (tabela erros_sistema).
 * O super admin vê a lista em "Erros do sistema".
 *
 * Para não encher o banco: o mesmo erro só é enviado uma vez por sessão e no
 * máximo 20 erros por sessão. Erros de extensões do navegador são ignorados.
 */
import { supabase } from "@/integrations/supabase/client";

const enviados = new Set<string>();
let total = 0;
const LIMITE_SESSAO = 20;

const IGNORAR = [
  /ResizeObserver loop/i,
  /chrome-extension:\/\//i,
  /moz-extension:\/\//i,
  /Non-Error promise rejection captured/i,
  /AbortError/i,
  // O navegador (modo anônimo, antivírus, política da empresa, robôs) recusou instalar o
  // modo offline. O site funciona normalmente, só não fica disponível sem internet.
  /serviceWorker\.register|registerSW\.js/i,
  // Site atualizado com a aba aberta: o arquivo antigo da tela não existe mais.
  // O sistema recarrega sozinho na versão nova (lib/versaoNova.ts), não é defeito.
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i,
];

/** Robôs de busca (Google, Bing…) visitam o site com versões antigas guardadas e geram erros que nenhum usuário vê */
const ROBO = /bot|crawler|spider|crawling|HeadlessChrome|Lighthouse|Google-InspectionTool/i;

let contexto: { companyId: string | null; userId: string | null; email: string | null } = {
  companyId: null,
  userId: null,
  email: null,
};

/** Chamado pelo layout quando a empresa/usuário são conhecidos */
export function definirContextoErros(c: Partial<typeof contexto>) {
  contexto = { ...contexto, ...c };
}

export async function registrarErro(erro: unknown, origem = "tela", extra?: string) {
  try {
    const e = erro instanceof Error ? erro : new Error(typeof erro === "string" ? erro : JSON.stringify(erro));
    const mensagem = (e.message || "Erro desconhecido").slice(0, 1000);
    const detalhes = [e.stack, extra].filter(Boolean).join("\n\n").slice(0, 8000);
    if (IGNORAR.some((r) => r.test(mensagem) || r.test(detalhes))) return;
    if (ROBO.test(navigator.userAgent)) return;

    const chave = `${origem}|${mensagem}|${location.pathname}`;
    if (enviados.has(chave) || total >= LIMITE_SESSAO) return;
    enviados.add(chave);
    total++;

    await (supabase as any).from("erros_sistema").insert({
      mensagem,
      detalhes: detalhes || null,
      rota: (location.pathname + location.search).slice(0, 500),
      navegador: navigator.userAgent.slice(0, 300),
      origem,
      user_id: contexto.userId,
      user_email: contexto.email,
      company_id: contexto.companyId,
    });
  } catch {
    // Registrar o erro nunca pode causar outro erro na tela
  }
}

let instalado = false;
/** Captura erros que não foram tratados em nenhum lugar */
export function instalarCapturaDeErros() {
  if (instalado || typeof window === "undefined") return;
  instalado = true;
  window.addEventListener("error", (ev) => {
    registrarErro(ev.error || ev.message, "janela");
  });
  window.addEventListener("unhandledrejection", (ev) => {
    registrarErro(ev.reason, "promessa");
  });
}
