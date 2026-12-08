import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { AlertTriangle, Camera, CheckCircle2, ChevronRight, Copy, Loader2, MapPin, MessageCircle, Phone, X } from "@/lib/icons";
import { buildPublicAppUrl } from "@/lib/publicAppUrl";
import { enviarFoto } from "@/lib/portalSolicitante";
import { UFS, buscarCep, mascaraCep, mascaraCnpj, mascaraCpf, mascaraTelefone, soDigitos } from "@/lib/formatosBR";
import {
  CONTATO, FORM_VAZIO, PERIODO, TIPOS_IMOVEL, TIPOS_SERVICO, URGENCIA, empresaDoLink, enviarPedido, guardarMeuPedido,
  meusPedidos, validarPedido,
  type Contato, type ErrosPedido, type FormPedido, type Periodo, type Urgencia,
} from "@/lib/pedidoOrcamento";

/** Ordem dos campos na tela, para rolar até o primeiro erro */
const ORDEM: (keyof FormPedido)[] = [
  "nome", "empresa", "documento", "email", "telefone", "cep", "logradouro", "numero", "bairro", "cidade", "uf",
  "descricao", "prazo_desejado", "aceite",
];

const chaveRascunho = (token: string) => `pedido-orcamento-rascunho:${token}`;

