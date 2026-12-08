import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { StatTile } from "@/components/ui/stat-tile";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Bot, RefreshCw } from "@/lib/icons";

const SUPER_ADMIN_EMAIL = "anafranca00@icloud.com";

type Linha = {
  empresa: string; company_id: string | null; demo: boolean;
  perguntas_hoje: number; perguntas_7_dias: number; perguntas_periodo: number;
  usuarios: number; tokens_entrada: number; tokens_saida: number; custo_usd: number; ultima: string | null;
};
type Config = {
  limite_usuario_dia: number; limite_demo_visita: number; limite_demo_dia: number;
  max_tokens_usuario: number; max_tokens_demo: number;
};

const usd = (v: number) => `US$ ${Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (v: number) => Number(v || 0).toLocaleString("pt-BR");

/** Super Admin › Uso da IA: quanto cada empresa usa a IA e os limites por dia. */
export default function UsoIA() {
  const { session } = useAuth();
  const isSuperAdmin = session?.user?.email === SUPER_ADMIN_EMAIL;
  const [dias, setDias] = useState("30");
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [cfg, setCfg] = useState<Config | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    const [r, c] = await Promise.all([
      (supabase as any).rpc("ia_uso_resumo", { p_dias: Number(dias) }),
      (supabase as any).from("ia_config").select("limite_usuario_dia, limite_demo_visita, limite_demo_dia, max_tokens_usuario, max_tokens_demo").maybeSingle(),
    ]);
    if (r.error) toast({ title: "Não foi possível carregar o uso", description: r.error.message, variant: "destructive" });
    setLinhas((r.data || []) as Linha[]);
    setCfg(c.data ?? null);
    setCarregando(false);
  }, [dias]);

  useEffect(() => { if (isSuperAdmin) carregar(); }, [isSuperAdmin, carregar]);

  if (session && !isSuperAdmin) return <Navigate to="/dashboard" replace />;

  const salvar = async () => {
    if (!cfg) return;
    setSalvando(true);
    const { error } = await (supabase as any).from("ia_config").update({ ...cfg, updated_at: new Date().toISOString() }).eq("id", true);
    setSalvando(false);
    if (error) { toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Limites salvos", description: "Valem a partir da próxima pergunta." });
  };

  const total = linhas.reduce((s, l) => ({
    hoje: s.hoje + Number(l.perguntas_hoje), periodo: s.periodo + Number(l.perguntas_periodo), custo: s.custo + Number(l.custo_usd),
  }), { hoje: 0, periodo: 0, custo: 0 });

  const campo = (k: keyof Config, rotulo: string, ajuda: string) => (
    <div className="space-y-1">
      <Label htmlFor={k}>{rotulo}</Label>
      <Input id={k} type="number" min={0} value={cfg?.[k] ?? ""} onChange={(e) => cfg && setCfg({ ...cfg, [k]: Number(e.target.value) })} />
      <p className="text-xs text-muted-foreground">{ajuda}</p>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={["Super Admin", "Uso da IA"]}
        title="Uso da IA"
        description="Quantas perguntas cada empresa fez à IA Atlas e quanto isso custou. Só quem está logado usa a IA, dentro dos limites abaixo."
        actions={
          <div className="flex gap-2">
            <Select value={dias} onValueChange={setDias}>
              <SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="7">Últimos 7 dias</SelectItem>
                <SelectItem value="30">Últimos 30 dias</SelectItem>
                <SelectItem value="90">Últimos 90 dias</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="icon" onClick={carregar} title="Atualizar"><RefreshCw className="h-4 w-4" /></Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile label="Perguntas hoje" value={num(total.hoje)} />
        <StatTile label={`Perguntas em ${dias} dias`} value={num(total.periodo)} />
        <StatTile label={`Custo em ${dias} dias`} value={usd(total.custo)} detalhe="valor cobrado pela Anthropic, em dólar" />
      </div>

      <div className="overflow-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Empresa</TableHead>
              <TableHead className="text-right">Hoje</TableHead>
              <TableHead className="text-right">7 dias</TableHead>
              <TableHead className="text-right">{dias} dias</TableHead>
              <TableHead className="text-right">Pessoas</TableHead>
              <TableHead className="text-right">Custo</TableHead>
              <TableHead className="text-right">Última pergunta</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {carregando ? (
              <TableRow><TableCell colSpan={7}><Skeleton className="h-6" /></TableCell></TableRow>
            ) : linhas.length === 0 ? (
              <TableRow><TableCell colSpan={7}>
                <EmptyState icon={Bot} title="Nenhuma pergunta no período" description="As perguntas feitas à IA Atlas aparecem aqui, por empresa." className="py-6" />
              </TableCell></TableRow>
            ) : linhas.map((l) => (
              <TableRow key={`${l.empresa}-${l.demo}`}>
                <TableCell className="font-medium">{l.empresa}</TableCell>
                <TableCell className="text-right tabular-nums">{num(l.perguntas_hoje)}</TableCell>
                <TableCell className="text-right tabular-nums">{num(l.perguntas_7_dias)}</TableCell>
                <TableCell className="text-right tabular-nums">{num(l.perguntas_periodo)}</TableCell>
                <TableCell className="text-right tabular-nums">{l.demo ? "—" : num(l.usuarios)}</TableCell>
                <TableCell className="text-right tabular-nums">{usd(l.custo_usd)}</TableCell>
                <TableCell className="text-right text-xs text-muted-foreground">{l.ultima ? format(new Date(l.ultima), "dd/MM HH:mm") : "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div>
            <h2 className="font-semibold">Limites por dia</h2>
            <p className="text-sm text-muted-foreground">Quem passa do limite recebe uma mensagem educada e volta a perguntar no dia seguinte.</p>
          </div>
          {!cfg ? <Skeleton className="h-24" /> : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {campo("limite_usuario_dia", "Perguntas por pessoa, por dia", "Para os usuários das empresas.")}
              {campo("limite_demo_visita", "Perguntas por visita na demonstração", "Cada clique em Ver demonstração conta como uma visita.")}
              {campo("limite_demo_dia", "Perguntas da demonstração, por dia", "Somando todos os visitantes. É o teto de segurança.")}
              {campo("max_tokens_usuario", "Tamanho máximo da resposta (empresas)", "Em tokens. 6.000 dá para relatórios grandes.")}
              {campo("max_tokens_demo", "Tamanho máximo da resposta (demonstração)", "Em tokens. 2.000 é uma resposta de uma página.")}
            </div>
          )}
          <Button onClick={salvar} disabled={!cfg || salvando}>{salvando ? "Salvando…" : "Salvar limites"}</Button>
        </CardContent>
      </Card>
    </div>
  );
}
