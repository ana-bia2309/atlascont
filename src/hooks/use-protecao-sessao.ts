import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { logActivity } from "@/lib/activity-log";
import {
  CHAVE_ULTIMA_ATIVIDADE, chaveDoAparelho, descreverAparelho, inativoDemais, telaSemInatividade,
} from "@/lib/aparelho";

/** Avisado para o sino quando este aparelho é novo para a conta. */
export const EVENTO_APARELHO_NOVO = "atlas:aparelho-novo";

const lerUltima = (): number | null => {
  try {
    const v = localStorage.getItem(CHAVE_ULTIMA_ATIVIDADE);
    return v ? Number(v) : null;
  } catch { return null; }
};
const marcarAgora = () => {
  try { localStorage.setItem(CHAVE_ULTIMA_ATIVIDADE, String(Date.now())); } catch { /* navegador sem armazenamento */ }
};

/**
 * Proteção da sessão, ligada depois que a pessoa entrou (e passou pela confirmação em duas etapas):
 * - registra o aparelho (o banco avisa quando é um aparelho novo);
 * - encerra a sessão depois de 24 horas sem nenhum uso. O Modo TV conta como uso.
 */
export function useProtecaoSessao(ativo: boolean, session: Session | null) {
  const location = useLocation();
  const caminho = useRef(location.pathname);
  caminho.current = location.pathname;
  const registradoPara = useRef<string | null>(null);
  const userId = session?.user?.id ?? null;
  const ultimoLogin = session?.user?.last_sign_in_at ?? null;

  // Registro do aparelho: uma vez por carregamento da página e por pessoa
  useEffect(() => {
    if (!ativo || !userId || registradoPara.current === userId) return;
    registradoPara.current = userId;
    const chave = chaveDoAparelho();
    if (!chave) return;
    (supabase as any)
      .rpc("registrar_aparelho", { p_chave: chave, p_descricao: descreverAparelho(navigator.userAgent) })
      .then(({ data }: any) => {
        if (data === true) window.dispatchEvent(new Event(EVENTO_APARELHO_NOVO));
      }, () => { /* sem rede: tenta de novo no próximo carregamento */ });
  }, [ativo, userId]);

  // Saída automática por inatividade
  useEffect(() => {
    if (!ativo || !userId) return;

    // Quem acabou de entrar começa do zero (não herda a inatividade de antes do login)
    const entrou = ultimoLogin ? new Date(ultimoLogin).getTime() : 0;
    const ultima = lerUltima();
    if (ultima == null || entrou > ultima) marcarAgora();

    let encerrando = false;
    let gravadoEm = 0;

    const verificar = async () => {
      if (encerrando) return;
      if (telaSemInatividade(caminho.current)) { marcarAgora(); return; }
      if (!inativoDemais(lerUltima(), Date.now())) return;
      encerrando = true;
      logActivity({ actionType: "logout", module: "Autenticação", description: "Sessão encerrada por inatividade (24 horas sem uso)" });
      try { await supabase.auth.signOut({ scope: "local" }); } catch { /* segue para a tela de login */ }
      try { localStorage.removeItem(CHAVE_ULTIMA_ATIVIDADE); } catch { /* idem */ }
      window.location.href = "/login?motivo=inatividade";
    };

    const usou = () => {
      if (encerrando) return;
      const agora = Date.now();
      if (agora - gravadoEm < 30_000) return;
      // Se a página ficou parada além do limite (computador hibernado), encerra em vez de renovar
      if (inativoDemais(lerUltima(), agora)) { verificar(); return; }
      gravadoEm = agora;
      marcarAgora();
    };
    const voltouParaAba = () => { if (document.visibilityState === "visible") verificar(); };

    verificar();
    const eventos = ["mousedown", "mousemove", "keydown", "touchstart", "wheel", "scroll"] as const;
    eventos.forEach((e) => window.addEventListener(e, usou, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", voltouParaAba);
    const relogio = window.setInterval(verificar, 60_000);

    return () => {
      eventos.forEach((e) => window.removeEventListener(e, usou, { capture: true } as EventListenerOptions));
      document.removeEventListener("visibilitychange", voltouParaAba);
      window.clearInterval(relogio);
    };
  }, [ativo, userId, ultimoLogin]);
}
