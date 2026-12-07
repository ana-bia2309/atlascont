import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPER_ADMIN_EMAIL = "anafranca00@icloud.com";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: { user: caller }, error: userError } = await adminClient.auth.getUser(token);

    if (userError || !caller) {
      console.error("Auth error:", userError?.message);
      return new Response(JSON.stringify({ error: "Sessão inválida" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get caller's profile to find their company_id
    const { data: callerProfile, error: callerProfileError } = await adminClient
      .from("profiles")
      .select("id, company_id")
      .eq("user_id", caller.id)
      .maybeSingle();

    if (callerProfileError || !callerProfile) {
      console.error("Caller profile error:", callerProfileError?.message);
      return new Response(JSON.stringify({ error: "Perfil do administrador não encontrado" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify admin role using caller.id (auth UUID) — has_role expects auth.uid
    const { data: isAdmin } = await adminClient.rpc("has_role", {
      _user_id: caller.id,
      _role: "administrador",
    });

    const corpo = await req.json();
    let { nome, cpf, email, role, perfil_acesso_id, redirectTo, company_id: targetCompanyId } = corpo;

    // Gestor do contrato (portal do cliente) pode cadastrar quem abre chamados:
    // sempre com o papel "Visualização", sem perfil de acesso e na própria empresa.
    let contratoConvite: string | null = null;
    // Convite feito pelo painel do contrato (portal): vale para o gestor do contrato
    // e também para o administrador da empresa dona do contrato.
    const contratoDoCorpo = typeof corpo.contrato_id === "string" ? corpo.contrato_id : "";
    if (!isAdmin || contratoDoCorpo) {
      const contratoId = contratoDoCorpo;
      const { data: gestor } = !contratoId
        ? { data: null }
        : isAdmin
          ? await adminClient.from("contratos").select("id").eq("id", contratoId)
              .eq("company_id", callerProfile.company_id).eq("ativo", true).maybeSingle()
          : await adminClient.from("contrato_gestores").select("contrato_id, contratos!inner(ativo)")
              .eq("contrato_id", contratoId).eq("profile_id", callerProfile.id).eq("company_id", callerProfile.company_id)
              .eq("contratos.ativo", true).maybeSingle();
      if (!gestor) {
        return new Response(JSON.stringify({ error: "Apenas administradores podem convidar usuários" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (!nome || String(nome).trim().length < 2 || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) {
        return new Response(JSON.stringify({ error: "Informe nome e e-mail válidos" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      nome = String(nome).trim();
      email = String(email).trim().toLowerCase();
      role = "visualizacao";
      perfil_acesso_id = null;
      targetCompanyId = undefined;
      cpf = undefined;
      contratoConvite = contratoId;
    }

    // Só o Super Admin pode definir uma empresa diferente da própria
    // (usado no fluxo de "Nova Empresa", que cria o admin inicial de outra empresa)
    const isSuperAdmin = caller.email === SUPER_ADMIN_EMAIL;

    if (targetCompanyId && !isSuperAdmin) {
      return new Response(JSON.stringify({ error: "Você não pode convidar usuários para outra empresa" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!callerProfile.company_id && !targetCompanyId) {
      return new Response(JSON.stringify({ error: "Administrador sem empresa vinculada" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check duplicate email
    const { data: existingEmail } = await adminClient
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    if (existingEmail) {
      return new Response(JSON.stringify({ error: "Usuário já cadastrado com este e-mail" }), {
        status: 409,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check duplicate CPF (somente se um CPF foi informado)
    if (cpf) {
      const { data: existingCpf } = await adminClient
        .from("profiles")
        .select("id")
        .eq("cpf", cpf)
        .maybeSingle();
      if (existingCpf) {
        return new Response(JSON.stringify({ error: "CPF já cadastrado" }), {
          status: 409,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Invite user
    const { data: authData, error: authError } = await adminClient.auth.admin.inviteUserByEmail(email, {
      data: { nome, cpf },
      redirectTo: redirectTo || undefined,
    });

    if (authError) {
      console.error("Invite error:", authError.message);
      if (authError.message?.includes("already been registered") || authError.message?.includes("already exists")) {
        return new Response(JSON.stringify({ error: "Usuário já cadastrado com este e-mail" }), {
          status: 409,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: authError.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const authUserId = authData.user.id;

    // Espera o gatilho criar o perfil -- antes era uma unica espera fixa de
    // 500ms, que podia nao ser suficiente se o banco estivesse mais lento
    // naquele momento. Agora tenta varias vezes antes de desistir.
    let profile: { id: string } | null = null;
    let profileError: any = null;
    for (let tentativa = 0; tentativa < 8; tentativa++) {
      await new Promise((r) => setTimeout(r, 400));
      const { data, error } = await adminClient
        .from("profiles")
        .select("id")
        .eq("user_id", authUserId)
        .maybeSingle();
      if (data) { profile = data; break; }
      profileError = error;
    }

    if (!profile) {
      console.error("Profile lookup error (esgotou tentativas):", profileError?.message);
      // Nao finge sucesso: o usuario foi criado no login, mas sem empresa/
      // papel/perfil configurados. Avisa quem convidou pra nao ficar achando
      // que deu tudo certo quando na verdade precisa conferir manualmente.
      return new Response(JSON.stringify({
        success: false,
        userId: authUserId,
        error: "O convite foi enviado, mas não foi possível confirmar a configuração de empresa/perfil do usuário a tempo. Verifique o cadastro dele em Controle de Acesso antes de considerar concluído.",
      }), {
        status: 202,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const finalCompanyId = (isSuperAdmin && targetCompanyId) ? targetCompanyId : callerProfile.company_id;

    const { error: updateError } = await adminClient.from("profiles").update({
      ...(cpf ? { cpf } : {}),
      nome,
      company_id: finalCompanyId,
      perfil_acesso_id: perfil_acesso_id || null,
    }).eq("id", profile.id);

    // Remove any orphan 'visualizacao' role created by trigger (no company_id)
    const { error: cleanupError } = await adminClient
      .from("user_roles")
      .delete()
      .eq("user_id", profile.id)
      .is("company_id", null);

    // Insert the correct role with company_id
    const { error: roleError } = await adminClient
      .from("user_roles")
      .insert({ user_id: profile.id, role, company_id: finalCompanyId });

    if (updateError || roleError) {
      console.error("Profile/role update error:", updateError?.message, roleError?.message);
      return new Response(JSON.stringify({
        success: false,
        userId: authUserId,
        profile_id: profile.id,
        error: `O usuário foi criado, mas houve um erro ao configurar empresa/perfil: ${updateError?.message || roleError?.message}. Verifique o cadastro dele em Controle de Acesso.`,
      }), {
        status: 207,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (contratoConvite) {
      await adminClient.from("contrato_convites").insert({
        company_id: finalCompanyId, contrato_id: contratoConvite, profile_id: profile.id,
        nome, email, convidado_por: callerProfile.id,
      });
    }

    return new Response(JSON.stringify({ success: true, userId: authUserId, profile_id: profile.id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Unexpected error:", message);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});