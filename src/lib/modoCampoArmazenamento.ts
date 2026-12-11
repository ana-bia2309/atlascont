/**
 * Modo campo: guarda no celular (IndexedDB) as O.S. do técnico e a fila de alterações,
 * e envia a fila para o servidor quando a internet volta.
 */
import { supabase } from "@/integrations/supabase/client";
import {
  ItemFila, PacoteCampo, ehErroDeRede, ehRegistroRepetido, materialReabreOrcamento, ordenarFila,
} from "@/lib/modoCampo";

const BANCO = "atlas-campo";
const VERSAO = 1;
const PACOTES = "pacotes";
const FILA = "fila";
const FOTOS = "fotos";

/** Último técnico que guardou O.S. neste aparelho (para abrir sem internet) */
export const CHAVE_USUARIO_CAMPO = "atlas-campo-usuario";
/** Avisado para a tela sempre que a fila muda */
export const EVENTO_FILA_CAMPO = "atlas:campo-fila";

let conexao: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  if (conexao) return conexao;
  conexao = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Este navegador não permite guardar dados no aparelho."));
      return;
    }
    const req = indexedDB.open(BANCO, VERSAO);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PACOTES)) db.createObjectStore(PACOTES);
      if (!db.objectStoreNames.contains(FILA)) {
        const fila = db.createObjectStore(FILA, { keyPath: "id" });
        fila.createIndex("userId", "userId");
      }
      if (!db.objectStoreNames.contains(FOTOS)) db.createObjectStore(FOTOS);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); conexao = null; };
      resolve(db);
    };
    req.onerror = () => { conexao = null; reject(req.error); };
    req.onblocked = () => { conexao = null; reject(new Error("Feche as outras abas do Atlas e tente de novo.")); };
  });
  return conexao;
}

function pedido<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function transacao<T>(lojas: string[], modo: IDBTransactionMode, fazer: (t: IDBTransaction) => Promise<T> | T): Promise<T> {
  const db = await abrir();
  const t = db.transaction(lojas, modo);
  const fim = new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error("Operação cancelada"));
  });
  const resultado = await fazer(t);
  await fim;
  return resultado;
}

function avisarMudanca() {
  try { window.dispatchEvent(new Event(EVENTO_FILA_CAMPO)); } catch { /* fora do navegador */ }
}

// ── Pacote (as O.S. guardadas) ───────────────────────────────────────────────

export async function lerPacote(userId: string): Promise<PacoteCampo | null> {
  return transacao([PACOTES], "readonly", async (t) => (await pedido(t.objectStore(PACOTES).get(userId))) ?? null);
}

export async function salvarPacote(userId: string, pacote: PacoteCampo) {
  await transacao([PACOTES], "readwrite", async (t) => {
    const loja = t.objectStore(PACOTES);
    // Aparelho compartilhado: guarda só as O.S. de quem está usando agora (a fila de cada um continua)
    const chaves = (await pedido(loja.getAllKeys())) as IDBValidKey[];
    for (const k of chaves) if (k !== userId) loja.delete(k);
    loja.put(pacote, userId);
  });
  try { localStorage.setItem(CHAVE_USUARIO_CAMPO, userId); } catch { /* sem armazenamento */ }
}

/** Busca no servidor as O.S. abertas do técnico e guarda no celular */
export async function baixarPacote(userId: string): Promise<PacoteCampo> {
  const { data, error } = await (supabase as any).rpc("campo_minhas_os");
  if (error) throw error;
  const pacote = data as PacoteCampo;
  await salvarPacote(userId, pacote);
  return pacote;
}

// ── Fila de alterações ───────────────────────────────────────────────────────

export async function lerFila(userId: string): Promise<ItemFila[]> {
  const itens = await transacao([FILA], "readonly", (t) =>
    pedido(t.objectStore(FILA).index("userId").getAll(userId)) as Promise<ItemFila[]>);
  return ordenarFila(itens);
}

export async function adicionarNaFila(item: ItemFila, foto?: Blob) {
  await transacao([FILA, FOTOS], "readwrite", (t) => {
    if (foto) t.objectStore(FOTOS).put(foto, item.id);
    t.objectStore(FILA).put(item);
  });
  avisarMudanca();
}

export async function atualizarItem(item: ItemFila) {
  await transacao([FILA], "readwrite", (t) => { t.objectStore(FILA).put(item); });
  avisarMudanca();
}

export async function removerItem(id: string) {
  await transacao([FILA, FOTOS], "readwrite", (t) => {
    t.objectStore(FILA).delete(id);
    t.objectStore(FOTOS).delete(id);
  });
  avisarMudanca();
}

export async function lerFoto(id: string): Promise<Blob | null> {
  return transacao([FOTOS], "readonly", async (t) => (await pedido(t.objectStore(FOTOS).get(id))) ?? null);
}

/** Existe algo guardado para abrir o Modo campo sem internet? */
export async function temPacoteGuardado(userId: string) {
  try { return !!(await lerPacote(userId)); } catch { return false; }
}

// ── Foto: reduz antes de guardar (envio mais leve com sinal fraco) ───────────

export async function reduzirFoto(arquivo: Blob, maiorLado = 1600, qualidade = 0.82): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(arquivo);
    const escala = Math.min(1, maiorLado / Math.max(bitmap.width, bitmap.height));
    const largura = Math.round(bitmap.width * escala);
    const altura = Math.round(bitmap.height * escala);
    const canvas = document.createElement("canvas");
    canvas.width = largura;
    canvas.height = altura;
    const ctx = canvas.getContext("2d");
    if (!ctx) return arquivo;
    ctx.drawImage(bitmap, 0, 0, largura, altura);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", qualidade));
    return blob && blob.size < arquivo.size ? blob : arquivo;
  } catch {
    return arquivo;
  }
}

