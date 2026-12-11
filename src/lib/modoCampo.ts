/**
 * Modo campo: o técnico trabalha nas O.S. dele sem internet.
 * Este arquivo tem só regras puras (sem banco, sem navegador), para poderem ser testadas.
 * O armazenamento no celular e o envio ficam em modoCampoArmazenamento.ts.
 */

export type CampoAtividade = {
  id: string;
  nome: string | null;
  status: string | null;
  responsavel: string | null;
  timer_status: string | null;
  timer_total_seconds: number;
  timer_started_at: string | null;
  data_inicio: string | null;
  data_termino: string | null;
};

export type CampoMaterialLancado = {
  id: string;
  nome_material: string;
  quantidade: number;
  unidade: string | null;
  pendente?: boolean;
};

export type CampoComentario = {
  id: string;
  texto: string;
  autor_nome: string | null;
  created_at: string;
  pendente?: boolean;
};

export type CampoOS = {
  id: string;
  codigo_os: string | null;
  titulo: string | null;
  descricao: string | null;
  observacoes: string | null;
  status: string | null;
  prioridade: string | null;
  prazo: string | null;
  orcamento_status: string | null;
  /** Técnico é o responsável principal da O.S. (controla o cronômetro de todas as atividades) */
  sou_responsavel?: boolean;
  local: string | null;
  equipamento: string | null;
  exige_fotos: boolean;
  fotos: { antes: number; depois: number; total: number };
  atividades: CampoAtividade[];
  materiais: CampoMaterialLancado[];
  comentarios: CampoComentario[];
  /** Fotos tiradas sem internet, ainda no celular */
  fotosPendentes?: { id: string; momento: MomentoFoto }[];
  /** Finalização registrada sem internet, esperando envio */
  finalizacaoPendente?: boolean;
};

export type CampoItemCatalogo = {
  id: string;
  codigo: string | null;
  descricao: string;
  unidade: string | null;
  valor_unitario: number | null;
  categoria: string | null;
};

export type PacoteCampo = {
  perfil: { id: string; nome: string | null; company_id: string };
  pode_editar: boolean;
  pode_finalizar: boolean;
  gerado_em: string;
  ordens: CampoOS[];
  catalogo: CampoItemCatalogo[];
};

export type MomentoFoto = "antes" | "depois";
export type AcaoCronometro = "iniciar" | "pausar" | "concluir";

export type AcaoCampo =
  | { tipo: "cronometro"; osId: string; atividadeId: string; acao: AcaoCronometro }
  | { tipo: "comentario"; osId: string; texto: string }
  | {
      tipo: "material"; osId: string; material_id: string; nome_material: string;
      quantidade: number; unidade: string; custo_unitario: number;
    }
  | { tipo: "foto"; osId: string; momento: MomentoFoto }
  | { tipo: "finalizar"; osId: string; data: string };

export type ItemFila = {
  /** Etiqueta única: também vira o id do registro no banco, para nunca duplicar */
  id: string;
  userId: string;
  criadoEm: string;
  acao: AcaoCampo;
  situacao: "pendente" | "erro";
  erro?: string;
};

export const LIMITE_COMENTARIO = 2000;

