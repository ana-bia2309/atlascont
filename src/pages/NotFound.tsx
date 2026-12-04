import { useLocation } from "react-router-dom";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm rounded-lg border bg-card p-8 text-center">
        <div className="mb-6 flex items-center justify-center gap-2">
          <img src="/icons/icon-128.png" alt="" className="h-8 w-8 object-contain" />
          <span className="font-bold text-primary">Atlas Control</span>
        </div>
        <p className="text-sm font-medium text-muted-foreground">Erro 404</p>
        <h1 className="mt-1 text-xl font-bold text-foreground">Página não encontrada</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          O endereço que você abriu não existe ou foi removido.
        </p>
        <Button asChild className="mt-6 w-full">
          <a href="/">Voltar ao início</a>
        </Button>
      </div>
    </div>
  );
};

export default NotFound;
