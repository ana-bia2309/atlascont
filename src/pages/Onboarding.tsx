import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

const Onboarding = () => {
  const navigate = useNavigate();
  const [companyName, setCompanyName] = useState("");
  const [loading, setLoading] = useState(false);

  const createSlug = (name: string) =>
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!companyName.trim()) return;

    setLoading(true);

    const { error } = await (supabase as any).rpc("create_company_for_current_user", {
      company_name: companyName.trim(),
      company_slug: createSlug(companyName),
    });

    setLoading(false);

    if (error) {
      alert(error.message);
      return;
    }

    navigate("/dashboard");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-lg border bg-card p-8"
      >
        <div className="mb-6 flex items-center justify-center gap-2">
          <img src="/icons/icon-128.png" alt="" className="h-8 w-8 object-contain" />
          <span className="font-bold text-primary">Atlas Control</span>
        </div>

        <h1 className="text-xl font-bold text-foreground">
          Criar empresa
        </h1>

        <p className="mt-2 text-sm text-muted-foreground">
          Configure a empresa principal para começar a usar o Atlas.
        </p>

        <div className="mt-6">
          <Label htmlFor="onboarding-company-name">
            Nome da empresa
          </Label>
          <Input
            id="onboarding-company-name"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Ex: Atlas Engenharia"
            className="mt-2"
          />
        </div>

        <Button type="submit" disabled={loading} className="mt-6 w-full">
          {loading ? "Criando..." : "Criar empresa"}
        </Button>
      </form>
    </div>
  );
};

export default Onboarding;