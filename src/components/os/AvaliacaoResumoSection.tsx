import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Star, CheckCircle2, Clock } from "@/lib/icons";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { StatusDot } from "@/components/ui/status-dot";

type Avaliacao = {
  status: string;
  nota_geral: number | null;
  decisao: string | null;
  avaliado_por_nome: string | null;
  avaliado_em: string | null;
  comentarios_fiscal: string | null;
};

const DECISAO_LABEL: Record<string, string> = {
  aprovado: "Serviço aprovado",
  aprovado_com_ressalvas: "Aprovado com ressalvas",
  reprovado: "Serviço reprovado",
};

export default function AvaliacaoResumoSection({ osId }: { osId: string }) {
  const [avaliacao, setAvaliacao] = useState<Avaliacao | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const { data } = await (supabase as any)
        .from("avaliacoes_os")
        .select("status, nota_geral, decisao, avaliado_por_nome, avaliado_em, comentarios_fiscal")
        .eq("os_id", osId)
        .maybeSingle();
      if (active) {
        setAvaliacao(data || null);
        setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [osId]);

  if (loading || !avaliacao || avaliacao.status !== "avaliada") return null;

  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-foreground flex items-center gap-1.5">
        <CheckCircle2 className="h-4 w-4 text-muted-foreground" /> Avaliação de Qualidade
      </p>
      <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-0.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star key={n} className={cn("h-4 w-4", (avaliacao.nota_geral || 0) >= n ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30")} />
            ))}
          </div>
          {avaliacao.decisao && (
            <StatusDot
              className="text-xs"
              tone={avaliacao.decisao === "reprovado" ? "perigo" : avaliacao.decisao === "aprovado_com_ressalvas" ? "atencao" : "sucesso"}
            >
              {DECISAO_LABEL[avaliacao.decisao] || avaliacao.decisao}
            </StatusDot>
          )}
          {avaliacao.avaliado_em && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              {avaliacao.avaliado_por_nome ? `${avaliacao.avaliado_por_nome} · ` : ""}
              {format(new Date(avaliacao.avaliado_em), "dd/MM/yyyy", { locale: ptBR })}
            </span>
          )}
        </div>
        {avaliacao.comentarios_fiscal && (
          <p className="text-xs text-muted-foreground">{avaliacao.comentarios_fiscal}</p>
        )}
      </div>
    </div>
  );
}
