import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { AlertTriangle, Camera, CheckCircle2, Loader2, Phone, X } from "@/lib/icons";
import { enviarFoto } from "@/lib/portalSolicitante";
import {
  TIPOS_SERVICO, URGENCIA, empresaDoLink, enviarPedido, validarPedido, type FormPedido, type Urgencia,
} from "@/lib/pedidoOrcamento";

const vazio: FormPedido = {
  nome: "", empresa: "", documento: "", email: "", telefone: "", endereco: "", tipo: "", urgencia: "normal", descricao: "", aceite: false,
};

/** Página pública: qualquer pessoa pede um orçamento à empresa, sem login. */
export default function PedirOrcamento() {
  const { token = "" } = useParams();
  const [empresa, setEmpresa] = useState<{ nome: string; logo_url: string | null; telefone: string | null } | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [f, setF] = useState<FormPedido>(vazio);
  const [fotos, setFotos] = useState<File[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [codigo, setCodigo] = useState<string | null>(null);
  const inputFoto = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = "Pedir orçamento";
    empresaDoLink(token).then((e) => { setEmpresa(e); if (e) document.title = `Pedir orçamento — ${e.nome}`; })
      .catch(() => setEmpresa(null)).finally(() => setCarregando(false));
  }, [token]);

  const campo = (k: keyof FormPedido) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const enviar = async () => {
    setErro(null);
    const problema = validarPedido(f);
    if (problema) { setErro(problema); return; }
    setEnviando(true);
    try {
      const caminhos: string[] = [];
      for (const foto of fotos) caminhos.push(await enviarFoto(foto));
      const r = await enviarPedido(token, f, caminhos);
      setCodigo(r.codigo);
      window.scrollTo({ top: 0 });
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  };

  if (carregando) {
    return <div className="mx-auto max-w-xl space-y-4 p-6"><Skeleton className="h-12" /><Skeleton className="h-96" /></div>;
  }
  if (!empresa) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/40 p-6 text-center">
        <div className="space-y-2">
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-600" />
          <p className="font-semibold">Link não encontrado</p>
          <p className="text-sm text-muted-foreground">Confira o endereço ou peça o link de novo à empresa.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/40">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-4">
          {empresa.logo_url
            ? <img src={empresa.logo_url} alt="" className="h-10 w-10 rounded-lg border bg-white object-contain" />
            : <img src="/icons/icon-128.png" alt="" className="h-10 w-10 object-contain" />}
          <div className="min-w-0">
            <div className="truncate font-bold">{empresa.nome}</div>
            <div className="text-xs text-muted-foreground">Pedido de orçamento</div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-4 p-4 pb-10">
        {codigo ? (
          <section className="rounded-2xl border bg-card p-6 text-center space-y-3">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white"><CheckCircle2 className="h-8 w-8" /></span>
            <h1 className="text-xl font-bold">Pedido {codigo} enviado!</h1>
            <p className="text-sm text-muted-foreground">
              A {empresa.nome} recebeu o seu pedido e vai preparar o orçamento. Você recebe o orçamento por e-mail ou WhatsApp
              e pode aprovar ou recusar pelo próprio link, sem precisar de cadastro.
            </p>
            {empresa.telefone && (
              <p className="text-sm flex items-center justify-center gap-1.5"><Phone className="h-4 w-4" /> Dúvidas: {empresa.telefone}</p>
            )}
            <Button variant="outline" onClick={() => { setCodigo(null); setF(vazio); setFotos([]); }}>Fazer outro pedido</Button>
          </section>
        ) : (
          <>
            <div>
              <h1 className="text-2xl font-bold">Peça um orçamento</h1>
              <p className="text-sm text-muted-foreground">Conte o que você precisa. Leva 2 minutos e não precisa de cadastro.</p>
            </div>

            <section className="rounded-2xl border bg-card p-4 sm:p-5 space-y-4">
              <h2 className="font-semibold">Seus dados</h2>
              <div>
                <Label htmlFor="nome">Nome *</Label>
                <Input id="nome" value={f.nome} onChange={campo("nome")} autoComplete="name" className="h-11 mt-1" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="empresa">Empresa ou condomínio</Label>
                  <Input id="empresa" value={f.empresa} onChange={campo("empresa")} autoComplete="organization" className="h-11 mt-1" />
                </div>
                <div>
                  <Label htmlFor="doc">CPF ou CNPJ</Label>
                  <Input id="doc" value={f.documento} onChange={campo("documento")} inputMode="numeric" className="h-11 mt-1" />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="email">E-mail *</Label>
                  <Input id="email" type="email" value={f.email} onChange={campo("email")} autoComplete="email" className="h-11 mt-1" />
                </div>
                <div>
                  <Label htmlFor="tel">Telefone / WhatsApp *</Label>
                  <Input id="tel" value={f.telefone} onChange={campo("telefone")} inputMode="tel" autoComplete="tel" placeholder="(00) 00000-0000" className="h-11 mt-1" />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border bg-card p-4 sm:p-5 space-y-4">
              <h2 className="font-semibold">O que você precisa</h2>
              <div>
                <Label>Tipo de serviço</Label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {TIPOS_SERVICO.map((t) => (
                    <button key={t} type="button" onClick={() => setF({ ...f, tipo: f.tipo === t ? "" : t })}
                      className={cn("h-10 rounded-full border px-3.5 text-sm font-medium",
                        f.tipo === t ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/50")}>
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <Label htmlFor="desc">Descreva o serviço *</Label>
                <Textarea id="desc" value={f.descricao} onChange={campo("descricao")} rows={5} maxLength={3000} className="mt-1 text-base"
                  placeholder="Ex.: instalar 2 aparelhos de ar-condicionado de 12.000 BTU em salas do 3º andar; já existe ponto elétrico." />
              </div>
              <div>
                <Label htmlFor="end">Endereço do serviço *</Label>
                <Input id="end" value={f.endereco} onChange={campo("endereco")} autoComplete="street-address" className="h-11 mt-1"
                  placeholder="Rua, número, bairro, cidade" />
              </div>
              <div>
                <Label>Urgência</Label>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(Object.keys(URGENCIA) as Urgencia[]).map((u) => (
                    <button key={u} type="button" onClick={() => setF({ ...f, urgencia: u })}
                      className={cn("h-10 rounded-lg border text-sm font-medium",
                        f.urgencia === u ? "border-primary bg-primary/10 text-primary" : "bg-card hover:border-primary/50")}>
                      {URGENCIA[u]}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <Label>Fotos <span className="font-normal text-muted-foreground">(opcional, até 5)</span></Label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {fotos.map((foto, i) => (
                    <div key={i} className="relative h-20 w-20">
                      <img src={URL.createObjectURL(foto)} alt="" className="h-20 w-20 rounded-lg border object-cover" />
                      <button type="button" onClick={() => setFotos(fotos.filter((_, j) => j !== i))}
                        className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-background" aria-label="Remover foto">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {fotos.length < 5 && (
                    <button type="button" onClick={() => inputFoto.current?.click()}
                      className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-xs text-muted-foreground hover:border-primary/50">
                      <Camera className="h-5 w-5" /> Adicionar
                    </button>
                  )}
                </div>
                <input ref={inputFoto} type="file" accept="image/*" multiple className="hidden"
                  onChange={(e) => { const novas = Array.from(e.target.files || []).filter((x) => x.type.startsWith("image/")); setFotos([...fotos, ...novas].slice(0, 5)); e.target.value = ""; }} />
              </div>
            </section>

            <label className="flex items-start gap-2.5 text-sm">
              <Checkbox checked={f.aceite} onCheckedChange={(v) => setF({ ...f, aceite: !!v })} className="mt-0.5" />
              <span className="text-muted-foreground">
                Autorizo a {empresa.nome} a usar estes dados para responder ao meu pedido e enviar o orçamento.
              </span>
            </label>

            {erro && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
            <Button className="h-12 w-full text-base gap-2" onClick={enviar} disabled={enviando}>
              {enviando ? <><Loader2 className="h-4 w-4 animate-spin" /> Enviando…</> : "Enviar pedido de orçamento"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">Feito com Atlas Control</p>
          </>
        )}
      </main>
    </div>
  );
}
