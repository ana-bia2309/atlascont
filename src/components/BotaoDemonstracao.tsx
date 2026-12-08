import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, Loader2 } from "@/lib/icons";
import { toast } from "@/hooks/use-toast";
import { entrarNaDemonstracao } from "@/lib/demo";
import { cn } from "@/lib/utils";

/** Botão "Ver demonstração": entra na empresa de demonstração sem cadastro (só para olhar). */
export function BotaoDemonstracao({ className, children }: { className?: string; children?: React.ReactNode }) {
  const navigate = useNavigate();
  const [abrindo, setAbrindo] = useState(false);

  const abrir = async () => {
    setAbrindo(true);
    try {
      await entrarNaDemonstracao();
      navigate("/dashboard");
    } catch (e) {
      toast({ title: "Demonstração indisponível", description: (e as Error).message, variant: "destructive" });
      setAbrindo(false);
    }
  };

  return (
    <button type="button" onClick={abrir} disabled={abrindo}
      className={cn("inline-flex items-center justify-center gap-2 disabled:opacity-70", className)}>
      {abrindo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
      {abrindo ? "Abrindo a demonstração…" : children || "Ver demonstração"}
    </button>
  );
}
