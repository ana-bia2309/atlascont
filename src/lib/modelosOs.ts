/**
 * Modelos de O.S.: serviços que se repetem, cadastrados uma vez e usados para
 * preencher uma O.S. nova com um clique ("Usar modelo").
 */

export const PRIORIDADES_OS = ["Baixa", "Média", "Alta", "Crítica"];
export const TIPOS_SERVICO_OS = ["Elétrica", "Hidráulica", "Civil", "Climatização", "Outros"];
export const NATUREZAS_SERVICO_OS = ["Instalação", "Manutenção"];

export type MaterialModelo = {
  material_id: string | null;
  nome_material: string;
  unidade: string;
  quantidade: number;
  custo_unitario: number;
};

export type ModeloOS = {
  id: string;
  nome: string;
  descricao: string | null;
  tipo_servico: string | null;
  natureza_servico: string | null;
  prioridade: string | null;
  prazo_dias: number | null;
  atividades: string[];
  materiais: MaterialModelo[];
  vezes_usado: number;
  ativo: boolean;
};

/** Campos do formulário de O.S. que um modelo preenche */
export type CamposOS = {
  tipoServico: string;
  naturezaServico: string;
  prioridade: string;
  observacoes: string;
  prazo: Date | undefined;
};

export function somarDias(data: Date, dias: number): Date {
  const d = new Date(data.getFullYear(), data.getMonth(), data.getDate());
  d.setDate(d.getDate() + dias);
  return d;
}

/**
 * Preenche a O.S. com o modelo. Só troca o que o modelo define; a descrição do modelo
 * é somada ao que já estava escrito (ex.: o texto que veio do chamado) em vez de apagá-lo.
 */
export function aplicarModelo(modelo: ModeloOS, atual: CamposOS, hoje: Date): CamposOS {
  const descricao = (modelo.descricao || "").trim();
  const obsAtual = atual.observacoes.trim();
  let observacoes = atual.observacoes;
  if (descricao) {
    if (!obsAtual) observacoes = descricao;
    else if (!obsAtual.includes(descricao)) observacoes = `${obsAtual}\n\n${descricao}`;
  }
  return {
    tipoServico: modelo.tipo_servico || atual.tipoServico,
    naturezaServico: modelo.natureza_servico || atual.naturezaServico,
    prioridade: modelo.prioridade || atual.prioridade,
    observacoes,
    prazo: modelo.prazo_dias != null ? somarDias(hoje, modelo.prazo_dias) : atual.prazo,
  };
}

/** Lê os materiais guardados no modelo, descartando linhas incompletas */
export function normalizarMateriais(valor: unknown): MaterialModelo[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .map((m: any) => ({
      material_id: m?.material_id || null,
      nome_material: String(m?.nome_material || "").trim(),
      unidade: String(m?.unidade || "un").trim() || "un",
      quantidade: Number(m?.quantidade) > 0 ? Number(m.quantidade) : 1,
      custo_unitario: Number(m?.custo_unitario) >= 0 ? Number(m?.custo_unitario) || 0 : 0,
    }))
    .filter((m) => m.nome_material.length > 0);
}

/** "Uma atividade por linha" → lista limpa, sem linhas vazias nem repetidas */
export function linhasParaAtividades(texto: string): string[] {
  const vistas = new Set<string>();
  const lista: string[] = [];
  for (const linha of texto.split(/\r?\n/)) {
    const t = linha.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim();
    if (!t || vistas.has(t.toLowerCase())) continue;
    vistas.add(t.toLowerCase());
    lista.push(t.slice(0, 200));
  }
  return lista;
}

export function custoMateriais(materiais: MaterialModelo[]): number {
  return Math.round(materiais.reduce((s, m) => s + m.quantidade * m.custo_unitario, 0) * 100) / 100;
}

/** Resumo curto para os cartões: "Climatização · Média · prazo 3 dias" */
export function resumoModelo(m: Pick<ModeloOS, "tipo_servico" | "prioridade" | "prazo_dias">): string {
  const partes: string[] = [];
  if (m.tipo_servico) partes.push(m.tipo_servico);
  if (m.prioridade) partes.push(`prioridade ${m.prioridade.toLowerCase()}`);
  if (m.prazo_dias != null) partes.push(m.prazo_dias === 0 ? "prazo no mesmo dia" : m.prazo_dias === 1 ? "prazo 1 dia" : `prazo ${m.prazo_dias} dias`);
  return partes.join(" · ");
}

/** Monta um modelo a partir de uma O.S. já feita ("Salvar como modelo") */
export function modeloDaOS(
  os: { tipo_servico?: string | null; natureza_servico?: string | null; prioridade?: string | null; observacoes?: string | null; created_at?: string | null; prazo?: string | null },
  materiais: { material_id?: string | null; nome_material: string; unidade?: string | null; quantidade: number; custo_unitario: number }[],
  atividades: { nome: string }[],
) {
  let prazo_dias: number | null = null;
  if (os.prazo && os.created_at) {
    const inicio = new Date(os.created_at);
    const fim = new Date(`${os.prazo.slice(0, 10)}T00:00:00`);
    const dias = Math.round((fim.getTime() - new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate()).getTime()) / 86_400_000);
    if (dias >= 0 && dias <= 365) prazo_dias = dias;
  }
  return {
    descricao: (os.observacoes || "").trim() || null,
    tipo_servico: os.tipo_servico || null,
    natureza_servico: os.natureza_servico || null,
    prioridade: os.prioridade || null,
    prazo_dias,
    atividades: linhasParaAtividades(atividades.map((a) => a.nome).join("\n")),
    materiais: normalizarMateriais(materiais),
  };
}
