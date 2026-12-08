// "Ver demonstração": entra como visitante na empresa de demonstração.
// O visitante só consegue ver (as tabelas barram qualquer alteração dele, ver migration ver_demonstracao).
// A cada entrada a senha é trocada por uma aleatória e o e-mail volta ao original,
// assim ninguém consegue "trancar" a conta de demonstração trocando a senha.
import { createClient } from "jsr:@supabase/supabase-js@2";

const EMAIL = "visitante@atlascontrol.systems";
const NOME = "Visitante";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const publico = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });

    const { data: cfg } = await admin.from("demo_config").select("company_id, perfil_acesso_id, visitante_user_id").maybeSingle();
    if (!cfg?.company_id) return json({ error: "A demonstração não está disponível agora." }, 503);

    const senha = crypto.randomUUID() + crypto.randomUUID();
    let uid: string | null = cfg.visitante_user_id;

    if (uid) {
      const { error } = await admin.auth.admin.updateUserById(uid, { password: senha, email: EMAIL, email_confirm: true, user_metadata: { nome: NOME } });
      if (error) uid = null; // conta apagada: cria de novo abaixo
    }
    if (!uid) {
      const { data: criado, error } = await admin.auth.admin.createUser({ email: EMAIL, password: senha, email_confirm: true, user_metadata: { nome: NOME } });
      if (criado?.user) uid = criado.user.id;
      else {
        // Já existe com esse e-mail (configuração perdida): procura e reaproveita
        for (let pagina = 1; pagina <= 20 && !uid; pagina++) {
          const { data: lista } = await admin.auth.admin.listUsers({ page: pagina, perPage: 200 });
          const achado = lista?.users?.find((u) => u.email?.toLowerCase() === EMAIL);
          if (achado) uid = achado.id;
          if (!lista?.users?.length) break;
        }
        if (!uid) return json({ error: "Não foi possível preparar a demonstração.", detalhe: error?.message }, 500);
        await admin.auth.admin.updateUserById(uid, { password: senha, email_confirm: true, user_metadata: { nome: NOME } });
      }
    }

    // Perfil do visitante: empresa de demonstração, perfil só leitura, boas-vindas a cada visita
    const { data: perfil } = await admin.from("profiles").select("id").eq("user_id", uid).maybeSingle();
    let perfilId = perfil?.id as string | undefined;
    const dadosPerfil = {
      nome: NOME, email: EMAIL, company_id: cfg.company_id, perfil_acesso_id: cfg.perfil_acesso_id,
      boas_vindas_vista_em: null, novidades_vistas_em: new Date().toISOString(),
    };
    if (perfilId) {
      await admin.from("profiles").update(dadosPerfil).eq("id", perfilId);
    } else {
      const { data: novo, error } = await admin.from("profiles").insert({ ...dadosPerfil, user_id: uid }).select("id").single();
      if (error) return json({ error: "Não foi possível preparar a demonstração.", detalhe: error.message }, 500);
      perfilId = novo.id;
    }
    // Papel "gestor" (nunca administrador): quem decide o que aparece é o perfil só leitura
    await admin.from("user_roles").delete().eq("user_id", perfilId);
    await admin.from("user_roles").insert({ user_id: perfilId, role: "gestor" });

    if (cfg.visitante_user_id !== uid) {
      await admin.from("demo_config").update({ visitante_user_id: uid, updated_at: new Date().toISOString() }).eq("id", true);
    }

    const { data: sessao, error: erroLogin } = await publico.auth.signInWithPassword({ email: EMAIL, password: senha });
    if (erroLogin || !sessao.session) return json({ error: "Não foi possível entrar na demonstração.", detalhe: erroLogin?.message }, 500);

    return json({ access_token: sessao.session.access_token, refresh_token: sessao.session.refresh_token });
  } catch (e) {
    return json({ error: "Não foi possível entrar na demonstração.", detalhe: String(e) }, 500);
  }
});
