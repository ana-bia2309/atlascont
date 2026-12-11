/**
 * Proteção de login (parte 2): identificação do aparelho e regra de inatividade.
 */

/** Tempo sem nenhum uso até o sistema encerrar a sessão sozinho. */
export const INATIVIDADE_MS = 24 * 60 * 60 * 1000;

/** Chave (no navegador) com o horário da última atividade — vale para todas as abas. */
export const CHAVE_ULTIMA_ATIVIDADE = "atlas_ultima_atividade";
const CHAVE_APARELHO = "atlas_aparelho";

/** Transforma o "user agent" do navegador em algo legível: "Chrome no Windows". */
export function descreverAparelho(ua: string | null | undefined): string {
  if (!ua) return "Aparelho desconhecido";
  const s = ua.toLowerCase();

  let sistema = "";
  if (/iphone/.test(s)) sistema = "iPhone";
  else if (/ipad/.test(s)) sistema = "iPad";
  else if (/android/.test(s)) sistema = "Android";
  else if (/windows/.test(s)) sistema = "Windows";
  else if (/cros/.test(s)) sistema = "Chromebook";
  else if (/mac os x|macintosh/.test(s)) sistema = "Mac";
  else if (/linux/.test(s)) sistema = "Linux";

  let navegador = "";
  if (/edg(e|a|ios)?\//.test(s)) navegador = "Edge";
  else if (/opr\/|opera/.test(s)) navegador = "Opera";
  else if (/samsungbrowser/.test(s)) navegador = "Samsung Internet";
  else if (/firefox|fxios/.test(s)) navegador = "Firefox";
  else if (/chrome|crios/.test(s)) navegador = "Chrome";
  else if (/safari/.test(s)) navegador = "Safari";
  else if (/expo|okhttp|cfnetwork|dart/.test(s)) navegador = "Aplicativo";

  if (navegador && sistema) return `${navegador} no ${sistema}`;
  if (navegador) return navegador;
  if (sistema) return `Navegador no ${sistema}`;
  return "Aparelho desconhecido";
}

/** Identificador aleatório deste navegador, guardado nele mesmo. */
export function chaveDoAparelho(): string | null {
  try {
    let chave = localStorage.getItem(CHAVE_APARELHO);
    if (!chave || chave.length < 8) {
      chave = (typeof crypto !== "undefined" && "randomUUID" in crypto)
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(CHAVE_APARELHO, chave);
    }
    return chave;
  } catch {
    return null;
  }
}

/** true quando já passou o tempo de inatividade desde a última atividade registrada. */
export function inativoDemais(ultimaAtividade: number | null, agora: number, limite = INATIVIDADE_MS): boolean {
  if (ultimaAtividade == null || !Number.isFinite(ultimaAtividade) || ultimaAtividade <= 0) return false;
  if (ultimaAtividade > agora) return false;
  return agora - ultimaAtividade >= limite;
}

/** Telas que ficam abertas sozinhas (TV da sala) e não contam como inatividade. */
export function telaSemInatividade(pathname: string): boolean {
  return pathname === "/modo-tv" || pathname.startsWith("/modo-tv/");
}
