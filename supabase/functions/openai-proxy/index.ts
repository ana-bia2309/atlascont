// Atalho antigo para a IA (resposta no formato da OpenAI; usado por integrações antigas, como o app).
// Mesmas regras da claude-proxy: só quem está logado, dentro do limite do dia, com registro em ia_uso.
import { createClient } from "jsr:@supabase/supabase-js@2";

const MODELO = "claude-sonnet-4-20250514";
const PRECO_USD_POR_MILHAO = { entrada: 3, saida: 15 }; // Claude Sonnet 4
const MAX_MENSAGENS = 12;

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const MENSAGENS: Record<string, string> = {
  login: "Entre no Atlas Control para usar a IA.",
  usuario_dia: "Você chegou ao limite de perguntas à IA por hoje. Amanhã o limite volta ao normal.",
  demo_visita: "Na demonstração dá para fazer algumas perguntas por visita, e você já usou todas.",
  demo_dia: "As perguntas da demonstração acabaram por hoje.",
};

function sessaoDoToken(token: string): string | null {
  try {
    const parte = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(parte + "===".slice((parte.length + 3) % 4))).session_id ?? null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: quem } = token ? await admin.auth.getUser(token) : { data: { user: null } };
    const user = quem?.user;
    if (!user) return json({ error: MENSAGENS.login, codigo: "login" }, 401);

    const [{ data: perfil }, { data: cfg }, { data: demo }] = await Promise.all([
      admin.from("profiles").select("company_id").eq("user_id", user.id).maybeSingle(),
      admin.from("ia_config").select("*").maybeSingle(),
      admin.from("demo_config").select("visitante_user_id").maybeSingle(),
    ]);
    const ehDemo = !!demo?.visitante_user_id && demo.visitante_user_id === user.id;
    const sessao = sessaoDoToken(token);

    const { data: motivo } = await admin.rpc("ia_verificar_limite", { p_user: user.id, p_demo: ehDemo, p_sessao: sessao });
    if (motivo) return json({ error: MENSAGENS[motivo] || MENSAGENS.usuario_dia, codigo: motivo }, 429);

    const { messages, system, max_tokens } = await req.json();
    if (!Array.isArray(messages) || !messages.length) return json({ error: "Pergunta vazia." }, 400);
    let historico = messages.slice(-MAX_MENSAGENS);
    while (historico.length && historico[0]?.role !== "user") historico = historico.slice(1);
    const teto = ehDemo ? (cfg?.max_tokens_demo ?? 2000) : (cfg?.max_tokens_usuario ?? 6000);

    const KEY = Deno.env.get("ANTHROPIC_API_KEY");
    if (!KEY) return json({ error: "A IA não está configurada." }, 500);
    const resposta = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: MODELO,
        max_tokens: Math.min(Number(max_tokens) || 2000, teto),
        system: system || "Você é o Atlas Intelligence, assistente de manutenção predial do sistema Atlas Control. Responda sempre em português brasileiro de forma clara e objetiva.",
        messages: historico,
      }),
    });
    const data = await resposta.json();

    if (resposta.ok && data?.usage) {
      const entrada = Number(data.usage.input_tokens || 0) + Number(data.usage.cache_read_input_tokens || 0) + Number(data.usage.cache_creation_input_tokens || 0);
      const saida = Number(data.usage.output_tokens || 0);
      await admin.from("ia_uso").insert({
        user_id: user.id, company_id: perfil?.company_id ?? null, demo: ehDemo, sessao, funcao: "openai_proxy", modelo: MODELO,
        tokens_entrada: entrada, tokens_saida: saida,
        custo_usd: (entrada * PRECO_USD_POR_MILHAO.entrada + saida * PRECO_USD_POR_MILHAO.saida) / 1_000_000,
      });
    }

    const content = data?.content?.[0]?.text || "";
    return json({ choices: [{ message: { role: "assistant", content } }] }, resposta.ok ? 200 : 502);
  } catch (error) {
    return json({ error: "Não foi possível falar com a IA agora. Tente de novo em instantes." }, 500);
  }
});
