import { describe, expect, it, vi } from "vitest";
import { criarFetchSemLimite, LIMITE_SERVIDOR } from "@/lib/buscaCompleta";

const linhas = (n: number, inicio = 0) => Array.from({ length: n }, (_, i) => ({ id: inicio + i }));

function servidorFalso(total: number) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const ini = Number(new URL(String(input)).searchParams.get("offset") || 0);
    const qtd = Math.max(0, Math.min(LIMITE_SERVIDOR, total - ini));
    return new Response(JSON.stringify(linhas(qtd, ini)), { status: 200, headers: { "Content-Type": "application/json" } });
  });
}

const URL_TABELA = "https://x.supabase.co/rest/v1/ordens_servico?select=*";

describe("busca sem o limite de 1.000 linhas", () => {
  it("junta todas as páginas quando há mais de 1.000 linhas", async () => {
    const base = servidorFalso(2500);
    const r = await criarFetchSemLimite(base as unknown as typeof fetch)(URL_TABELA, { method: "GET" });
    const dados = await r.json();
    expect(dados).toHaveLength(2500);
    expect(dados[2499].id).toBe(2499);
    expect(base).toHaveBeenCalledTimes(3);
  });

  it("não faz nada a mais quando cabe numa página", async () => {
    const base = servidorFalso(300);
    const r = await criarFetchSemLimite(base as unknown as typeof fetch)(URL_TABELA, { method: "GET" });
    expect(await r.json()).toHaveLength(300);
    expect(base).toHaveBeenCalledTimes(1);
  });

  it("respeita quem pediu limite, registro único, gravação ou funções", async () => {
    const base = servidorFalso(5000);
    const f = criarFetchSemLimite(base as unknown as typeof fetch);
    await f(URL_TABELA + "&limit=10", { method: "GET" });
    await f(URL_TABELA, { method: "GET", headers: { Accept: "application/vnd.pgrst.object+json" } });
    await f(URL_TABELA, { method: "POST", body: "{}" });
    await f("https://x.supabase.co/rest/v1/rpc/funcao", { method: "GET" });
    expect(base).toHaveBeenCalledTimes(4);
  });
});
