import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Loader2, Send } from "@/lib/icons";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

type Mensagem = {
  id: string;
  texto: string | null;
  foto_path: string | null;
  autor_nome: string | null;
  autor_tipo: "solicitante" | "equipe";
  created_at: string;
};

/** Foto enviada pelo solicitante (bucket privado: gera link temporário) */
function Foto({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    supabase.storage.from("chamados-fotos").createSignedUrl(path, 3600).then(({ data }) => setUrl(data?.signedUrl ?? null));
  }, [path]);
  if (!url) return <div className="h-24 w-24 rounded-md bg-muted animate-pulse" />;
  return (
    <a href={url} target="_blank" rel="noreferrer">
      <img src={url} alt="Foto enviada" className="h-24 w-24 rounded-md object-cover border" />
    </a>
  );
}

/**
 * Conversa entre a equipe e quem abriu o chamado.
 * As mensagens da equipe aparecem no portal do solicitante e geram aviso por e-mail.
 */
export function ConversaChamado({ chamadoId, solicitanteNome, podeResponder = true, encerrado = false, onMudou }: {
  chamadoId: string;
  solicitanteNome?: string | null;
  podeResponder?: boolean;
  /** Chamado encerrado (cancelado, recusado ou O.S. concluída): ainda dá para escrever, mas avisa */
  encerrado?: boolean;
  onMudou?: () => void;
}) {
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const fim = useRef<HTMLDivElement>(null);

  const carregar = useCallback(async () => {
    const { data } = await (supabase as any).from("chamados_complementos")
      .select("id, texto, foto_path, autor_nome, autor_tipo, created_at")
      .eq("chamado_id", chamadoId).order("created_at");
    setMensagens(data || []);
    setCarregando(false);
  }, [chamadoId]);

  useEffect(() => {
    setCarregando(true);
    carregar();
    // Abrir a conversa conta como "visto" pela equipe
    (supabase as any).rpc("equipe_marcar_chamado_visto", { p_chamado_id: chamadoId }).then(() => onMudou?.());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chamadoId, carregar]);

  useEffect(() => { fim.current?.scrollIntoView({ block: "nearest" }); }, [mensagens.length]);

  const enviar = async () => {
    if (!texto.trim()) return;
    setEnviando(true);
    const { error } = await (supabase as any).rpc("equipe_responder_chamado", { p_chamado_id: chamadoId, p_texto: texto });
    setEnviando(false);
    if (error) {
      toast({ title: "Não foi possível enviar", description: error.message, variant: "destructive" });
      return;
    }
    setTexto("");
    toast({ title: "Mensagem enviada", description: "O solicitante vê no portal e recebe aviso por e-mail." });
    carregar();
    onMudou?.();
  };

  return (
    <div className="space-y-2">
      <div className="max-h-[280px] overflow-y-auto space-y-2 rounded-md border bg-muted/20 p-2">
        {carregando ? (
          <p className="py-3 text-center text-xs text-muted-foreground">Carregando…</p>
        ) : mensagens.length === 0 ? (
          <p className="py-3 text-center text-xs text-muted-foreground">Nenhuma mensagem ainda. Escreva abaixo para falar com {solicitanteNome || "o solicitante"}.</p>
        ) : mensagens.map((m) => {
          const daEquipe = m.autor_tipo === "equipe";
          return (
            <div key={m.id} className={cn("flex", daEquipe ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[85%] rounded-xl px-3 py-2 space-y-1", daEquipe ? "bg-primary/10 rounded-br-sm" : "bg-card border rounded-bl-sm")}>
                <p className="text-[11px] text-muted-foreground">
                  {m.autor_nome || (daEquipe ? "Equipe" : "Solicitante")}{daEquipe ? " · equipe" : " · solicitante"} · {format(new Date(m.created_at), "dd/MM HH:mm", { locale: ptBR })}
                </p>
                {m.foto_path && <Foto path={m.foto_path} />}
                {m.texto && <p className="text-sm whitespace-pre-wrap">{m.texto}</p>}
              </div>
            </div>
          );
        })}
        <div ref={fim} />
      </div>
      {podeResponder && (
        <div className="space-y-1.5">
          {encerrado && <p className="text-[11px] text-muted-foreground">Este chamado já foi encerrado. A mensagem ainda chega ao solicitante, mas ele não pode responder pelo portal.</p>}
          <div className="flex gap-2 items-end">
            <Textarea
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              rows={2}
              maxLength={2000}
              placeholder="Ex.: Podemos passar amanhã às 10h? A sala vai estar aberta?"
              onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) enviar(); }}
            />
            <Button onClick={enviar} disabled={enviando || !texto.trim()} className="shrink-0 gap-1.5">
              {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Enviar
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Na O.S.: mostra a conversa com quem abriu o chamado que virou esta O.S. (se houver). */
export function ConversaDaOS({ osId }: { osId: string }) {
  const [chamado, setChamado] = useState<{ id: string; codigo: string; solicitante_nome: string | null } | null>(null);
  useEffect(() => {
    let vivo = true;
    (supabase as any).from("chamados").select("id, codigo, solicitante_nome, solicitante_id")
      .eq("os_id", osId).not("solicitante_id", "is", null).limit(1).maybeSingle()
      .then(({ data }: any) => { if (vivo) setChamado(data || null); });
    return () => { vivo = false; };
  }, [osId]);
  if (!chamado) return null;
  return (
    <div className="border-t pt-3 space-y-2">
      <span className="text-muted-foreground block text-xs font-semibold uppercase tracking-wider">
        Conversa com o solicitante · chamado {chamado.codigo}
      </span>
      <ConversaChamado chamadoId={chamado.id} solicitanteNome={chamado.solicitante_nome} />
    </div>
  );
}
