import { Component, ErrorInfo, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { AlertTriangle, RefreshCw } from "@/lib/icons";
import { registrarErro } from "@/lib/registrarErro";
import { atualizarParaVersaoNova, ehErroDeVersao } from "@/lib/versaoNova";

interface Props {
  children: ReactNode;
  fallbackMessage?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("ErrorBoundary caught:", error, info.componentStack);
    // Arquivo da tela não veio (internet ou site atualizado com a aba aberta): não é defeito do código, não entra em "Erros do sistema"
    if (ehErroDeVersao(error)) return;
    registrarErro(error, "componente", info.componentStack ? `Componentes:${info.componentStack}` : undefined);
  }

  render() {
    if (this.state.hasError && ehErroDeVersao(this.state.error)) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[300px] gap-4 p-6 text-center">
          <RefreshCw className="h-10 w-10 text-primary" />
          <h2 className="text-lg font-semibold">Esta tela não carregou</h2>
          <p className="text-sm text-muted-foreground max-w-md">
            A internet oscilou ou o sistema foi atualizado enquanto a página estava aberta. Clique em recarregar para abrir a tela de novo.
          </p>
          <Button className="gap-1.5" onClick={() => atualizarParaVersaoNova()}>
            <RefreshCw className="h-4 w-4" /> Recarregar
          </Button>
        </div>
      );
    }
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[300px] gap-4 p-6">
          <AlertTriangle className="h-10 w-10 text-destructive" />
          <h2 className="text-lg font-semibold">
            {this.props.fallbackMessage || "Ocorreu um erro inesperado"}
          </h2>
          <p className="text-sm text-muted-foreground max-w-md text-center">
            {this.state.error?.message || "Erro desconhecido"}
          </p>
          <Button
            variant="outline"
            onClick={() => this.setState({ hasError: false, error: null })}
          >
            Tentar novamente
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