/** Botões de escolha (um ou vários) */
function Opcoes<T extends string>({ valor, opcoes, onChange, multiplo }: {
  valor: T | T[]; opcoes: Record<T, string>; onChange: (v: any) => void; multiplo?: boolean;
}) {
  const marcado = (k: T) => (Array.isArray(valor) ? valor.includes(k) : valor === k);
  return (
    <div className="mt-1.5 flex flex-wrap gap-2">
      {(Object.keys(opcoes) as T[]).map((k) => (
        <button key={k} type="button" aria-pressed={marcado(k)}
          onClick={() => {
            if (!multiplo) return onChange(k);
            const lista = valor as T[];
            onChange(lista.includes(k) ? lista.filter((x) => x !== k) : [...lista, k]);
          }}
          className={cn("h-10 rounded-full border px-3.5 text-sm font-medium transition-colors",
            marcado(k) ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/50")}>
          {opcoes[k]}
        </button>
      ))}
    </div>
  );
}

function Erro({ msg }: { msg?: string }) {
  return msg ? <p className="mt-1 text-xs text-red-600">{msg}</p> : null;
}

/** Página pública: qualquer pessoa pede um orçamento à empresa, sem login. */
export default function PedirOrcamento() {
  const { token = "" } = useParams();
  const [empresa, setEmpresa] = useState<{ nome: string; logo_url: string | null; telefone: string | null } | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [f, setF] = useState<FormPedido>(FORM_VAZIO);
  const [erros, setErros] = useState<ErrosPedido>({});
  const [fotos, setFotos] = useState<File[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [codigo, setCodigo] = useState<string | null>(null);
  const [linkAcomp, setLinkAcomp] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [anteriores, setAnteriores] = useState(() => meusPedidos(token));
  const [cepStatus, setCepStatus] = useState<"" | "buscando" | "achou" | "nao_achou">("");
  const inputFoto = useRef<HTMLInputElement>(null);
  const numeroRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = "Pedir orçamento";
    empresaDoLink(token).then((e) => { setEmpresa(e); if (e) document.title = `Pedir orçamento — ${e.nome}`; })
      .catch(() => setEmpresa(null)).finally(() => setCarregando(false));
    // Rascunho salvo neste aparelho (se a pessoa fechou a página sem enviar)
    try {
      const salvo = localStorage.getItem(chaveRascunho(token));
      if (salvo) setF({ ...FORM_VAZIO, ...JSON.parse(salvo), aceite: false });
    } catch { /* sem rascunho */ }
    // Veio da calculadora de BTU (ou de outro link pronto): já preenche o serviço e a descrição
    const url = new URLSearchParams(window.location.search);
    const tipo = url.get("tipo");
    const descricao = url.get("descricao");
    if (tipo || descricao) {
      setF((atual) => ({
        ...atual,
        ...(tipo && TIPOS_SERVICO.includes(tipo) ? { tipo } : {}),
        ...(descricao ? { descricao: descricao.slice(0, 2000) } : {}),
      }));
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [token]);

  // Guarda o rascunho enquanto a pessoa preenche
  useEffect(() => {
    if (codigo) return;
    try {
      const { aceite: _a, ...resto } = f;
      localStorage.setItem(chaveRascunho(token), JSON.stringify(resto));
    } catch { /* navegador sem armazenamento */ }
  }, [f, token, codigo]);

  const muda = <K extends keyof FormPedido>(k: K, v: FormPedido[K]) => {
    setF((atual) => ({ ...atual, [k]: v }));
    if (erros[k]) setErros((e) => ({ ...e, [k]: undefined }));
  };
  const texto = (k: keyof FormPedido) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => muda(k, e.target.value as never);

  const aoMudarCep = async (valor: string) => {
    const cep = mascaraCep(valor);
    muda("cep", cep);
    if (soDigitos(cep).length !== 8) { setCepStatus(""); return; }
    setCepStatus("buscando");
    const end = await buscarCep(cep);
    if (!end) { setCepStatus("nao_achou"); return; }
    setCepStatus("achou");
    setF((atual) => ({
      ...atual,
      logradouro: end.logradouro || atual.logradouro,
      bairro: end.bairro || atual.bairro,
      cidade: end.cidade || atual.cidade,
      uf: end.uf || atual.uf,
    }));
    setErros((e) => ({ ...e, cep: undefined, logradouro: undefined, bairro: undefined, cidade: undefined, uf: undefined }));
    // Se a rua veio preenchida, o próximo campo é o número
    if (end.logradouro) setTimeout(() => numeroRef.current?.focus(), 50);
  };

  const enviar = async () => {
    setErro(null);
    const e = validarPedido(f);
    setErros(e);
    const primeiro = ORDEM.find((k) => e[k]);
    if (primeiro) {
      document.getElementById(`campo-${primeiro}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setEnviando(true);
    try {
      const caminhos: string[] = [];
      for (const foto of fotos) caminhos.push(await enviarFoto(foto));
      const r = await enviarPedido(token, f, caminhos);
      setCodigo(r.codigo);
      if (r.acompanhamento) {
        setLinkAcomp(buildPublicAppUrl(`/acompanhar-pedido/${r.acompanhamento}`));
        guardarMeuPedido(token, { codigo: r.codigo, token: r.acompanhamento, criado_em: new Date().toISOString() });
        setAnteriores(meusPedidos(token));
      }
      try { localStorage.removeItem(chaveRascunho(token)); } catch { /* ignora */ }
      window.scrollTo({ top: 0 });
    } catch (err: any) {
      setErro(err.message);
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

  const juridica = f.tipo_pessoa === "juridica";
  const classeErro = (k: keyof FormPedido) => (erros[k] ? "border-red-400 focus-visible:ring-red-300" : "");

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
              A {empresa.nome} recebeu o seu pedido e vai preparar o orçamento. Você recebe o orçamento por {CONTATO[f.contato_preferido].toLowerCase()}
              {" "}e pode aprovar ou recusar pelo próprio link, sem precisar de cadastro.
            </p>
            {linkAcomp && (
              <div className="rounded-xl border bg-muted/40 p-4 text-left space-y-3">
                <p className="text-sm font-semibold">Guarde o link para acompanhar o pedido</p>
                <p className="text-xs text-muted-foreground">Por ele você vê a situação e, quando o orçamento estiver pronto, aprova ou recusa. Não precisa de cadastro.</p>
                <p className="break-all rounded-md border bg-card px-2.5 py-2 font-mono text-xs">{linkAcomp}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Button variant="outline" className="gap-1.5" onClick={async () => {
                    try { await navigator.clipboard.writeText(linkAcomp); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { /* sem área de transferência */ }
                  }}>
                    <Copy className="h-4 w-4" /> {copiado ? "Copiado!" : "Copiar link"}
                  </Button>
                  <Button variant="outline" className="gap-1.5" asChild>
                    <a href={`https://wa.me/?text=${encodeURIComponent(`Meu pedido de orçamento ${codigo} — ${empresa.nome}: ${linkAcomp}`)}`} target="_blank" rel="noopener">
                      <MessageCircle className="h-4 w-4" /> Mandar no meu WhatsApp
                    </a>
                  </Button>
                </div>
                <Button asChild className="w-full"><Link to={linkAcomp.replace(/^https?:\/\/[^/]+/, "")}>Acompanhar agora</Link></Button>
              </div>
            )}
            {empresa.telefone && (
              <p className="text-sm flex items-center justify-center gap-1.5"><Phone className="h-4 w-4" /> Dúvidas: {empresa.telefone}</p>
            )}
            <Button variant="ghost" onClick={() => { setCodigo(null); setLinkAcomp(null); setF(FORM_VAZIO); setFotos([]); setErros({}); setCepStatus(""); }}>Fazer outro pedido</Button>
          </section>
        ) : (
          <>
            {anteriores.length > 0 && (
              <section className="rounded-2xl border bg-card p-4 space-y-2">
                <p className="text-sm font-semibold">Seus pedidos neste aparelho</p>
                {anteriores.map((p) => (
                  <Link key={p.token} to={`/acompanhar-pedido/${p.token}`}
                    className="flex items-center justify-between rounded-lg border px-3 py-2.5 text-sm hover:border-primary/50">
                    <span><span className="font-mono font-medium text-primary">{p.codigo}</span>
                      <span className="ml-2 text-xs text-muted-foreground">{new Date(p.criado_em).toLocaleDateString("pt-BR")}</span></span>
                    <span className="flex items-center gap-1 text-xs text-primary">Acompanhar <ChevronRight className="h-3.5 w-3.5" /></span>
                  </Link>
                ))}
              </section>
            )}

            <div>
              <h1 className="text-2xl font-bold">Peça um orçamento</h1>
              <p className="text-sm text-muted-foreground">Conte o que você precisa. Leva 2 minutos e não precisa de cadastro. Campos com * são obrigatórios.</p>
            </div>

            {/* 1. Quem pede */}
            <section className="rounded-2xl border bg-card p-4 sm:p-5 space-y-4">
              <h2 className="font-semibold">1. Seus dados</h2>
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
                {(["fisica", "juridica"] as const).map((t) => (
                  <button key={t} type="button" onClick={() => { muda("tipo_pessoa", t); muda("documento", ""); }}
                    className={cn("h-9 rounded-md text-sm font-medium", f.tipo_pessoa === t ? "bg-card text-primary shadow-sm" : "text-muted-foreground")}>
                    {t === "fisica" ? "Pessoa física" : "Empresa / condomínio"}
                  </button>
                ))}
              </div>
              <div id="campo-nome">
                <Label htmlFor="nome">{juridica ? "Seu nome (responsável) *" : "Nome completo *"}</Label>
                <Input id="nome" value={f.nome} onChange={texto("nome")} autoComplete="name" className={cn("h-11 mt-1", classeErro("nome"))} />
                <Erro msg={erros.nome} />
              </div>
              {juridica && (
                <div id="campo-empresa">
                  <Label htmlFor="empresa">Nome da empresa ou condomínio *</Label>
                  <Input id="empresa" value={f.empresa} onChange={texto("empresa")} autoComplete="organization" className={cn("h-11 mt-1", classeErro("empresa"))} />
                  <Erro msg={erros.empresa} />
                </div>
              )}
              <div id="campo-documento">
                <Label htmlFor="doc">{juridica ? "CNPJ" : "CPF"} <span className="font-normal text-muted-foreground">(opcional, ajuda na nota fiscal)</span></Label>
                <Input id="doc" value={f.documento} inputMode="numeric"
                  onChange={(e) => muda("documento", juridica ? mascaraCnpj(e.target.value) : mascaraCpf(e.target.value))}
                  placeholder={juridica ? "00.000.000/0000-00" : "000.000.000-00"} className={cn("h-11 mt-1", classeErro("documento"))} />
                <Erro msg={erros.documento} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div id="campo-email">
                  <Label htmlFor="email">E-mail *</Label>
                  <Input id="email" type="email" value={f.email} onChange={texto("email")} autoComplete="email" className={cn("h-11 mt-1", classeErro("email"))} />
                  <Erro msg={erros.email} />
                </div>
                <div id="campo-telefone">
                  <Label htmlFor="tel">Telefone / WhatsApp *</Label>
                  <Input id="tel" value={f.telefone} onChange={(e) => muda("telefone", mascaraTelefone(e.target.value))}
                    inputMode="tel" autoComplete="tel" placeholder="(00) 00000-0000" className={cn("h-11 mt-1", classeErro("telefone"))} />
                  <Erro msg={erros.telefone} />
                </div>
              </div>
              <div>
                <Label>Como prefere que a gente fale com você?</Label>
                <Opcoes<Contato> valor={f.contato_preferido} opcoes={CONTATO} onChange={(v) => muda("contato_preferido", v)} />
              </div>
            </section>

            {/* 2. Onde */}
            <section className="rounded-2xl border bg-card p-4 sm:p-5 space-y-4">
              <h2 className="font-semibold flex items-center gap-2"><MapPin className="h-4 w-4 text-primary" /> 2. Onde será o serviço</h2>
              <div id="campo-cep" className="max-w-[220px]">
                <Label htmlFor="cep">CEP *</Label>
                <div className="relative mt-1">
                  <Input id="cep" value={f.cep} onChange={(e) => aoMudarCep(e.target.value)} inputMode="numeric" autoComplete="postal-code"
                    placeholder="00000-000" className={cn("h-11 pr-9", classeErro("cep"))} />
                  {cepStatus === "buscando" && <Loader2 className="absolute right-3 top-3 h-4 w-4 animate-spin text-muted-foreground" />}
                  {cepStatus === "achou" && <CheckCircle2 className="absolute right-3 top-3 h-4 w-4 text-emerald-600" />}
                </div>
                <Erro msg={erros.cep} />
                {cepStatus === "nao_achou" && <p className="mt-1 text-xs text-muted-foreground">Não achei esse CEP. Preencha o endereço abaixo.</p>}
                <a href="https://buscacepinter.correios.com.br/app/endereco/index.php" target="_blank" rel="noopener" className="mt-1 inline-block text-xs text-primary hover:underline">Não sei o CEP</a>
              </div>
              <div id="campo-logradouro">
                <Label htmlFor="rua">Rua, avenida ou quadra *</Label>
                <Input id="rua" value={f.logradouro} onChange={texto("logradouro")} autoComplete="address-line1" className={cn("h-11 mt-1", classeErro("logradouro"))} />
                <Erro msg={erros.logradouro} />
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-3">
                <div id="campo-numero">
                  <Label htmlFor="num">Número *</Label>
                  <Input id="num" ref={numeroRef} value={f.sem_numero ? "S/N" : f.numero} disabled={f.sem_numero} onChange={texto("numero")}
                    inputMode="numeric" className={cn("h-11 mt-1", classeErro("numero"))} />
                  <label className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Checkbox checked={f.sem_numero} onCheckedChange={(v) => muda("sem_numero", !!v)} /> Sem número
                  </label>
                  <Erro msg={erros.numero} />
                </div>
                <div>
                  <Label htmlFor="compl">Complemento</Label>
                  <Input id="compl" value={f.complemento} onChange={texto("complemento")} autoComplete="address-line2"
                    placeholder="Bloco, apto, sala, andar" className="h-11 mt-1" />
                </div>
              </div>
              <div id="campo-bairro">
                <Label htmlFor="bairro">Bairro *</Label>
                <Input id="bairro" value={f.bairro} onChange={texto("bairro")} className={cn("h-11 mt-1", classeErro("bairro"))} />
                <Erro msg={erros.bairro} />
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-3">
                <div id="campo-cidade">
                  <Label htmlFor="cidade">Cidade *</Label>
                  <Input id="cidade" value={f.cidade} onChange={texto("cidade")} autoComplete="address-level2" className={cn("h-11 mt-1", classeErro("cidade"))} />
                  <Erro msg={erros.cidade} />
                </div>
                <div id="campo-uf">
                  <Label>UF *</Label>
                  <Select value={f.uf || undefined} onValueChange={(v) => muda("uf", v)}>
                    <SelectTrigger className={cn("h-11 mt-1", classeErro("uf"))}><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent>{UFS.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                  </Select>
                  <Erro msg={erros.uf} />
                </div>
              </div>
              <div>
                <Label>Tipo de imóvel</Label>
                <Opcoes<string> valor={f.tipo_imovel}
                  opcoes={Object.fromEntries(TIPOS_IMOVEL.map((t) => [t, t]))}
                  onChange={(v) => muda("tipo_imovel", f.tipo_imovel === v ? "" : v)} />
              </div>
            </section>

            {/* 3. O quê */}
            <section className="rounded-2xl border bg-card p-4 sm:p-5 space-y-4">
              <h2 className="font-semibold">3. O que você precisa</h2>
              <div>
                <Label>Tipo de serviço</Label>
                <Opcoes<string> valor={f.tipo}
                  opcoes={Object.fromEntries(TIPOS_SERVICO.map((t) => [t, t]))}
                  onChange={(v) => muda("tipo", f.tipo === v ? "" : v)} />
              </div>
              <div id="campo-descricao">
                <Label htmlFor="desc">Descreva o serviço *</Label>
                <Textarea id="desc" value={f.descricao} onChange={texto("descricao")} rows={5} maxLength={3000} className={cn("mt-1 text-base", classeErro("descricao"))}
                  placeholder="Ex.: instalar 2 aparelhos de ar-condicionado de 12.000 BTU em salas do 3º andar; já existe ponto elétrico." />
                <div className="flex justify-between">
                  <Erro msg={erros.descricao} />
                  <span className="ml-auto mt-1 text-[11px] text-muted-foreground">{f.descricao.length}/3000</span>
                </div>
              </div>
              <div>
                <Label>Urgência</Label>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(Object.keys(URGENCIA) as Urgencia[]).map((u) => (
                    <button key={u} type="button" onClick={() => muda("urgencia", u)}
                      className={cn("h-10 rounded-lg border text-sm font-medium",
                        f.urgencia === u ? (u === "urgente" ? "border-red-400 bg-red-50 text-red-700" : "border-primary bg-primary/10 text-primary") : "bg-card hover:border-primary/50")}>
                      {URGENCIA[u]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Melhor período para a visita técnica</Label>
                  <Opcoes<Periodo> multiplo valor={f.periodo_visita} opcoes={PERIODO} onChange={(v) => muda("periodo_visita", v)} />
                </div>
                <div id="campo-prazo_desejado">
                  <Label htmlFor="prazo">Precisa até quando? <span className="font-normal text-muted-foreground">(opcional)</span></Label>
                  <Input id="prazo" type="date" value={f.prazo_desejado} min={new Date().toISOString().slice(0, 10)}
                    onChange={texto("prazo_desejado")} className={cn("h-11 mt-1", classeErro("prazo_desejado"))} />
                  <Erro msg={erros.prazo_desejado} />
                </div>
              </div>
              <div>
                <Label>Fotos <span className="font-normal text-muted-foreground">(opcional, até 5 — ajudam a fazer um orçamento mais certo)</span></Label>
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

            <div id="campo-aceite">
              <label className="flex items-start gap-2.5 text-sm">
                <Checkbox checked={f.aceite} onCheckedChange={(v) => muda("aceite", !!v)} className="mt-0.5" />
                <span className="text-muted-foreground">
                  Autorizo a {empresa.nome} a usar estes dados para responder ao meu pedido e enviar o orçamento.
                </span>
              </label>
              <Erro msg={erros.aceite} />
            </div>

            {Object.values(erros).some(Boolean) && (
              <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">Confira os campos marcados em vermelho.</p>
            )}
            {erro && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
            <Button className="h-12 w-full text-base gap-2" onClick={enviar} disabled={enviando}>
              {enviando ? <><Loader2 className="h-4 w-4 animate-spin" /> Enviando…</> : "Enviar pedido de orçamento"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">Seus dados ficam salvos neste aparelho até você enviar. Feito com Atlas Control.</p>
          </>
        )}
      </main>
    </div>
  );
}
