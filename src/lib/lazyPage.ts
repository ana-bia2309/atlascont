import { lazy, type ComponentType } from "react";
import { recarregarPorVersao } from "@/lib/versaoNova";

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Carrega uma tela só quando ela é aberta (deixa a entrada do sistema bem mais leve).
 * Se o arquivo da tela não vier (internet oscilou, ou o site foi atualizado enquanto
 * a pessoa estava com ele aberto):
 *   1. tenta de novo duas vezes, com uma pequena pausa;
 *   2. se ainda falhar, busca a versão nova do site e recarrega sozinho;
 *   3. se mesmo assim não abrir, a tela mostra "Saiu uma nova versão — Atualizar agora".
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- mesmo tipo usado pelo React.lazy
export function lazyPage<T extends ComponentType<any>>(carregar: () => Promise<{ default: T }>) {
  return lazy(async () => {
    let ultimoErro: unknown;
    for (const pausa of [0, 800, 2000]) {
      if (pausa) await esperar(pausa);
      try {
        return await carregar();
      } catch (erro) {
        ultimoErro = erro;
      }
    }
    if (recarregarPorVersao()) return new Promise<{ default: T }>(() => {});
    throw ultimoErro;
  });
}
