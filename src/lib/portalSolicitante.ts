import { supabase } from "@/integrations/supabase/client";

// ─── Tipos que vêm das funções do banco (portal_*) ──────────────────────────

export type Bloco = { id: string; nome: string | null };

export type LocalSalvo = {
  bloco_id: string | null; bloco_nome: string | null; andar: string | null; sala: string | null;
  ramal: string | null; telefone: string | null; nome: string | null;
};

export type InicioPortal = {
  nome: string;
  email: string | null;
  cargo: string | null;
  tem_perfil: boolean;
  empresa: { nome: string | null; logo_url: string | null; telefone?: string | null } | null;
  ultimo_local: LocalSalvo | null;
  blocos: Bloco[];
  /** Contratos em que a pessoa é gestora (vê o painel do contrato) */
  contratos_gestor?: { id: string; numero: string; cliente_nome: string }[];
};

export type ChamadoAberto = { codigo: string; created_at: string; meu: boolean; situacao: string };

export type Equipamento = {
  id: string; nome: string; codigo: string | null; categoria: string | null; tipo: string | null;
  marca: string | null; modelo: string | null;
  bloco_id: string | null; bloco_nome: string | null; andar: string | null; sala: string | null;
  chamado_aberto: ChamadoAberto | null;
};

export type OsResumo = {
  codigo: string | null; status: string | null; prazo: string | null; data_inicio: string | null;
  finalizado_em: string | null; tecnicos: string[]; fotos: string[];
};

export type Complemento = { texto: string | null; foto_path: string | null; created_at: string; autor_nome: string | null };

export type MeuChamado = {
  id: string; codigo: string; status: string; canal: string | null; created_at: string;
  descricao: string; foto_path: string | null;
  ativo_nome: string | null; ativo_codigo: string | null;
  bloco_nome: string | null; andar: string | null; sala: string | null;
  analisado_em: string | null; analisado_por_nome: string | null;
  justificativa_recusa: string | null; cancelado_em: string | null;
  avaliacao: number | null; avaliacao_comentario: string | null; avaliado_em: string | null;
  os: OsResumo | null;
  complementos: Complemento[];
};

const rpc = (nome: string, args?: Record<string, unknown>) => (supabase as any).rpc(nome, args);

async function chamar<T>(nome: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await rpc(nome, args);
  if (error) throw new Error(error.message || "Não foi possível concluir. Tente de novo.");
  return data as T;
}

export const carregarInicio = () => chamar<InicioPortal>("portal_inicio");
export const carregarMeusChamados = async () => (await chamar<MeuChamado[] | null>("portal_meus_chamados")) || [];
export const buscarEquipamento = (codigo: string) => chamar<Equipamento | null>("portal_buscar_equipamento", { p_codigo: codigo });

export type NovoChamado = {
  ativoId: string | null; descricao: string; fotoPath: string; blocoId: string | null;
  andar: string; sala: string; nome: string; ramal: string; telefone: string;
};
export const abrirChamado = (n: NovoChamado) => chamar<{ id: string; codigo: string }>("portal_abrir_chamado", {
  p_ativo_id: n.ativoId, p_descricao: n.descricao, p_foto_path: n.fotoPath, p_bloco_id: n.blocoId,
  p_andar: n.andar, p_sala: n.sala, p_nome: n.nome, p_ramal: n.ramal, p_telefone: n.telefone,
});
export const complementarChamado = (id: string, texto: string, fotoPath: string | null) =>
  chamar<null>("portal_complementar_chamado", { p_chamado_id: id, p_texto: texto, p_foto_path: fotoPath });
export const cancelarChamado = (id: string, motivo: string) =>
  chamar<null>("portal_cancelar_chamado", { p_chamado_id: id, p_motivo: motivo });
export const avaliarChamado = (id: string, nota: number, comentario: string) =>
  chamar<null>("portal_avaliar_chamado", { p_chamado_id: id, p_nota: nota, p_comentario: comentario });

// ─── Nome e iniciais (nunca mostrar "?") ────────────────────────────────────

export function primeiroNome(nome: string | null | undefined, email?: string | null): string {
  const base = (nome || "").trim() || (email || "").split("@")[0] || "";
  const p = base.split(/\s+/)[0] || "";
  return p ? p.charAt(0).toUpperCase() + p.slice(1) : "";
}

export function iniciais(nome: string | null | undefined, email?: string | null): string {
  const base = (nome || "").trim() || (email || "").split("@")[0].replace(/[._-]+/g, " ").trim();
  const partes = base.split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "";
  const letras = partes.length === 1 ? partes[0].slice(0, 2) : partes[0][0] + partes[partes.length - 1][0];
  return letras.toUpperCase();
}

// ─── Situação e linha do tempo ──────────────────────────────────────────────

export type Tom = "sucesso" | "atencao" | "perigo" | "info" | "apagado" | "neutro" | "roxo";

