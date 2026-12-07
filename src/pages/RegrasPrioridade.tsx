import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Save, RefreshCw, ChevronLeft } from "@/lib/icons";
import { PageHeader } from "@/components/ui/page-header";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import { useNavigate } from "react-router-dom";

const PRIORIDADES: { key: string; tone: StatusTone }[] = [
  { key: "Baixa",    tone: "neutro" },
  { key: "Média",    tone: "info" },
  { key: "Alta",     tone: "laranja" },
  { key: "Crítica",  tone: "perigo" },
];

type Regra = {
  id?: string;
  prioridade: string;
  prazo_horas: number;
  resposta_horas?: number | null;
};

export default function RegrasPrioridade() {
  const { companyId } = useCompany();
  const navigate = useNavigate();
  const [regras, setRegras] = useState<Record<string, number>>({
    Baixa: 720, Média: 360, Alta: 168, Crítica: 24,
  });
  const [resposta, setResposta] = useState<Record<string, number>>({
    Baixa: 48, Média: 24, Alta: 4, Crítica: 2,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const fetchRegras = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    const { data } = await (supabase as any)
      .from("prioridade_regras")
      .select("prioridade, prazo_horas, resposta_horas")
      .eq("company_id", companyId);

    if (data && data.length > 0) {
      const map: Record<string, number> = {};
      const mapResp: Record<string, number> = {};
      data.forEach((r: Regra) => {
        map[r.prioridade] = r.prazo_horas;
        if (r.resposta_horas) mapResp[r.prioridade] = r.resposta_horas;
      });
      setRegras(prev => ({ ...prev, ...map }));
      setResposta(prev => ({ ...prev, ...mapResp }));
    }
    setLoading(false);
  }, [companyId]);

  useEffect(() => { fetchRegras(); }, [fetchRegras]);

  const handleSave = async () => {
    if (!companyId) return;
    setSaving(true);
    try {
      for (const [prioridade, prazo_horas] of Object.entries(regras)) {
        await (supabase as any)
          .from("prioridade_regras")
          .upsert({ company_id: companyId, prioridade, prazo_horas, resposta_horas: resposta[prioridade] || null }, { onConflict: "company_id,prioridade" });
      }
      toast({ title: "Regras de prioridade salvas!" });
    } catch (e: any) {
      toast({ title: "Erro ao salvar", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const formatPrazo = (horas: number) => {
    if (horas < 24) return `${horas}h`;
    if (horas < 168) return `${Math.floor(horas / 24)} dia(s)`;
    if (horas < 720) return `${Math.floor(horas / 168)} semana(s)`;
    return `${Math.floor(horas / 720)} mês(es)`;
  };

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Header */}
      <div className="flex items-start gap-2">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <PageHeader
          className="flex-1"
          breadcrumb={["Configurações", "Regras de Prioridade"]}
          title="Regras de Prioridade"
          description="Prazo para responder ao chamado e para concluir a O.S., por prioridade."
          actions={
            <>
              <Button variant="outline" size="icon" onClick={fetchRegras}>
                <RefreshCw className="h-4 w-4" />
              </Button>
              <Button onClick={handleSave} disabled={saving}>
                <Save className="h-4 w-4 mr-2" />
                {saving ? "Salvando..." : "Salvar"}
              </Button>
            </>
          }
        />
      </div>

      {/* Info */}
      <div className="rounded-lg bg-primary/5 border border-primary/10 p-4 text-sm text-muted-foreground">
        <strong className="text-foreground">Responder ao chamado:</strong> tempo para aceitar ou recusar um chamado aberto pelo solicitante.{" "}
        <strong className="text-foreground">Concluir a O.S.:</strong> prazo de SLA da O.S., contado a partir da abertura. Se houver uma regra por tipo de serviço em Definições de SLA, ela vale no lugar desta. O acompanhamento fica em Relatórios › Prazos (SLA).
      </div>

      {/* Regras */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}
        </div>
      ) : (
        <div className="space-y-4">
          {PRIORIDADES.map(({ key, tone }) => (
            <Card key={key}>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <StatusDot tone={tone}>{key}</StatusDot>
                  <span className="text-muted-foreground font-normal">
                    → responder em <strong className="text-foreground">{formatPrazo(resposta[key] || 24)}</strong> · concluir em <strong className="text-foreground">{formatPrazo(regras[key] || 24)}</strong>
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="mb-4">
                  <label className="text-xs font-medium text-muted-foreground block mb-1">
                    Responder ao chamado em (horas)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="number"
                      min="1"
                      value={resposta[key] || ""}
                      onChange={e => setResposta(prev => ({ ...prev, [key]: parseInt(e.target.value) || 0 }))}
                      className="w-40"
                    />
                    {[1, 2, 4, 8, 24, 48].map(v => (
                      <button
                        key={v}
                        onClick={() => setResposta(prev => ({ ...prev, [key]: v }))}
                        className={`text-xs px-2 py-1 rounded border transition-colors ${
                          resposta[key] === v ? "bg-primary text-white border-primary" : "bg-card hover:bg-accent border-border"
                        }`}
                      >
                        {v}h
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex-1">
                    <label className="text-xs font-medium text-muted-foreground block mb-1">
                      Concluir a O.S. em (horas)
                    </label>
                    <Input
                      type="number"
                      min="1"
                      value={regras[key] || ""}
                      onChange={e => setRegras(prev => ({
                        ...prev,
                        [key]: parseInt(e.target.value) || 0
                      }))}
                      className="w-40"
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { label: "24h", value: 24 },
                      { label: "3 dias", value: 72 },
                      { label: "7 dias", value: 168 },
                      { label: "15 dias", value: 360 },
                      { label: "30 dias", value: 720 },
                      { label: "60 dias", value: 1440 },
                      { label: "90 dias", value: 2160 },
                      { label: "1 ano", value: 8760 },
                    ].map(({ label, value }) => (
                      <button
                        key={value}
                        onClick={() => setRegras(prev => ({ ...prev, [key]: value }))}
                        className={`text-xs px-2 py-1 rounded border transition-colors ${
                          regras[key] === value
                            ? "bg-primary text-white border-primary"
                            : "bg-card hover:bg-accent border-border"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}