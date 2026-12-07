import { lazy, type ComponentType } from "react";

const CHAVE = "atlas-recarregou-por-versao";

/**
 * Carrega uma tela só quando ela é aberta (deixa a entrada do sistema bem mais leve).
 * Se o site foi atualizado enquanto a pessoa estava com ele aberto, o arquivo antigo
 * da tela deixa de existir: nesse caso a página recarrega uma vez para pegar a versão nova.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- mesmo tipo usado pelo React.lazy
export function lazyPage<T extends ComponentType<any>>(carregar: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      const modulo = await carregar();
      try { sessionStorage.removeItem(CHAVE); } catch { /* sem storage */ }
      return modulo;
    } catch (erro) {
      let jaRecarregou = false;
      try { jaRecarregou = sessionStorage.getItem(CHAVE) === "1"; } catch { /* sem storage */ }
      if (!jaRecarregou) {
        try { sessionStorage.setItem(CHAVE, "1"); } catch { /* sem storage */ }
        window.location.reload();
        return new Promise<{ default: T }>(() => {});
      }
      throw erro;
    }
  });
}
