/**
 * Importação de ativos por planilha — regras puras (sem banco), testáveis.
 *
 * Fluxo: a tela lê o arquivo, chama `analisarPlanilha` com o que já existe
 * (unidades e códigos cadastrados) e mostra o resultado linha a linha antes
 * de gravar qualquer coisa.
 */

export type CampoAtivo = {
  campo: string;
  titulo: string;
  apelidos: string[];
  tipo: "texto" | "numero" | "inteiro" | "data" | "status" | "unidade";
  exemplo: string;
  ajuda?: string;
  obrigatorio?: boolean;
};

/** Colunas aceitas na planilha. O título é o que vai no modelo; os apelidos são outras formas de escrever. */
export const CAMPOS_ATIVO: CampoAtivo[] = [
  { campo: "nome", titulo: "Nome", apelidos: ["nome do equipamento", "equipamento", "nome do ativo"], tipo: "texto", exemplo: "Split Hi-Wall Sala 280", obrigatorio: true, ajuda: "Obrigatório para equipamentos novos." },
  { campo: "codigo_identificacao", titulo: "Código", apelidos: ["codigo", "cod", "tag", "codigo identificacao", "codigo de identificacao"], tipo: "texto", exemplo: "EQ-001", ajuda: "Se o código já existir, o equipamento é atualizado em vez de duplicado." },
  { campo: "bloco", titulo: "Unidade", apelidos: ["bloco", "unidade de manutencao", "predio", "edificio", "unidade"], tipo: "unidade", exemplo: "Bloco K", ajuda: "Nome ou código da unidade de manutenção." },
  { campo: "area_pavimento", titulo: "Pavimento", apelidos: ["area pavimento", "area/pavimento"], tipo: "texto", exemplo: "2º Pavimento" },
  { campo: "andar", titulo: "Andar", apelidos: [], tipo: "texto", exemplo: "2" },
  { campo: "sala", titulo: "Sala", apelidos: [], tipo: "texto", exemplo: "280" },
  { campo: "identificacao_ambiente", titulo: "Ambiente", apelidos: ["identificacao ambiente", "identificacao do ambiente", "local"], tipo: "texto", exemplo: "Sala de reunião 280" },
  { campo: "grupo_areas", titulo: "Grupo de áreas", apelidos: ["grupo areas", "ala"], tipo: "texto", exemplo: "Ala Sul" },
  { campo: "tipo_atividade", titulo: "Tipo de atividade", apelidos: ["atividade"], tipo: "texto", exemplo: "Escritório" },
  { campo: "sistema", titulo: "Sistema", apelidos: [], tipo: "texto", exemplo: "Ar-condicionado" },
  { campo: "tipo", titulo: "Tipo", apelidos: ["tipo de equipamento", "tipo equipamento"], tipo: "texto", exemplo: "Hi-wall" },
  { campo: "grupo_equipamentos", titulo: "Grupo", apelidos: ["grupo de equipamentos", "grupo equipamentos"], tipo: "texto", exemplo: "Climatização" },
  { campo: "categoria", titulo: "Categoria", apelidos: [], tipo: "texto", exemplo: "Climatização" },
  { campo: "marca", titulo: "Marca", apelidos: ["fabricante"], tipo: "texto", exemplo: "Carrier" },
  { campo: "modelo", titulo: "Modelo", apelidos: [], tipo: "texto", exemplo: "42LUQA012515LC" },
  { campo: "numero_serie", titulo: "Número de série", apelidos: ["numero serie", "n serie", "no de serie", "n de serie", "serie", "serial"], tipo: "texto", exemplo: "SN123456" },
  { campo: "patrimonio", titulo: "Patrimônio", apelidos: ["n patrimonio", "numero patrimonio", "numero do patrimonio"], tipo: "texto", exemplo: "PAT-0001" },
  { campo: "capacidade_btu", titulo: "Capacidade (BTU)", apelidos: ["capacidade", "btu", "btus", "capacidade btu"], tipo: "numero", exemplo: "12000" },
  { campo: "potencia", titulo: "Potência (W)", apelidos: ["potencia", "potencia w"], tipo: "numero", exemplo: "1500" },
  { campo: "tensao", titulo: "Tensão (V)", apelidos: ["tensao", "voltagem", "tensao v"], tipo: "numero", exemplo: "220" },
  { campo: "corrente", titulo: "Corrente (A)", apelidos: ["corrente", "corrente a", "amperagem"], tipo: "numero", exemplo: "5,5" },
  { campo: "area_climatizada", titulo: "Área climatizada (m²)", apelidos: ["area climatizada", "area climatizada m2"], tipo: "numero", exemplo: "30" },
  { campo: "carga_termica", titulo: "Carga térmica", apelidos: ["carga termica"], tipo: "numero", exemplo: "15000" },
  { campo: "ocupantes_fixos", titulo: "Ocupantes fixos", apelidos: [], tipo: "inteiro", exemplo: "10" },
  { campo: "ocupantes_flutuantes", titulo: "Ocupantes flutuantes", apelidos: [], tipo: "inteiro", exemplo: "5" },
  { campo: "valor_reposicao", titulo: "Valor de reposição (R$)", apelidos: ["valor reposicao", "valor de reposicao", "valor"], tipo: "numero", exemplo: "3500,00" },
  { campo: "data_instalacao", titulo: "Data de instalação", apelidos: ["data instalacao", "instalacao", "instalado em"], tipo: "data", exemplo: "15/01/2024", ajuda: "dd/mm/aaaa" },
  { campo: "responsavel_tecnico", titulo: "Responsável técnico", apelidos: ["responsavel", "responsavel tecnico"], tipo: "texto", exemplo: "Eng. Maria Souza" },
  { campo: "status", titulo: "Situação", apelidos: ["status", "situacao"], tipo: "status", exemplo: "Ativo", ajuda: "Ativo, Inativo ou Manutenção. Em branco = Ativo." },
  { campo: "observacoes", titulo: "Observações", apelidos: ["obs", "observacao"], tipo: "texto", exemplo: "" },
];

