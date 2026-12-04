import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { AlertTriangle, Camera, CheckCircle2, Loader2, X } from "@/lib/icons";

/**
 * "Relatar um problema" na página aberta pelo QR code do equipamento.
 * Funciona sem login: o chamado cai em Chamados Externos como "Em análise".
 */
const TIPOS = ["image/jpeg", "image/png", "image/webp"];
const MAX_MB = 5;

function uuid() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function RelatarProblemaCard({ ativoId, ativoNome }: { ativoId: string; ativoNome: string }) {
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [contato, setContato] = useState("");
  const [predio, setPredio] = useState("");
  const [andar, setAndar] = useState("");
  const [sala, setSala] = useState("");
  const [descricao, setDescricao] = useState("");
  const [foto, setFoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [protocolo, setProtocolo] = useState<string | null>(null);
  const inputFoto = useRef<HTMLInputElement>(null);

  const escolherFoto = (f: File | undefined) => {
    setErro(null);
    if (!f) return;
    if (!TIPOS.includes(f.type)) { setErro("Use uma foto em JPG, PNG ou WEBP."); return; }
    if (f.size > MAX_MB * 1024 * 1024) { setErro(`A foto deve ter no máximo ${MAX_MB} MB.`); return; }
    if (preview) URL.revokeObjectURL(preview);
    setFoto(f);
    setPreview(URL.createObjectURL(f));
  };

  const removerFoto = () => {
    if (preview) URL.revokeObjectURL(preview);
    setFoto(null);
    setPreview(null);
    if (inputFoto.current) inputFoto.current.value = "";
  };

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    if (descricao.trim().length < 5) { setErro("Descreva o problema."); return; }
    if (!predio.trim()) { setErro("Informe o prédio."); return; }
    if (!andar.trim()) { setErro("Informe o andar."); return; }
    if (!sala.trim()) { setErro("Informe a sala."); return; }
    if (nome.trim().length < 2) { setErro("Informe o seu nome."); return; }
    if (contato.trim().length < 3) { setErro("Informe um telefone ou ramal."); return; }
    if (!foto) { setErro("Tire ou escolha uma foto do problema."); return; }
    setEnviando(true);
    try {
      const ext = foto.type === "image/png" ? "png" : foto.type === "image/webp" ? "webp" : "jpg";
      const fotoPath = `publico/${uuid()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("chamados-fotos").upload(fotoPath, foto, { contentType: foto.type });
      if (upErr) throw new Error("Não foi possível enviar a foto. Verifique a conexão e tente novamente.");
      const { data, error } = await (supabase as any).rpc("abrir_chamado_publico", {
        p_ativo_id: ativoId,
        p_nome: nome,
        p_contato: contato,
        p_descricao: descricao,
        p_foto_path: fotoPath,
        p_predio: predio,
        p_andar: andar,
        p_sala: sala,
      });
      if (error) throw new Error(error.message);
      setProtocolo(data?.codigo || "registrado");
      removerFoto();
    } catch (err: any) {
      setErro(err?.message || "Não foi possível enviar. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  };

  if (protocolo) {
    return (
      <Card className="border-emerald-300 dark:border-emerald-900">
        <CardContent className="flex items-start gap-3 pt-5">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <div className="space-y-1">
            <p className="font-semibold">Chamado enviado</p>
            <p className="text-sm text-muted-foreground">
              Protocolo <span className="font-mono font-semibold text-foreground">{protocolo}</span>. A equipe de
              manutenção vai analisar e tomar as providências.
            </p>
            <Button
              variant="link"
              className="h-auto p-0 text-sm"
              onClick={() => { setProtocolo(null); setDescricao(""); setAberto(false); }}
            >
              Relatar outro problema
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!aberto) {
    return (
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Algum problema com este equipamento?</p>
              <p className="text-sm text-muted-foreground">Avise a manutenção em menos de um minuto, sem precisar de login.</p>
            </div>
          </div>
          <Button onClick={() => setAberto(true)}>Relatar um problema</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="pt-5">
        <form onSubmit={enviar} className="space-y-4">
          <div>
            <p className="font-semibold">Relatar um problema</p>
            <p className="text-sm text-muted-foreground">{ativoNome}</p>
            <p className="mt-1 text-xs text-muted-foreground">Todos os campos são obrigatórios.</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rp-descricao">O que está acontecendo? *</Label>
            <Textarea
              id="rp-descricao"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Ex.: o ar-condicionado está pingando água sobre a mesa."
              rows={4}
              maxLength={2000}
              className="text-base"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="rp-predio">Prédio *</Label>
              <Input id="rp-predio" value={predio} onChange={(e) => setPredio(e.target.value)} maxLength={120} placeholder="Ex.: Torre A" className="text-base" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rp-andar">Andar *</Label>
              <Input id="rp-andar" value={andar} onChange={(e) => setAndar(e.target.value)} maxLength={60} placeholder="Ex.: 3º andar" className="text-base" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rp-sala">Sala *</Label>
              <Input id="rp-sala" value={sala} onChange={(e) => setSala(e.target.value)} maxLength={120} placeholder="Ex.: Sala 305" className="text-base" />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rp-nome">Seu nome *</Label>
              <Input id="rp-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} autoComplete="name" className="text-base" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rp-contato">Telefone ou ramal *</Label>
              <Input id="rp-contato" value={contato} onChange={(e) => setContato(e.target.value)} maxLength={60} inputMode="tel" className="text-base" />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="block">Foto do problema *</Label>
            <input
              ref={inputFoto}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              className="hidden"
              onChange={(e) => escolherFoto(e.target.files?.[0])}
            />
            {preview ? (
              <div className="relative w-40 overflow-hidden rounded-lg border">
                <img src={preview} alt="Foto do problema" className="h-28 w-40 object-cover" />
                <button
                  type="button"
                  onClick={removerFoto}
                  className="absolute right-1 top-1 rounded-full bg-background/90 p-1 shadow"
                  aria-label="Remover foto"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => inputFoto.current?.click()}>
                <Camera className="h-4 w-4" /> Tirar ou escolher foto
              </Button>
            )}
          </div>

          {erro && <p className="text-sm text-destructive">{erro}</p>}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={enviando}>
              {enviando ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Enviando…</> : "Enviar chamado"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setAberto(false)} disabled={enviando}>Cancelar</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
