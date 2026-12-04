import * as React from "react";
import { cn } from "@/lib/utils";
import type { StatusTone } from "@/components/ui/status-dot";

/**
 * Cartão de número padrão (indicadores do Painel e resumos).
 * Fundo branco, borda fina, rótulo discreto e o número em destaque.
 * A cor aparece só num detalhe: a bolinha do rótulo e, quando `destacar`,
 * o próprio número (ex.: "Atrasadas" acima de zero fica em vermelho).
 */
const TONE_DOT: Record<StatusTone, string> = {
  neutro: "bg-zinc-400",
  info: "bg-blue-600",
  sucesso: "bg-emerald-600",
  atencao: "bg-amber-500",
  perigo: "bg-red-600",
  roxo: "bg-primary",
  laranja: "bg-orange-500",
  apagado: "bg-zinc-300",
};

const TONE_TEXT: Partial<Record<StatusTone, string>> = {
  sucesso: "text-emerald-700 dark:text-emerald-400",
  atencao: "text-amber-700 dark:text-amber-400",
  perigo: "text-red-600 dark:text-red-400",
  info: "text-blue-700 dark:text-blue-400",
  laranja: "text-orange-700 dark:text-orange-400",
  roxo: "text-primary",
};

type StatTileProps = {
  label: string;
  value: React.ReactNode;
  icon?: React.ElementType;
  tone?: StatusTone;
  /** Pinta o número na cor do tom (use para alertas com valor acima de zero) */
  destacar?: boolean;
  /** Linha pequena abaixo do número */
  detalhe?: React.ReactNode;
  onClick?: () => void;
  className?: string;
};

export function StatTile({ label, value, icon: Icon, tone, destacar, detalhe, onClick, className }: StatTileProps) {
  const clicavel = !!onClick;
  return (
    <div
      role={clicavel ? "button" : undefined}
      tabIndex={clicavel ? 0 : undefined}
      onClick={onClick}
      onKeyDown={clicavel ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick!(); } } : undefined}
      className={cn(
        "rounded-lg border bg-card p-4 flex flex-col gap-1.5 transition-colors",
        clicavel && "cursor-pointer hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        destacar && tone === "perigo" && "border-red-300 dark:border-red-900",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground min-w-0">
          {tone && <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", TONE_DOT[tone])} />}
          <span className="truncate">{label}</span>
        </span>
        {Icon && <Icon className="h-4 w-4 shrink-0 text-muted-foreground/70" />}
      </div>
      <span className={cn("text-2xl font-semibold tracking-tight tabular-nums", destacar && tone ? TONE_TEXT[tone] : "text-foreground")}>
        {value}
      </span>
      {detalhe && <span className="text-xs text-muted-foreground">{detalhe}</span>}
    </div>
  );
}
