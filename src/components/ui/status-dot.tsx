import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Indicador de status padrão do sistema: uma bolinha colorida + o texto.
 * Usar no lugar de etiquetas (badges) coloridas para status, em todas as telas,
 * para que a mesma situação tenha sempre a mesma cor.
 */
export type StatusTone = "neutro" | "info" | "sucesso" | "atencao" | "perigo" | "roxo" | "laranja" | "apagado";

const DOT_CLASS: Record<StatusTone, string> = {
  neutro: "bg-zinc-400",
  info: "bg-blue-600",
  sucesso: "bg-emerald-600",
  atencao: "bg-amber-500",
  perigo: "bg-red-600",
  roxo: "bg-violet-600",
  laranja: "bg-orange-500",
  apagado: "bg-zinc-300",
};

type StatusDotProps = {
  tone: StatusTone;
  children: React.ReactNode;
  className?: string;
  title?: string;
};

export function StatusDot({ tone, children, className, title }: StatusDotProps) {
  return (
    <span
      title={title}
      className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-foreground", className)}
    >
      <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", DOT_CLASS[tone])} />
      {children}
    </span>
  );
}
