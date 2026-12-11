import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ehVisitanteDemo } from "@/lib/demo";

export type EstadoSegundaEtapa = "verificando" | "ok" | "codigo" | "cadastrar";

/**
 * Depois do login: falta o código do app (quem ativou a confirmação em duas etapas)
 * ou falta cadastrar (administrador que ainda não ativou)?
 * Se a verificação falhar (sem internet etc.), não trava a tela: o banco continua
 * protegendo os dados de quem ativou e não digitou o código.
 */
export function useSegundaEtapa(userId: string | null | undefined, email?: string | null) {
  const [estado, setEstado] = useState<EstadoSegundaEtapa>("verificando");
  const [fatorId, setFatorId] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    if (!userId) { setEstado("verificando"); return; }
    // Conta de visitante da demonstração é compartilhada: não usa a confirmação
    if (ehVisitanteDemo(email)) { setEstado("ok"); return; }
    setEstado("verificando");
    (async () => {
      try {
        const [{ data: nivel }, { data: fatores }] = await Promise.all([
          supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
          supabase.auth.mfa.listFactors(),
        ]);
        const verificado = (fatores?.totp || []).find((f: any) => f.status === "verified");
        if (!vivo) return;
        if (verificado && nivel?.currentLevel !== "aal2") {
          setFatorId(verificado.id);
          setEstado("codigo");
          return;
        }
        if (!verificado) {
          const { data: obrigatoria } = await (supabase as any).rpc("segunda_etapa_obrigatoria");
          if (!vivo) return;
          if (obrigatoria) { setEstado("cadastrar"); return; }
        }
        setEstado("ok");
      } catch {
        if (vivo) setEstado("ok");
      }
    })();
    return () => { vivo = false; };
  }, [userId, email]);

  return { estado, fatorId };
}