// ── Envio ────────────────────────────────────────────────────────────────────

export type ResultadoEnvio = {
  enviados: number;
  recusados: number;
  semInternet: boolean;
  precisaEntrar: boolean;
  mensagens: string[];
};

class Recusa extends Error {}

let enviando: Promise<ResultadoEnvio> | null = null;

async function enviarItem(item: ItemFila, pacote: PacoteCampo | null): Promise<string | null> {
  const acao = item.acao;
  const companyId = pacote?.perfil.company_id;
  const sb = supabase as any;

  if (acao.tipo === "cronometro") {
    const { data, error } = await sb.rpc("campo_cronometro", { p_atividade: acao.atividadeId, p_acao: acao.acao, p_quando: item.criadoEm });
    if (error) throw error;
    if (data && data.ok === false) throw new Recusa(data.mensagem || "O servidor recusou a alteração");
    return null;
  }

  if (acao.tipo === "comentario") {
    const { data: { session } } = await supabase.auth.getSession();
    const { error } = await sb.from("comentarios_os").insert({
      id: item.id, os_id: acao.osId, company_id: companyId, texto: acao.texto,
      autor_nome: pacote?.perfil.nome ?? null, autor_id: session?.user?.id ?? item.userId,
    });
    if (error && !ehRegistroRepetido(error)) throw error;
    return null;
  }

  if (acao.tipo === "material") {
    const { error } = await sb.from("materiais_os").insert({
      id: item.id, os_id: acao.osId, company_id: companyId, material_id: acao.material_id,
      nome_material: acao.nome_material, quantidade: acao.quantidade, unidade: acao.unidade,
      custo_unitario: acao.custo_unitario, fornecedor: null, data_compra: null,
    });
    if (error) {
      if (ehRegistroRepetido(error)) return null;
      throw error;
    }
    // Mesma regra da tela de O.S.: material novo faz o orçamento voltar para aprovação
    const { data: os } = await sb.from("ordens_servico").select("orcamento_status").eq("id", acao.osId).maybeSingle();
    if (materialReabreOrcamento(os?.orcamento_status)) {
      await sb.from("ordens_servico").update({ orcamento_status: "pendente" }).eq("id", acao.osId);
      return "Material lançado: o orçamento voltou para aprovação.";
    }
    return null;
  }

  if (acao.tipo === "foto") {
    const foto = await lerFoto(item.id);
    if (!foto) throw new Recusa("A foto não está mais guardada no aparelho.");
    const caminho = `${acao.osId}/photos/campo_${item.id}.jpg`;
    const { error: erroUpload } = await supabase.storage.from("anexos-os").upload(caminho, foto, { contentType: foto.type || "image/jpeg" });
    if (erroUpload && !ehRegistroRepetido(erroUpload)) throw erroUpload;
    const { error } = await sb.from("os_photos").insert({
      id: item.id, os_id: acao.osId, user_id: pacote?.perfil.id, photo_url: caminho, momento: acao.momento,
    });
    if (error && !ehRegistroRepetido(error)) throw error;
    return null;
  }

  // finalizar
  const { data, error } = await sb.rpc("finalizar_os_campo", { p_os: acao.osId, p_quando: item.criadoEm, p_data: acao.data });
  if (error) throw error;
  if (data && data.ok === false) throw new Recusa(data.mensagem || "O servidor não deixou finalizar");
  return data?.ignorado ? null : data?.mensagem ?? "O.S. finalizada";
}

async function executarEnvio(userId: string): Promise<ResultadoEnvio> {
  const resultado: ResultadoEnvio = { enviados: 0, recusados: 0, semInternet: false, precisaEntrar: false, mensagens: [] };
  const fila = (await lerFila(userId)).filter((i) => i.situacao === "pendente");
  if (fila.length === 0) return resultado;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    resultado.semInternet = true;
    return resultado;
  }

  // Precisa estar com a sessão de quem fez as alterações (renova o acesso se tiver expirado)
  const { data: { session }, error: erroSessao } = await supabase.auth.getSession();
  if (!session) {
    if (erroSessao && ehErroDeRede(erroSessao)) resultado.semInternet = true;
    else resultado.precisaEntrar = true;
    return resultado;
  }
  if (session.user.id !== userId) return resultado;

  const pacote = await lerPacote(userId).catch(() => null);
  const tentados = new Set<string>();
  let lote = fila;
  // Alterações feitas durante o envio entram na mesma rodada (até 3 voltas)
  for (let volta = 0; volta < 3 && lote.length > 0 && !resultado.semInternet; volta++) {
    for (const item of lote) {
      tentados.add(item.id);
      try {
        const msg = await enviarItem(item, pacote);
        await removerItem(item.id);
        resultado.enviados++;
        if (msg) resultado.mensagens.push(msg);
      } catch (erro) {
        if (!(erro instanceof Recusa) && ehErroDeRede(erro)) {
          resultado.semInternet = true;
          break;
        }
        resultado.recusados++;
        await atualizarItem({ ...item, situacao: "erro", erro: (erro as Error)?.message || "Erro desconhecido" });
      }
    }
    lote = (await lerFila(userId)).filter((i) => i.situacao === "pendente" && !tentados.has(i.id));
  }

  if (resultado.enviados > 0 || resultado.recusados > 0) {
    await baixarPacote(userId).catch(() => null);
    avisarMudanca();
  }
  return resultado;
}

/** Envia a fila, na ordem. Se já estiver enviando, espera o envio em andamento. */
export function enviarFila(userId: string): Promise<ResultadoEnvio> {
  if (!enviando) {
    enviando = executarEnvio(userId).finally(() => { enviando = null; });
  }
  return enviando;
}
