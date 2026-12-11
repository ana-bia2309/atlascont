import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

/**
 * Tela para quem entrou no sistema mas ainda não está ligado a nenhuma empresa.
 *
 * Antes esta tela tinha um formulário "Criar empresa" que chamava uma função do
 * banco que não existe mais (create_company_for_current_user), então sempre dava
 * erro. Como as empresas são criadas pelo administrador da plataforma em
 * "Gerenciar Empresas", aqui a pessoa só é orientada a aguardar a liberação.
 */
const Onboarding = () => {
  const navigate = useNavigate();

  const sair = async () => {
    await supabase.auth.signOut({ scope: "local" });
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-5 rounded-lg border bg-card p-8">
        <div className="flex items-center gap-2.5">
          <img src="/icons/icon-128.png" alt="" className="h-9 w-9 object-contain" />
          <span className="text-[15px] font-bold tracking-tight text-primary">Atlas Control</span>
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-bold tracking-tight text-foreground">Sua conta ainda não foi liberada</h1>
          <p className="text-sm text-muted-foreground">
            O seu acesso foi criado, mas ainda não está ligado a nenhuma empresa. Assim que o
            administrador liberar, é só entrar de novo e o sistema abre normalmente.
          </p>
          <p className="text-sm text-muted-foreground">
            Se você já devia ter acesso, fale com o responsável pelo Atlas Control na sua empresa.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => { window.location.href = "/"; }}>Tentar de novo</Button>
          <Button variant="outline" onClick={sair}>Sair</Button>
        </div>
      </div>
    </div>
  );
};

export default Onboarding;
