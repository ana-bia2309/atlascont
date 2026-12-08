/**
 * Quando o site é publicado de novo, os arquivos antigos das telas deixam de existir.
 * Quem estava com o Atlas aberto e tenta abrir outra tela recebe
 * "Failed to fetch dynamically imported module". Não é um defeito: basta buscar a
 * versão nova. Aqui ficam a detecção desse caso e a atualização automática.
 */

const ERRO_VERSAO =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading (CSS )?chunk [\w-]+ failed|Unable to preload CSS/i;

/** O erro é só "o site mudou de versão enquanto estava aberto"? */
export function ehErroDeVersao(erro: unknown): boolean {
  const msg = erro instanceof Error ? erro.message : typeof erro === "string" ? erro : "";
  return ERRO_VERSAO.test(msg || "");
}

/** Intervalo mínimo entre duas recargas automáticas (evita ficar recarregando sem parar) */
export const INTERVALO_RECARGA_MS = 30_000;

export function podeRecarregar(agora: number, ultimaRecarga: number | null): boolean {
  return !ultimaRecarga || agora - ultimaRecarga >= INTERVALO_RECARGA_MS;
}

const CHAVE = "atlas-recarregou-em";

/**
 * Busca a versão nova de verdade: desliga o "modo aplicativo" antigo e apaga os
 * arquivos guardados no navegador (ele volta sozinho na próxima abertura) e recarrega.
 * Sem internet não apaga nada, para o sistema continuar abrindo offline.
 */
export async function atualizarParaVersaoNova(): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.onLine !== false) {
    try {
      const regs = (await navigator.serviceWorker?.getRegistrations()) || [];
      await Promise.all(regs.map((r) => r.unregister()));
    } catch { /* navegador sem modo aplicativo */ }
    try {
      const nomes = await caches.keys();
      await Promise.all(nomes.map((n) => caches.delete(n)));
    } catch { /* navegador sem cache */ }
  }
  window.location.reload();
}

/**
 * Recarrega sozinho, no máximo uma vez a cada 30 segundos.
 * Devolve true se vai recarregar; false se acabou de recarregar e não adiantou.
 */
export function recarregarPorVersao(): boolean {
  const agora = Date.now();
  let ultima: number | null = null;
  try { ultima = Number(sessionStorage.getItem(CHAVE)) || null; } catch { /* sem storage */ }
  if (!podeRecarregar(agora, ultima)) return false;
  try { sessionStorage.setItem(CHAVE, String(agora)); } catch { /* sem storage */ }
  void atualizarParaVersaoNova();
  return true;
}
