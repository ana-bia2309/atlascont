import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { StatusDot } from "@/components/ui/status-dot";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { CalendarCheck, CalendarClock, CalendarRange, Loader2 } from "@/lib/icons";
import { agruparPorDia, textoAcesso, type ItemAgenda } from "@/lib/agendaCliente";

export type RespostaAcesso = { tipo: ItemAgenda["tipo"]; id: string; situacao: "confirmado" | "outro_horario"; sugestao?: string; observacao?: string; nome?: string };

const NOME_SALVO = "atlas-portal-nome";
const lerNome = () => { try { return localStorage.getItem(NOME_SALVO) || ""; } catch { return ""; } };
const guardarNome = (n: string) => { try { localStorage.setItem(NOME_SALVO, n); } catch { /* sem storage */ } };

/** Portal do cliente › Agenda: preventivas e visitas dos próximos 45 dias, com confirmar acesso ou pedir outro horário. */
export function AgendaCliente({ itens, onResponder }: { itens: ItemAgenda[]; onResponder?: (r: RespostaAcesso) => Promise<void> }) {
  const [aberto, setAberto] = useState<{ item: ItemAgenda; situacao: RespostaAcesso["situacao"] } | null>(null);
  const [nome, setNome] = useState(lerNome);
  const [sugestao, setSugestao] = useState("");
  const [observacao, setObservacao] = useState("");
  const [enviando, setEnviando] = useState(false);
  const grupos = agruparPorDia(itens);

  const abrir = (item: ItemAgenda, situacao: RespostaAcesso["situacao"]) => {
    setAberto({ item, situacao }); setSugestao(""); setObservacao("");
  };

  const enviar = async () => {
    if (!aberto || !onResponder) return;
    if (aberto.situacao === "outro_horario" && !sugestao.trim()) { toast({ title: "Diga qual dia ou horário fica melhor", variant: "destructive" }); return; }
    setEnviando(true);
    try {
      await onResponder({ tipo: aberto.item.tipo, id: aberto.item.id, situacao: aberto.situacao, sugestao: sugestao.trim(), observacao: observacao.trim(), nome: nome.trim() });
      if (nome.trim()) guardarNome(nome.trim());
      toast({ title: aberto.situacao === "confirmado" ? "Acesso confirmado" : "Pedido enviado", description: aberto.situacao === "confirmado" ? "A equipe já sabe que pode ir." : "A equipe vai ver o horário que você sugeriu e remarcar." });
      setAberto(null);
    } catch (e: any) {
      toast({ title: "Não foi possível enviar", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setEnviando(false);
    }
  };

  if (!itens.length) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
        <CalendarRange className="mx-auto mb-2 h-6 w-6" />
        Nenhuma manutenção programada para os próximos 45 dias.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Manutenções programadas nas suas unidades. Confirme se a equipe terá acesso ou sugira outro horário.</p>
      {grupos.map((g) => (
        <section key={g.data} className="overflow-hidden rounded-xl border bg-card">
          <div className="border-b bg-muted/40 px-5 py-2 text-sm font-semibold">{g.rotulo}</div>
          <div className="divide-y">
            {g.itens.map((i) => {
              const a = textoAcesso(i.acesso);
              return (
                <div key={`${i.tipo}-${i.id}`} className="flex flex-col gap-2 px-5 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="font-medium">{i.titulo || (i.tipo === "preventiva" ? "Manutenção preventiva" : "Visita técnica")}</div>
                    <div className="text-xs text-muted-foreground">{[i.tipo === "preventiva" ? "Preventiva" : "Visita", i.codigo, i.unidade, i.local].filter(Boolean).join(" · ")}</div>
                    <StatusDot tone={a.tom} className="mt-1 text-xs">{a.texto}</StatusDot>
                  </div>
                  {onResponder && (
                    <div className="flex shrink-0 gap-2">
                      {i.acesso?.situacao !== "confirmado" && (
                        <Button size="sm" className="gap-1.5" onClick={() => abrir(i, "confirmado")}><CalendarCheck className="h-3.5 w-3.5" /> Confirmar acesso</Button>
                      )}
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => abrir(i, "outro_horario")}><CalendarClock className="h-3.5 w-3.5" /> Outro horário</Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <Dialog open={!!aberto} onOpenChange={(v) => !v && !enviando && setAberto(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{aberto?.situacao === "confirmado" ? "Confirmar acesso" : "Pedir outro horário"}</DialogTitle>
            <DialogDescription>{aberto?.item.titulo} · {aberto ? agruparPorDia([aberto.item])[0]?.rotulo : ""}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {aberto?.situacao === "outro_horario" && (
              <div>
                <Label>Qual dia ou horário fica melhor? *</Label>
                <Input value={sugestao} maxLength={200} placeholder="Ex.: sexta à tarde, depois das 14h" onChange={(e) => setSugestao(e.target.value)} />
              </div>
            )}
            <div>
              <Label>Observação (opcional)</Label>
              <Textarea rows={2} value={observacao} maxLength={500} placeholder={aberto?.situacao === "confirmado" ? "Ex.: retirar a chave na portaria" : "Ex.: a sala estará ocupada com reunião"} onChange={(e) => setObservacao(e.target.value)} />
            </div>
            <div>
              <Label>Seu nome</Label>
              <Input value={nome} maxLength={120} placeholder="Para a equipe saber com quem falar" onChange={(e) => setNome(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={enviando} onClick={() => setAberto(null)}>Cancelar</Button>
            <Button onClick={enviar} disabled={enviando} className="gap-1.5">{enviando && <Loader2 className="h-4 w-4 animate-spin" />} Enviar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
