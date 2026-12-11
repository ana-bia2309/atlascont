import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ArrowLeft, Check, Copy, Download, KeyRound, LifeBuoy, Loader2, LogOut, Printer, ShieldCheck, Smartphone } from "@/lib/icons";
import {
  codigoCompleto, codigoRecuperacaoCompleto, forcaSenha, formatarCodigoRecuperacao, limparCodigo, textoCodigosRecuperacao, traduzirErroMfa,
} from "@/lib/segundaEtapa";

/** Campo do código de 6 dígitos (aceita colar, envia ao completar) */
export function CampoCodigo({ valor, onChange, onCompleto, desabilitado }: { valor: string; onChange: (v: string) => void; onCompleto?: (v: string) => void; desabilitado?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <Input
      ref={ref}
      value={valor}
      disabled={desabilitado}
      inputMode="numeric"
      autoComplete="one-time-code"
      placeholder="000000"
      aria-label="Código de 6 dígitos"
      className="h-14 text-center font-mono text-3xl tracking-[0.5em]"
      onChange={(e) => {
        const v = limparCodigo(e.target.value);
        onChange(v);
        if (codigoCompleto(v)) onCompleto?.(v);
      }}
    />
  );
}

/**
 * Cadastro da confirmação em duas etapas: mostra o QR Code para o app autenticador
 * e confirma com o primeiro código. Ao terminar, chama onConcluido().
 */
