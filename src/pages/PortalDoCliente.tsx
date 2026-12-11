import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { format } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle } from "@/lib/icons";
import { PainelContrato, type Portal } from "@/components/portal/PainelContrato";
import type { RespostaAcesso } from "@/components/portal/AgendaCliente";

const FUNCAO = "https://tayxbbpyxbomiatbiirx.supabase.co/functions/v1/portal-cliente";

export default function PortalDoCliente() {
  const { token } = useParams();
  const [dados, setDados] = useState<Portal | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // Link do e-mail mensal: ?aba=relatorio&mes=AAAA-MM abre direto no relatório
  const [params] = useState(() => new URLSearchParams(window.location.search));
  const [aba, setAba] = useState(() => {
    const pedida = params.get("aba") || "";
    return ["servicos", "agenda", "relatorio", "planta", "medicoes", "documentos"].includes(pedida) ? pedida : "servicos";
  });

  const carregar = () =>
    fetch(`${FUNCAO}?t=${encodeURIComponent(token || "")}`)
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Não foi possível abrir o portal.");
        setDados(j);
      })
      .catch((e) => setErro(e.message));

  useEffect(() => {
    document.title = "Portal do cliente";
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Relatório do mês e plantas (chamadas extras ao portal)
  const buscar = useCallback(async (query: string) => {
    const r = await fetch(`${FUNCAO}?t=${encodeURIComponent(token || "")}&${query}`);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Não foi possível carregar.");
    return j;
  }, [token]);

  // Agenda: confirmar acesso ou pedir outro horário
  const responderAcesso = async (r: RespostaAcesso) => {
    const resp = await fetch(`${FUNCAO}?t=${encodeURIComponent(token || "")}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "acesso", ...r }),
    });
    const j = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(j.error || "Não foi possível enviar.");
    await carregar();
  };

  if (erro) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-center">
        <div className="max-w-sm space-y-2">
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-600" />
          <p className="font-semibold">Portal indisponível</p>
          <p className="text-sm text-muted-foreground">{erro}</p>
        </div>
      </div>
    );
  }
  if (!dados) {
    return <div className="mx-auto max-w-5xl space-y-4 p-4"><Skeleton className="h-20" /><Skeleton className="h-28" /><Skeleton className="h-72" /></div>;
  }

  const { empresa } = dados;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-4">
          {empresa.logo_url ? <img src={empresa.logo_url} alt="" className="h-10 w-10 rounded object-contain" /> : null}
          <div className="min-w-0">
            <div className="truncate font-semibold">{empresa.nome}</div>
            <div className="text-xs text-muted-foreground">Portal do cliente</div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 p-4">
        <PainelContrato dados={dados} aba={aba} onAbaChange={setAba} mesRelatorio={params.get("mes")} onResponderAcesso={responderAcesso} buscar={buscar} />

        <p className="pb-6 text-center text-xs text-muted-foreground">
          Atualizado em {format(new Date(dados.gerado_em), "dd/MM/yyyy 'às' HH:mm")}
          {empresa.telefone ? ` · Dúvidas: ${empresa.telefone}` : ""}
        </p>
      </main>
    </div>
  );
}