export type Situacao = { rotulo: string; tom: Tom; emAndamento: boolean; podeAvaliar: boolean; podeCancelar: boolean; podeComplementar: boolean };

export function situacaoDoChamado(c: Pick<MeuChamado, "status" | "cancelado_em" | "os" | "avaliacao">): Situacao {
  const base = { podeAvaliar: false, podeCancelar: false, podeComplementar: false };
  if (c.cancelado_em) return { ...base, rotulo: "Cancelado", tom: "apagado", emAndamento: false };
  if (c.status === "Em análise") return { ...base, rotulo: "Em análise", tom: "atencao", emAndamento: true, podeCancelar: true, podeComplementar: true };
  if (!c.os) return { ...base, rotulo: "Não aprovado", tom: "perigo", emAndamento: false };
  const st = c.os.status || "";
  if (st === "Concluída") return { ...base, rotulo: "Concluído", tom: "sucesso", emAndamento: false, podeAvaliar: !c.avaliacao };
  if (st === "Cancelada") return { ...base, rotulo: "Cancelado pela equipe", tom: "apagado", emAndamento: false };
  if (st === "Em execução") return { ...base, rotulo: "Em execução", tom: "roxo", emAndamento: true, podeComplementar: true };
  if (st === "Aguardando material") return { ...base, rotulo: "Aguardando material", tom: "atencao", emAndamento: true, podeComplementar: true };
  if (st === "Suspenso") return { ...base, rotulo: "Pausado", tom: "atencao", emAndamento: true, podeComplementar: true };
  return { ...base, rotulo: "Aceito", tom: "info", emAndamento: true, podeComplementar: true };
}

export type EstadoEtapa = "feito" | "atual" | "futuro" | "erro";
export type Etapa = { chave: string; titulo: string; detalhe: string; estado: EstadoEtapa; quando: string | null };

const fmtDataHora = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const hoje = new Date();
  const mesmoDia = d.toDateString() === hoje.toDateString();
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return mesmoDia ? `hoje, ${hora}` : `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}, ${hora}`;
};
export const quandoCurto = fmtDataHora;

const fmtData = (d: string | null | undefined) => {
  if (!d) return "";
  const [a, m, dia] = d.slice(0, 10).split("-");
  return dia && m && a ? `${dia}/${m}/${a}` : "";
};

const CANAL: Record<string, string> = { qr: "pelo QR Code sem login", portal: "pelo portal", interno: "pela equipe" };

export function etapasDoChamado(c: MeuChamado): Etapa[] {
  const etapas: Etapa[] = [{
    chave: "aberto", titulo: "Chamado aberto", estado: "feito", quando: c.created_at,
    detalhe: [fmtDataHora(c.created_at), CANAL[c.canal || ""] || ""].filter(Boolean).join(" · "),
  }];

  if (c.cancelado_em) {
    etapas.push({ chave: "cancelado", titulo: "Cancelado por você", estado: "erro", quando: c.cancelado_em,
      detalhe: [fmtDataHora(c.cancelado_em), (c.justificativa_recusa || "").replace(/^Cancelado pelo solicitante:?\s*/, "")].filter(Boolean).join(" · ") });
    return etapas;
  }
  if (c.status === "Em análise") {
    etapas.push({ chave: "analise", titulo: "Em análise pela manutenção", estado: "atual", quando: null,
      detalhe: "A equipe vai avaliar e transformar em ordem de serviço" });
  } else if (!c.os) {
    etapas.push({ chave: "recusado", titulo: "Não aprovado", estado: "erro", quando: c.analisado_em,
      detalhe: [fmtDataHora(c.analisado_em), c.justificativa_recusa].filter(Boolean).join(" · ") });
    return etapas;
  } else {
    etapas.push({ chave: "aceito", titulo: "Aceito pela manutenção", estado: "feito", quando: c.analisado_em,
      detalhe: [fmtDataHora(c.analisado_em), c.os.codigo ? `virou a ordem de serviço ${c.os.codigo}` : "virou ordem de serviço"].filter(Boolean).join(" · ") });
  }

  const os = c.os;
  const st = os?.status || "";
  const tecnicos = os?.tecnicos?.filter(Boolean).join(", ") || "";
  const prazo = os?.prazo ? `previsão ${fmtData(os.prazo)}` : "";

  if (st === "Cancelada") {
    etapas.push({ chave: "atendimento", titulo: "Ordem de serviço cancelada", estado: "erro", quando: null, detalhe: "Fale com a manutenção se o problema continuar" });
    return etapas;
  }

  let atendimento: Etapa;
  if (!os) atendimento = { chave: "atendimento", titulo: "Técnico designado", estado: "futuro", quando: null, detalhe: "Você verá aqui quem vai atender e a previsão" };
  else if (st === "Concluída") atendimento = { chave: "atendimento", titulo: "Atendimento", estado: "feito", quando: null, detalhe: tecnicos ? `por ${tecnicos}` : "realizado" };
  else if (st === "Em execução") atendimento = { chave: "atendimento", titulo: "Técnico trabalhando no problema", estado: "atual", quando: null, detalhe: [tecnicos, prazo].filter(Boolean).join(" · ") || "Serviço em andamento" };
  else if (st === "Aguardando material") atendimento = { chave: "atendimento", titulo: "Aguardando material", estado: "atual", quando: null, detalhe: [tecnicos, "a equipe está providenciando a peça"].filter(Boolean).join(" · ") };
  else if (st === "Suspenso") atendimento = { chave: "atendimento", titulo: "Atendimento pausado", estado: "atual", quando: null, detalhe: [tecnicos, prazo].filter(Boolean).join(" · ") || "A equipe retoma em breve" };
  else atendimento = { chave: "atendimento", titulo: tecnicos ? "Técnico designado" : "Aguardando técnico", estado: "atual", quando: null, detalhe: [tecnicos, prazo].filter(Boolean).join(" · ") || "A equipe está organizando o atendimento" };
  etapas.push(atendimento);

  etapas.push(st === "Concluída"
    ? { chave: "concluido", titulo: "Serviço concluído", estado: "feito", quando: os?.finalizado_em || null, detalhe: fmtDataHora(os?.finalizado_em) || "Concluído" }
    : { chave: "concluido", titulo: "Serviço concluído", estado: "futuro", quando: null, detalhe: "Você recebe a foto de como ficou" });

  if (c.avaliacao) {
    etapas.push({ chave: "avaliacao", titulo: "Sua avaliação", estado: "feito", quando: c.avaliado_em,
      detalhe: `${"★".repeat(c.avaliacao)}${"☆".repeat(5 - c.avaliacao)}${c.avaliacao_comentario ? ` · ${c.avaliacao_comentario}` : ""}` });
  } else {
    etapas.push({ chave: "avaliacao", titulo: "Sua avaliação", estado: st === "Concluída" ? "atual" : "futuro", quando: null,
      detalhe: "Leva 10 segundos e ajuda a melhorar o atendimento" });
  }
  return etapas;
}

