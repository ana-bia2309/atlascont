import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Copy, KeyRound, Loader2, LogOut, ShieldCheck, Smartphone } from "@/lib/icons";
import { codigoCompleto, forcaSenha, limparCodigo, traduzirErroMfa } from "@/lib/segundaEtapa";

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
    onConcluido();
  };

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

/** Tela cheia mostrada depois do login enquanto falta o código (ou o cadastro, para administradores) */
export function TelaSegundaEtapa({ modo, fatorId, email }: { modo: "codigo" | "cadastrar"; fatorId: string | null; email?: string | null }) {
  // Depois de confirmar, recarrega para o sistema todo carregar com o acesso completo
  const concluir = () => window.location.reload();
  const sair = async () => { await supabase.auth.signOut({ scope: "local" }); window.location.href = "/login"; };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="w-full max-w-md space-y-5 rounded-2xl border bg-card p-6 shadow-sm">
        <div className="space-y-1.5 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10"><Smartphone className="h-6 w-6 text-primary" /></div>
          <h1 className="text-lg font-semibold">{modo === "codigo" ? "Confirme que é você" : "Ative a confirmação em duas etapas"}</h1>
          <p className="text-sm text-muted-foreground">
            {modo === "codigo"
              ? "Abra o app autenticador no celular e digite o código de 6 dígitos do Atlas Control."
              : "Por segurança, administradores entram com a senha e um código do celular. É rápido e só precisa fazer uma vez."}
          </p>
          {email && <p className="text-xs text-muted-foreground">{email}</p>}
        </div>
        {modo === "codigo" && fatorId ? <PedirCodigo fatorId={fatorId} onConcluido={concluir} /> : <CadastroSegundaEtapa onConcluido={concluir} />}
        <div className="flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
          <span>{modo === "codigo" ? "Perdeu o celular? Peça a um administrador da sua empresa para desativar." : "Dúvidas? Fale com quem administra o Atlas na sua empresa."}</span>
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