/** Igual à tela de O.S.: sem acento, sem espaços nas pontas, minúsculas */
export function normalizarNome(valor: string | null | undefined) {
  return (valor || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
}

/** O técnico só mexe no cronômetro das atividades em que o nome dele aparece como responsável */
export function ehMinhaAtividade(atividade: Pick<CampoAtividade, "responsavel">, meuNome: string | null | undefined) {
  const eu = normalizarNome(meuNome);
  if (!eu || !atividade.responsavel) return false;
  return atividade.responsavel.split(",").some((n) => normalizarNome(n) === eu);
}

export function situacaoCronometro(a: Pick<CampoAtividade, "timer_status">): "parada" | "rodando" | "pausada" | "concluida" {
  if (a.timer_status === "running") return "rodando";
  if (a.timer_status === "paused") return "pausada";
  if (a.timer_status === "stopped") return "concluida";
  return "parada";
}

export function segundosAtividade(a: Pick<CampoAtividade, "timer_status" | "timer_total_seconds" | "timer_started_at">, agora: number = Date.now()) {
  let total = Number(a.timer_total_seconds || 0);
  if (a.timer_status === "running" && a.timer_started_at) {
    total += Math.max(0, Math.floor((agora - new Date(a.timer_started_at).getTime()) / 1000));
  }
  return total;
}

export function formatarDuracao(segundos: number) {
  const s = Math.max(0, Math.floor(segundos));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return [h, m, r].map((n) => String(n).padStart(2, "0")).join(":");
}

/** Data do aparelho no formato do banco (aaaa-mm-dd), no fuso de quem está usando */
export function dataLocal(d: Date = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function ordenarFila(fila: ItemFila[]) {
  return [...fila].sort((a, b) => (a.criadoEm < b.criadoEm ? -1 : a.criadoEm > b.criadoEm ? 1 : a.id < b.id ? -1 : 1));
}

export function resumoFila(fila: ItemFila[]) {
  return {
    pendentes: fila.filter((i) => i.situacao === "pendente").length,
    erros: fila.filter((i) => i.situacao === "erro").length,
  };
}

/** Texto do contador no topo da tela */
export function textoFila(pendentes: number) {
  if (pendentes === 0) return "Tudo enviado";
  return pendentes === 1 ? "1 alteração esperando internet" : `${pendentes} alterações esperando internet`;
}

function aplicarCronometro(a: CampoAtividade, acao: AcaoCronometro, quando: string): CampoAtividade {
  const momento = new Date(quando).getTime();
  const sessao = a.timer_status === "running" && a.timer_started_at
    ? Math.max(0, Math.floor((momento - new Date(a.timer_started_at).getTime()) / 1000))
    : 0;
  if (acao === "iniciar") {
    if (a.timer_status === "running" || a.timer_status === "stopped") return a;
    return {
      ...a,
      timer_status: "running",
      timer_started_at: quando,
      status: a.timer_status === "paused" ? a.status : "Em andamento",
    };
  }
  if (acao === "pausar") {
    if (a.timer_status !== "running") return a;
    return { ...a, timer_status: "paused", timer_started_at: null, timer_total_seconds: a.timer_total_seconds + sessao };
  }
  if (a.timer_status === "stopped") return a;
  return { ...a, timer_status: "stopped", timer_started_at: null, timer_total_seconds: a.timer_total_seconds + sessao, status: "Concluído" };
}

/**
 * Mostra na tela o resultado das alterações que ainda estão no celular,
 * como se já tivessem sido enviadas. Itens recusados pelo servidor (erro) não entram.
 */
export function aplicarFila(pacote: PacoteCampo, fila: ItemFila[]): PacoteCampo {
  const ordens = pacote.ordens.map((o) => ({
    ...o,
    atividades: [...o.atividades],
    materiais: [...o.materiais],
    comentarios: [...o.comentarios],
    fotos: { ...o.fotos },
    fotosPendentes: [] as { id: string; momento: MomentoFoto }[],
    finalizacaoPendente: false,
  }));
  const porId = new Map(ordens.map((o) => [o.id, o]));

  for (const item of ordenarFila(fila)) {
    if (item.situacao !== "pendente") continue;
    const os = porId.get(item.acao.osId);
    if (!os) continue;
    const acao = item.acao;
    switch (acao.tipo) {
      case "cronometro": {
        os.atividades = os.atividades.map((a) => (a.id === acao.atividadeId ? aplicarCronometro(a, acao.acao, item.criadoEm) : a));
        if (acao.acao === "iniciar" && !["em execução", "em execucao"].includes(normalizarNome(os.status))) {
          os.status = "Em execução";
        }
        break;
      }
      case "comentario":
        os.comentarios.push({ id: item.id, texto: acao.texto, autor_nome: pacote.perfil.nome, created_at: item.criadoEm, pendente: true });
        break;
      case "material":
        os.materiais.push({ id: item.id, nome_material: acao.nome_material, quantidade: acao.quantidade, unidade: acao.unidade, pendente: true });
        // O servidor fará o orçamento voltar para aprovação: a tela já mostra assim
        if (materialReabreOrcamento(os.orcamento_status)) os.orcamento_status = "pendente";
        break;
      case "foto":
        os.fotos[acao.momento] += 1;
        os.fotos.total += 1;
        os.fotosPendentes.push({ id: item.id, momento: acao.momento });
        break;
      case "finalizar":
        os.finalizacaoPendente = true;
        break;
    }
  }
  return { ...pacote, ordens };
}

/**
 * Conferência feita no próprio celular antes de guardar a finalização.
 * O servidor confere de novo (permissão, orçamento, estoque, fotos) na hora do envio.
 */
export function motivoParaNaoFinalizar(os: CampoOS): string | null {
  if (os.finalizacaoPendente) return "A finalização desta O.S. já está guardada e será enviada quando a internet voltar.";
  if (os.materiais.length > 0 && !os.orcamento_status) {
    return "Esta O.S. tem materiais e o orçamento ainda não foi enviado para aprovação.";
  }
  if (os.orcamento_status === "pendente") return "O orçamento está aguardando aprovação. Aguarde antes de finalizar.";
  if (os.orcamento_status === "reprovado") return "O orçamento foi reprovado. Revise os materiais e reenvie para aprovação.";
  if (os.exige_fotos && (os.fotos.antes === 0 || os.fotos.depois === 0)) {
    return 'Para concluir, tire pelo menos uma foto de "antes" e uma de "depois".';
  }
  return null;
}

/** Lançar material numa O.S. com orçamento aprovado ou pendente faz o orçamento voltar para aprovação */
export function materialReabreOrcamento(orcamentoStatus: string | null | undefined) {
  return orcamentoStatus === "aprovado" || orcamentoStatus === "pendente";
}

/** Falta de internet (vale tentar de novo depois) ou recusa do servidor (não adianta repetir)? */
export function ehErroDeRede(erro: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  if (!erro) return false;
  const e = erro as { message?: string; name?: string; status?: number; code?: string };
  if (e.status === 0) return true;
  const texto = `${e.name || ""} ${e.message || ""}`.toLowerCase();
  return /failed to fetch|fetch failed|networkerror|network request failed|load failed|err_internet|err_network|timeout|timed out|aborterror|the network connection was lost/.test(texto);
}

/** Registro repetido (o envio anterior chegou, só a resposta se perdeu): conta como enviado */
export function ehRegistroRepetido(erro: unknown): boolean {
  const e = erro as { code?: string; message?: string; statusCode?: string | number } | null;
  if (!e) return false;
  if (e.code === "23505") return true;
  const msg = (e.message || "").toLowerCase();
  return String(e.statusCode) === "409" || msg.includes("already exists") || msg.includes("duplicate");
}

export function descreverAcao(acao: AcaoCampo, pacote?: PacoteCampo | null): string {
  const os = pacote?.ordens.find((o) => o.id === acao.osId);
  const ref = os?.codigo_os ? `O.S. ${os.codigo_os}` : "O.S.";
  switch (acao.tipo) {
    case "cronometro": {
      const atv = os?.atividades.find((a) => a.id === acao.atividadeId)?.nome || "atividade";
      const verbo = acao.acao === "iniciar" ? "Iniciar" : acao.acao === "pausar" ? "Pausar" : "Concluir";
      return `${verbo} "${atv}" (${ref})`;
    }
    case "comentario": return `Comentário na ${ref}`;
    case "material": return `Material "${acao.nome_material}" na ${ref}`;
    case "foto": return `Foto de ${acao.momento} na ${ref}`;
    case "finalizar": return `Finalizar a ${ref}`;
  }
}

export function novoId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // Navegadores antigos: UUID v4 a partir de números aleatórios
  const b = new Uint8Array(16);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Quem está "logado" neste aparelho, lido direto do armazenamento (funciona sem internet) */
export function usuarioDaSessaoGuardada(storage: Pick<Storage, "length" | "key" | "getItem">): string | null {
  try {
    for (let i = 0; i < storage.length; i++) {
      const chave = storage.key(i);
      if (!chave || !/^sb-.+-auth-token$/.test(chave)) continue;
      const bruto = storage.getItem(chave);
      if (!bruto) continue;
      const dados = JSON.parse(bruto);
      const id = dados?.user?.id ?? dados?.currentSession?.user?.id ?? null;
      if (typeof id === "string" && id) return id;
    }
  } catch { /* armazenamento indisponível ou corrompido */ }
  return null;
}