export function CadastroSegundaEtapa({ onConcluido }: { onConcluido: () => void }) {
  const [fator, setFator] = useState<{ id: string; qr: string; segredo: string } | null>(null);
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [ativada, setAtivada] = useState(false);
  const iniciou = useRef(false);

  useEffect(() => {
    if (iniciou.current) return;
    iniciou.current = true;
    (async () => {
      try {
        // Cadastro começado e não terminado antes: apaga para começar de novo
        const { data: lista } = await supabase.auth.mfa.listFactors();
        for (const f of (lista?.all || []).filter((f: any) => f.status !== "verified")) await supabase.auth.mfa.unenroll({ factorId: f.id });
        const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Atlas ${new Date().toLocaleString("pt-BR")}` });
        if (error) throw error;
        setFator({ id: data.id, qr: data.totp.qr_code, segredo: data.totp.secret });
      } catch (e: any) {
        setErro(traduzirErroMfa(e?.message));
      }
    })();
  }, []);

  const confirmar = async (c = codigo) => {
    if (!fator || !codigoCompleto(c)) return;
    setOcupado(true); setErro(null);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: fator.id, code: c });
    setOcupado(false);
    if (error) { setErro(traduzirErroMfa(error.message)); setCodigo(""); return; }
    setAtivada(true);
  };

  // Ativou: antes de seguir, a pessoa guarda os códigos de recuperação
  if (ativada) return <CodigosRecuperacao onConcluido={onConcluido} />;

  return (
    <div className="space-y-4">
      <ol className="space-y-1.5 text-sm text-muted-foreground">
        <li><b className="text-foreground">1.</b> Instale no celular um app autenticador: <b className="text-foreground">Google Authenticator</b> ou <b className="text-foreground">Microsoft Authenticator</b> (gratuitos).</li>
        <li><b className="text-foreground">2.</b> No app, toque em <b className="text-foreground">+</b> e leia o QR Code abaixo.</li>
        <li><b className="text-foreground">3.</b> Digite o código de 6 dígitos que aparecer no app.</li>
      </ol>
      <div className="flex flex-col items-center gap-2">
        {fator ? (
          <img src={fator.qr} alt="QR Code para o app autenticador" className="h-44 w-44 rounded-lg border bg-white p-2" />
        ) : erro ? null : (
          <div className="flex h-44 w-44 items-center justify-center rounded-lg border"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        )}
        {fator && (
          <button type="button" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            onClick={() => { navigator.clipboard?.writeText(fator.segredo); setCopiado(true); }}>
            <Copy className="h-3 w-3" /> {copiado ? "Chave copiada" : "Não consegue ler? Copie a chave e cole no app"}
          </button>
        )}
      </div>
      <CampoCodigo valor={codigo} onChange={setCodigo} onCompleto={confirmar} desabilitado={!fator || ocupado} />
      {erro && <p className="text-center text-sm text-destructive">{erro}</p>}
      <Button className="w-full gap-1.5" disabled={!fator || !codigoCompleto(codigo) || ocupado} onClick={() => confirmar()}>
        {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Confirmar e ativar
      </Button>
    </div>
  );
}

/** Pede o código do app (quem já ativou a confirmação em duas etapas) */
export function PedirCodigo({ fatorId, onConcluido }: { fatorId: string; onConcluido: () => void }) {
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const confirmar = async (c = codigo) => {
    if (!codigoCompleto(c)) return;
    setOcupado(true); setErro(null);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: fatorId, code: c });
    setOcupado(false);
    if (error) { setErro(traduzirErroMfa(error.message)); setCodigo(""); return; }
    onConcluido();
  };

  return (
    <div className="space-y-4">
      <CampoCodigo valor={codigo} onChange={setCodigo} onCompleto={confirmar} desabilitado={ocupado} />
      {erro && <p className="text-center text-sm text-destructive">{erro}</p>}
      <Button className="w-full gap-1.5" disabled={!codigoCompleto(codigo) || ocupado} onClick={() => confirmar()}>
        {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} Entrar
      </Button>
    </div>
  );
}

/**
 * Gera e mostra os 8 códigos de recuperação (uma vez só). A pessoa copia, baixa ou imprime
 * e confirma que guardou para continuar.
 */
export function CodigosRecuperacao({ onConcluido, textoBotao = "Continuar" }: { onConcluido: () => void; textoBotao?: string }) {
  const [codigos, setCodigos] = useState<string[] | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [guardei, setGuardei] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const iniciou = useRef(false);

  useEffect(() => {
    if (iniciou.current) return;
    iniciou.current = true;
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      setEmail(u?.user?.email ?? null);
      const { data, error } = await (supabase as any).rpc("gerar_codigos_recuperacao");
      if (error) { setErro(error.message); return; }
      setCodigos(data || []);
    })();
  }, []);

  const texto = codigos ? textoCodigosRecuperacao(codigos, email) : "";
  const copiar = async () => {
    try { await navigator.clipboard.writeText(texto); setCopiado(true); } catch { /* navegador sem permissão */ }
  };
  const baixar = () => {
    const url = URL.createObjectURL(new Blob([texto], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = "atlas-codigos-de-recuperacao.txt";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const imprimir = () => {
    const w = window.open("", "_blank", "width=480,height=640");
    if (!w) return;
    const linhas = texto.split("\n").map((l) => l.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!)));
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Códigos de recuperação</title></head><body style="font-family:Arial,sans-serif;padding:24px"><pre style="font-size:15px;line-height:1.7">${linhas.join("\n")}</pre></body></html>`);
    w.document.close();
    w.focus();
    w.print();
  };

  if (erro) {
    return (
      <div className="space-y-4">
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          A confirmação está ativa, mas não deu para gerar os códigos de recuperação agora ({erro}). Gere depois em Segurança da conta.
        </p>
        <Button className="w-full" onClick={onConcluido}>{textoBotao}</Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1 text-center">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950"><LifeBuoy className="h-5 w-5 text-emerald-700 dark:text-emerald-400" /></div>
        <h3 className="font-semibold">Guarde seus códigos de recuperação</h3>
        <p className="text-sm text-muted-foreground">Se perder o celular, você entra com a senha e um destes códigos. Cada um vale uma vez só, e eles não aparecem de novo.</p>
      </div>
      {!codigos ? (
        <div className="flex h-36 items-center justify-center rounded-lg border"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <ol className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-lg border bg-muted/40 p-4 font-mono text-[15px] tracking-wide">
          {codigos.map((c, i) => (
            <li key={c} className="flex items-baseline gap-2"><span className="w-4 text-right text-xs text-muted-foreground">{i + 1}</span>{c}</li>
          ))}
        </ol>
      )}
      <div className="grid grid-cols-3 gap-2">
        <Button variant="outline" size="sm" className="gap-1.5" disabled={!codigos} onClick={copiar}>{copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copiado ? "Copiados" : "Copiar"}</Button>
        <Button variant="outline" size="sm" className="gap-1.5" disabled={!codigos} onClick={baixar}><Download className="h-4 w-4" /> Baixar</Button>
        <Button variant="outline" size="sm" className="gap-1.5" disabled={!codigos} onClick={imprimir}><Printer className="h-4 w-4" /> Imprimir</Button>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={guardei} disabled={!codigos} onChange={(e) => setGuardei(e.target.checked)} />
        Guardei meus códigos num lugar seguro (papel, gerenciador de senhas ou arquivo protegido).
      </label>
      <Button className="w-full" disabled={!codigos || !guardei} onClick={onConcluido}>{textoBotao}</Button>
    </div>
  );
}

/** Entrar com um código de recuperação (perdeu o celular) */
export function UsarCodigoRecuperacao({ onVoltar }: { onVoltar: () => void }) {
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [pronto, setPronto] = useState(false);

  const usar = async () => {
    if (!codigoRecuperacaoCompleto(codigo)) return;
    setOcupado(true); setErro(null);
    const { data, error } = await (supabase as any).rpc("usar_codigo_recuperacao", { p_codigo: codigo });
    setOcupado(false);
    if (error) { setErro(error.message); return; }
    if (!data) { setErro("Código incorreto ou já usado. Confira e tente de novo."); return; }
    setPronto(true);
  };

  if (pronto) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-sm">Código aceito. O celular antigo foi desligado da sua conta e os outros códigos deixaram de valer.</p>
        <p className="text-sm text-muted-foreground">Agora cadastre o celular novo para voltar a usar a confirmação em duas etapas. Você vai receber códigos de recuperação novos.</p>
        <Button className="w-full" onClick={() => window.location.reload()}>Continuar</Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Input
        autoFocus
        value={codigo}
        onChange={(e) => setCodigo(formatarCodigoRecuperacao(e.target.value))}
        onKeyDown={(e) => { if (e.key === "Enter") usar(); }}
        placeholder="XXXXX-XXXXX"
        aria-label="Código de recuperação"
        autoComplete="off"
        spellCheck={false}
        className="h-14 text-center font-mono text-2xl tracking-[0.2em]"
      />
      {erro && <p className="text-center text-sm text-destructive">{erro}</p>}
      <Button className="w-full gap-1.5" disabled={!codigoRecuperacaoCompleto(codigo) || ocupado} onClick={usar}>
        {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <LifeBuoy className="h-4 w-4" />} Entrar com o código
      </Button>
      <button type="button" onClick={onVoltar} className="mx-auto flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" /> Voltar para o código do celular
      </button>
    </div>
  );
}

/** Tela cheia mostrada depois do login enquanto falta o código (ou o cadastro, para administradores) */
export function TelaSegundaEtapa({ modo, fatorId, email }: { modo: "codigo" | "cadastrar"; fatorId: string | null; email?: string | null }) {
  // Depois de confirmar, recarrega para o sistema todo carregar com o acesso completo
  const concluir = () => window.location.reload();
  const sair = async () => { await supabase.auth.signOut({ scope: "local" }); window.location.href = "/login"; };
  const [recuperar, setRecuperar] = useState(false);

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="w-full max-w-md space-y-5 rounded-2xl border bg-card p-6 shadow-sm">
        <div className="space-y-1.5 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10"><Smartphone className="h-6 w-6 text-primary" /></div>
          <h1 className="text-lg font-semibold">{modo === "codigo" ? (recuperar ? "Entrar com um código de recuperação" : "Confirme que é você") : "Ative a confirmação em duas etapas"}</h1>
          <p className="text-sm text-muted-foreground">
            {modo === "codigo"
              ? (recuperar
                ? "Digite um dos códigos de recuperação que você guardou quando ativou a confirmação."
                : "Abra o app autenticador no celular e digite o código de 6 dígitos do Atlas Control.")
              : "Por segurança, administradores entram com a senha e um código do celular. É rápido e só precisa fazer uma vez."}
          </p>
          {email && <p className="text-xs text-muted-foreground">{email}</p>}
        </div>
        {modo === "codigo" && fatorId ? (
          recuperar ? <UsarCodigoRecuperacao onVoltar={() => setRecuperar(false)} /> : (
            <>
              <PedirCodigo fatorId={fatorId} onConcluido={concluir} />
              <button type="button" onClick={() => setRecuperar(true)} className="mx-auto flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
                <LifeBuoy className="h-4 w-4" /> Perdi o celular: usar um código de recuperação
              </button>
            </>
          )
        ) : <CadastroSegundaEtapa onConcluido={concluir} />}
        <div className="flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
          <span>{modo === "codigo" ? "Sem o celular e sem os códigos? Peça a um administrador da sua empresa para desativar." : "Dúvidas? Fale com quem administra o Atlas na sua empresa."}</span>
          <button type="button" onClick={sair} className="ml-3 flex shrink-0 items-center gap-1 hover:text-foreground"><LogOut className="h-3.5 w-3.5" /> Sair</button>
        </div>
      </div>
    </div>
  );
}

/** Barra de força da senha */
export function MedidorSenha({ senha }: { senha: string }) {
  if (!senha) return null;
  const f = forcaSenha(senha);
  const cores = ["bg-red-500", "bg-orange-500", "bg-emerald-500", "bg-emerald-600"];
  return (
    <div className="space-y-1">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => <span key={i} className={cn("h-1.5 flex-1 rounded-full", i <= f.nivel ? cores[f.nivel] : "bg-muted")} />)}
      </div>
      <p className={cn("text-xs", f.nivel >= 2 ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground")}>
        {f.rotulo}{f.faltando.length ? ` — use ${f.faltando.join(", ")}` : ""}
      </p>
    </div>
  );
}