// ─── Problemas comuns (botões rápidos) ──────────────────────────────────────

export function problemasSugeridos(eq: Pick<Equipamento, "nome" | "categoria" | "tipo"> | null): string[] {
  if (!eq) return ["Vazamento", "Iluminação", "Porta ou fechadura", "Tomada ou elétrica", "Hidráulica", "Limpeza", "Outro"];
  const t = `${eq.categoria || ""} ${eq.tipo || ""} ${eq.nome || ""}`.toLowerCase();
  if (/(ar[- ]?cond|split|climatiz|fan ?coil|chiller|self|btu)/.test(t)) return ["Não liga", "Pingando água", "Não gela", "Barulho", "Cheiro", "Outro"];
  if (/elevador/.test(t)) return ["Parado", "Porta não fecha", "Desnivelado", "Barulho", "Botão não funciona", "Outro"];
  if (/(ilumina|lâmpada|lampada|luminária|luminaria|refletor)/.test(t)) return ["Apagada", "Piscando", "Quebrada", "Outro"];
  if (/(bomba|hidr|torneira|descarga|bebedouro|caixa d)/.test(t)) return ["Vazamento", "Sem água", "Barulho", "Não liga", "Outro"];
  if (/(gerador|quadro|elétric|eletric|nobreak|disjuntor)/.test(t)) return ["Desarmou", "Sem energia", "Cheiro de queimado", "Barulho", "Outro"];
  return ["Não funciona", "Barulho", "Vazamento", "Quebrado", "Outro"];
}

// ─── Foto: reduz o tamanho antes de enviar (fotos de celular passam de 5 MB) ─

const uuid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto)
  ? crypto.randomUUID()
  : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
      const r = (Math.random() * 16) | 0;
      return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
    });

async function reduzirFoto(arquivo: File, maxLado = 1600): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(arquivo);
    const escala = Math.min(1, maxLado / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.82));
    if (blob) return blob;
  } catch {
    // navegador sem suporte: envia o original
  }
  return arquivo;
}

export async function enviarFoto(arquivo: File): Promise<string> {
  if (!arquivo.type.startsWith("image/")) throw new Error("Escolha uma imagem (foto).");
  const blob = await reduzirFoto(arquivo);
  const ehJpeg = blob !== arquivo || arquivo.type === "image/jpeg";
  const ext = ehJpeg ? "jpg" : arquivo.type === "image/png" ? "png" : arquivo.type === "image/webp" ? "webp" : "jpg";
  if (blob.size > 5 * 1024 * 1024) throw new Error("A foto ficou muito grande. Tente outra.");
  const caminho = `publico/${uuid()}.${ext}`;
  const { error } = await supabase.storage.from("chamados-fotos").upload(caminho, blob, {
    contentType: ext === "jpg" ? "image/jpeg" : `image/${ext}`, upsert: false,
  });
  if (error) throw new Error("Não foi possível enviar a foto. Verifique a internet e tente de novo.");
  return caminho;
}
