/**
 * O Supabase devolve no máximo 1.000 linhas por consulta. Sem isso, telas e relatórios que
 * carregam "tudo" (lista de O.S., materiais, gastos…) cortariam dados sem avisar quando a
 * empresa crescer. Este "fetch" busca as páginas seguintes sozinho e junta o resultado.
 *
 * Só age em leituras (GET) de tabelas que voltaram exatamente com o limite de linhas e
 * que não pediram limite/paginação próprios. Todo o resto passa direto, sem mudança.
 */
export const LIMITE_SERVIDOR = 1000;
const MAXIMO_TOTAL = 100_000;

type Fetch = typeof fetch;

export function criarFetchSemLimite(fetchBase: Fetch = fetch): Fetch {
  return async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const metodo = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (metodo !== "GET" || !url.includes("/rest/v1/") || url.includes("/rest/v1/rpc/")) return fetchBase(input, init);

    const params = new URL(url).searchParams;
    if (params.has("limit") || params.has("offset")) return fetchBase(input, init);

    const cabecalhos = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    const aceita = cabecalhos.get("Accept") || "";
    if (cabecalhos.has("Range") || aceita.includes("vnd.pgrst.object") || aceita.includes("text/csv")) return fetchBase(input, init);

    const primeira = await fetchBase(input, init);
    if (!primeira.ok) return primeira;
    let dados: unknown;
    try { dados = await primeira.clone().json(); } catch { return primeira; }
    if (!Array.isArray(dados) || dados.length < LIMITE_SERVIDOR) return primeira;

    let todos = dados;
    for (let inicio = dados.length; inicio < MAXIMO_TOTAL; inicio += LIMITE_SERVIDOR) {
      const proxima = new URL(url);
      proxima.searchParams.set("offset", String(inicio));
      proxima.searchParams.set("limit", String(LIMITE_SERVIDOR));
      let resp: Response;
      try { resp = await fetchBase(proxima.toString(), init); } catch { break; }
      if (!resp.ok) break;
      const pagina = await resp.json();
      if (!Array.isArray(pagina) || pagina.length === 0) break;
      todos = todos.concat(pagina);
      if (pagina.length < LIMITE_SERVIDOR) break;
    }
    const h = new Headers(primeira.headers);
    h.delete("content-length");
    return new Response(JSON.stringify(todos), { status: primeira.status, statusText: primeira.statusText, headers: h });
  };
}
