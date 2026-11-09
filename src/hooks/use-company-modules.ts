import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

const SUPER_ADMIN_EMAIL = "anafranca00@icloud.com";

/**
 * Módulos liberados para a empresa do usuário logado.
 * modules = null significa "tudo liberado" (empresa sem restrição, ou super admin).
 */
export function useCompanyModules() {
  const { session } = useAuth();
  const [modules, setModules] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(true);
  const userId = session?.user?.id;
  const email = session?.user?.email;

  useEffect(() => {
    if (!userId) { setModules(null); setLoading(false); return; }
    if (email === SUPER_ADMIN_EMAIL) { setModules(null); setLoading(false); return; }

    let cancelled = false;
    (async () => {
      try {
        const { data: profile }: any = await (supabase as any)
          .from("profiles").select("company_id").eq("user_id", userId).maybeSingle();
        if (!profile?.company_id) { if (!cancelled) setModules(null); return; }
        const { data: company }: any = await (supabase as any)
          .from("companies").select("modulos_habilitados").eq("id", profile.company_id).maybeSingle();
        if (!cancelled) setModules(company?.modulos_habilitados ?? null);
      } catch {
        if (!cancelled) setModules(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [userId, email]);

  return { modules, loading };
}