/** Tira acentos, asteriscos e símbolos; deixa minúsculo e com espaços simples. */
export function normalizar(texto: unknown): string {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[º°ª]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const MAPA_COLUNAS: Map<string, CampoAtivo> = (() => {
  const m = new Map<string, CampoAtivo>();
  for (const c of CAMPOS_ATIVO) {
    for (const nome of [c.titulo, c.campo, ...c.apelidos]) {
      const k = normalizar(nome);
      if (k && !m.has(k)) m.set(k, c);
    }
  }
  return m;
})();

/** Descobre qual campo do sistema corresponde ao título de uma coluna. */
export function campoDaColuna(titulo: string): CampoAtivo | undefined {
  return MAPA_COLUNAS.get(normalizar(titulo));
}

/** Converte "12.000", "5,5", "R$ 3.500,00" ou 12000 em número. Retorna NaN se não der. */
export function lerNumero(valor: unknown): number {
  if (typeof valor === "number") return valor;
  let s = String(valor ?? "").trim().replace(/R\$|\s/gi, "");
  if (!s) return NaN;
  if (s.includes(",") && s.includes(".")) s = s.replace(/\./g, "").replace(",", ".");
  else if (s.includes(",")) s = s.replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Converte data do Excel, "dd/mm/aaaa", "dd-mm-aa" ou "aaaa-mm-dd" em "aaaa-mm-dd". Retorna null se inválida. */
export function lerData(valor: unknown): string | null {
  if (valor instanceof Date) {
    if (isNaN(valor.getTime())) return null;
    return `${valor.getFullYear()}-${pad(valor.getMonth() + 1)}-${pad(valor.getDate())}`;
  }
  if (typeof valor === "number") {
    if (valor < 1 || valor > 80000) return null;
    const d = new Date(Math.round((valor - 25569) * 86400 * 1000));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  const s = String(valor ?? "").trim();
  let a: number, m: number, d: number;
  let r = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (r) { a = +r[1]; m = +r[2]; d = +r[3]; }
  else {
    r = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
    if (!r) return null;
    d = +r[1]; m = +r[2]; a = +r[3];
    if (a < 100) a += a >= 70 ? 1900 : 2000;
  }
  const dt = new Date(a, m - 1, d);
  if (dt.getFullYear() !== a || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return `${a}-${pad(m)}-${pad(d)}`;
}

export function lerSituacao(valor: unknown): string | null {
  const v = normalizar(valor);
  if (!v) return null;
  if (["ativo", "ativa", "em uso", "em operacao", "operando", "funcionando"].includes(v)) return "ativo";
  if (["inativo", "inativa", "desativado", "fora de uso", "desligado"].includes(v)) return "inativo";
  if (["manutencao", "em manutencao", "parado", "quebrado", "com defeito"].includes(v)) return "manutenção";
  return null;
}

export type UnidadeExistente = { id: string; nome: string | null; codigo?: string | null };

export type LinhaAnalisada = {
  /** Número da linha na planilha (cabeçalho = 1) */
  linha: number;
  acao: "novo" | "atualizar" | "erro";
  nome: string;
  codigo: string | null;
  /** Campos prontos para gravar (sem company_id) */
  dados: Record<string, string | number | null>;
  /** Unidade que não existe e será cadastrada */
  unidadeNova: string | null;
  /** Id do ativo existente, quando é atualização */
  ativoId: string | null;
  problemas: string[];
  avisos: string[];
};

export type ResultadoAnalise = {
  linhas: LinhaAnalisada[];
  colunasReconhecidas: { coluna: string; titulo: string }[];
  colunasIgnoradas: string[];
  unidadesNovas: string[];
  totais: { novos: number; atualizar: number; erros: number };
};

export type ContextoAnalise = {
  unidades: UnidadeExistente[];
  /** código (minúsculo) → id do ativo já cadastrado */
  codigosExistentes: Map<string, string>;
  /** Se verdadeiro, unidades que não existem serão cadastradas; senão a linha dá erro */
  criarUnidades: boolean;
};

/**
 * Analisa todas as linhas lidas da planilha (objetos coluna → valor) e diz,
 * para cada uma, se vira equipamento novo, atualização ou erro.
 */
export function analisarPlanilha(rows: Record<string, unknown>[], ctx: ContextoAnalise): ResultadoAnalise {
  const colunas = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  const reconhecidas: { coluna: string; titulo: string }[] = [];
  const ignoradas: string[] = [];
  const mapa = new Map<string, CampoAtivo>();
  const usados = new Set<string>();
  for (const col of colunas) {
    if (/^__EMPTY/.test(col)) continue;
    const c = campoDaColuna(col);
    if (c && !usados.has(c.campo)) { mapa.set(col, c); usados.add(c.campo); reconhecidas.push({ coluna: col, titulo: c.titulo }); }
    else ignoradas.push(col);
  }

  const unidadePorChave = new Map<string, UnidadeExistente>();
  for (const u of ctx.unidades) {
    if (u.nome) unidadePorChave.set(normalizar(u.nome), u);
    if (u.codigo) unidadePorChave.set(normalizar(u.codigo), u);
  }

  const codigosNaPlanilha = new Map<string, number>();
  const unidadesNovas = new Map<string, string>();
  const linhas: LinhaAnalisada[] = [];

  rows.forEach((row, i) => {
    const linha = i + 2;
    const valores = Array.from(mapa.entries()).map(([col, c]) => [c, row[col]] as const);
    if (valores.every(([, v]) => String(v ?? "").trim() === "")) return; // linha vazia

    const dados: Record<string, string | number | null> = {};
    const problemas: string[] = [];
    const avisos: string[] = [];
    let unidadeNova: string | null = null;

    for (const [c, bruto] of valores) {
      const texto = bruto instanceof Date ? "" : String(bruto ?? "").trim();
      if (!(bruto instanceof Date) && texto === "") continue;
      switch (c.tipo) {
        case "texto":
          dados[c.campo] = texto;
          break;
        case "numero":
        case "inteiro": {
          const n = lerNumero(bruto);
          if (isNaN(n)) problemas.push(`${c.titulo}: "${texto}" não é um número`);
          else if (c.tipo === "inteiro" && !Number.isInteger(n)) problemas.push(`${c.titulo}: use número inteiro`);
          else dados[c.campo] = n;
          break;
        }
        case "data": {
          const d = lerData(bruto);
          if (!d) problemas.push(`${c.titulo}: "${texto}" não é uma data válida (use dd/mm/aaaa)`);
          else dados[c.campo] = d;
          break;
        }
        case "status": {
          const s = lerSituacao(bruto);
          if (!s) problemas.push(`Situação "${texto}" não reconhecida (use Ativo, Inativo ou Manutenção)`);
          else dados.status = s;
          break;
        }
        case "unidade": {
          const u = unidadePorChave.get(normalizar(texto));
          if (u) dados.bloco_id = u.id;
          else if (ctx.criarUnidades) {
            unidadeNova = unidadesNovas.get(normalizar(texto)) ?? texto;
            unidadesNovas.set(normalizar(texto), unidadeNova);
            avisos.push(`Unidade "${texto}" será cadastrada`);
          } else problemas.push(`Unidade "${texto}" não está cadastrada`);
          break;
        }
      }
    }

    const codigo = (dados.codigo_identificacao as string) || null;
    const nome = (dados.nome as string) || "";
    let ativoId: string | null = null;
    if (codigo) {
      const chave = codigo.toLowerCase();
      const anterior = codigosNaPlanilha.get(chave);
      if (anterior) problemas.push(`Código "${codigo}" repetido (já aparece na linha ${anterior})`);
      else codigosNaPlanilha.set(chave, linha);
      ativoId = ctx.codigosExistentes.get(chave) ?? null;
    }
    if (!ativoId && !nome) problemas.push("Falta o nome do equipamento");
    if (!ativoId && !dados.status) dados.status = "ativo";
    if (nome.length > 200) problemas.push("Nome muito longo (máx. 200 caracteres)");

    linhas.push({
      linha,
      acao: problemas.length ? "erro" : ativoId ? "atualizar" : "novo",
      nome: nome || codigo || `Linha ${linha}`,
      codigo,
      dados,
      unidadeNova: problemas.length ? null : unidadeNova,
      ativoId,
      problemas,
      avisos,
    });
  });

  const usadas = new Set(linhas.filter((l) => l.unidadeNova).map((l) => normalizar(l.unidadeNova)));
  return {
    linhas,
    colunasReconhecidas: reconhecidas,
    colunasIgnoradas: ignoradas,
    unidadesNovas: Array.from(unidadesNovas.entries()).filter(([k]) => usadas.has(k)).map(([, v]) => v),
    totais: {
      novos: linhas.filter((l) => l.acao === "novo").length,
      atualizar: linhas.filter((l) => l.acao === "atualizar").length,
      erros: linhas.filter((l) => l.acao === "erro").length,
    },
  };
}

/** Divide uma lista em pedaços de `tamanho` itens. */
export function emLotes<T>(lista: T[], tamanho: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < lista.length; i += tamanho) out.push(lista.slice(i, i + tamanho));
  return out;
}
