import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Cabeçalho padrão das páginas: caminho (opcional), título, descrição e
 * botões de ação à direita. Usar no topo de toda página para manter o mesmo
 * desenho em todo o sistema.
 */
type PageHeaderProps = {
  title: React.ReactNode;
  description?: React.ReactNode;
  breadcrumb?: string[];
  actions?: React.ReactNode;
  className?: string;
};

export function PageHeader({ title, description, breadcrumb, actions, className }: PageHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-3", className)}>
      <div className="min-w-0 space-y-1">
        {breadcrumb && breadcrumb.length > 0 && (
          <nav aria-label="Caminho" className="text-xs text-muted-foreground">
            {breadcrumb.map((parte, i) => (
              <span key={i}>
                {i > 0 && <span className="mx-1.5" aria-hidden="true">›</span>}
                <span className={i === breadcrumb.length - 1 ? "text-foreground font-medium" : undefined}>{parte}</span>
              </span>
            ))}
          </nav>
        )}
        <h1 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
