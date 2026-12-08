/**
 * "Ver demonstração": entrar como visitante na empresa de demonstração (só leitura).
 * O banco barra qualquer alteração do visitante; aqui só ficam o login e as mensagens.
 */
import { supabase } from "@/integrations/supabase/client";

export const DEMO_EMAIL = "visitante@atlascontrol.systems";
/** WhatsApp comercial do Atlas (com DDI e DDD) */
export const WHATSAPP_COMERCIAL = "5561995665565";

export const ehVisitanteDemo = (email?: string | null) => (email || "").toLowerCase() === DEMO_EMAIL;

export const LINK_QUERO_O_ATLAS = `https://wa.me/${WHATSAPP_COMERCIAL}?text=${encodeURIComponent(
  "Olá! Vi a demonstração do Atlas Control e quero usar na minha empresa.",
)}`;

export async function entrarNaDemonstracao() {
  const { data, error } = await supabase.functions.invoke("entrar-demo", { body: {} });
  if (error || !data?.access_token) {
    throw new Error((data as any)?.error || "Não foi possível abrir a demonstração agora. Tente de novo em instantes.");
  }
  const { error: erroSessao } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
  if (erroSessao) throw new Error("Não foi possível abrir a demonstração agora. Tente de novo em instantes.");
}

// ─── Mensagens de erro amigáveis enquanto o visitante navega ─────────────────

let modoDemo = false;
export function definirModoDemo(ativo: boolean) {
  modoDemo = ativo;
}

export const MENSAGEM_DEMO = "Isto é uma demonstração: dá para ver tudo, mas as alterações não são salvas.";

/** Troca o erro técnico do banco ("row-level security…") por uma mensagem clara para o visitante. */
export function traduzirErroDemo<T>(texto: T): T | string {
  if (!modoDemo || typeof texto !== "string") return texto;
  return /row-level security|violates|permission denied|não tem permissão|sem permissão|not allowed/i.test(texto) ? MENSAGEM_DEMO : texto;
}
