import { Loader2 } from "@/lib/icons";

/** Aparece por um instante enquanto a tela é baixada pela primeira vez */
export function CarregandoTela({ dentroDoLayout = false }: { dentroDoLayout?: boolean }) {
  return (
    <div className={dentroDoLayout ? "flex min-h-[40vh] items-center justify-center" : "flex min-h-screen items-center justify-center bg-background"}>
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Carregando" />
    </div>
  );
}
