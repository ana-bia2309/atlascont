/** Proteção de login: força da senha e código da confirmação em duas etapas. */

export const SENHA_MINIMA = 8;

export type ForcaSenha = { nivel: 0 | 1 | 2 | 3; rotulo: string; faltando: string[] };

const SEQUENCIAS = ["123456", "abcdef", "qwerty", "senha", "password", "atlas", "admin"];

/** Nota de 0 a 3 ("muito fraca" a "forte") e o que falta para ficar boa */
export function forcaSenha(senha: string): ForcaSenha {
  const s = senha || "";
  const faltando: string[] = [];
  if (s.length < SENHA_MINIMA) faltando.push(`pelo menos ${SENHA_MINIMA} caracteres`);
  if (!/[a-zA-Z]/.test(s)) faltando.push("letras");
  if (!/\d/.test(s)) faltando.push("números");
  let pontos = 0;
  if (s.length >= SENHA_MINIMA) pontos++;
  if (s.length >= 12) pontos++;
  if (/[a-z]/.test(s) && /[A-Z]/.test(s)) pontos++;
  if (/\d/.test(s)) pontos++;
  if (/[^a-zA-Z0-9]/.test(s)) pontos++;
  const baixa = s.toLowerCase();
  const obvia = SEQUENCIAS.some((q) => baixa.includes(q)) || /^(.)\1+$/.test(s);
  const fraca = obvia || faltando.length > 0;
  // Fraca: falta algo obrigatório (ou é óbvia). Aceita: "Boa"; com mais variedade ou tamanho: "Forte".
  const nivel = (fraca ? (pontos <= 1 ? 0 : 1) : pontos >= 4 ? 3 : 2) as ForcaSenha["nivel"];
  const rotulo = ["Muito fraca", "Fraca", "Boa", "Forte"][nivel];
  if (obvia) faltando.push("evitar sequências óbvias (123456, senha, atlas…)");
  return { nivel, rotulo, faltando };
}

/** Senha aceita: mínimo de caracteres, letras e números, sem sequência óbvia */
export function senhaAceita(senha: string): boolean {
  return forcaSenha(senha).faltando.length === 0;
}

/** Só os 6 dígitos do código (aceita colar com espaço: "123 456") */
export function limparCodigo(c: string): string {
  return (c || "").replace(/\D/g, "").slice(0, 6);
}

export const codigoCompleto = (c: string) => /^\d{6}$/.test(c);

/** Mensagens do Supabase traduzidas para quem usa */
export function traduzirErroMfa(msg: string | undefined | null): string {
  const m = (msg || "").toLowerCase();
  if (m.includes("invalid") && (m.includes("code") || m.includes("totp"))) return "Código incorreto. Confira o app e digite o código que está aparecendo agora.";
  if (m.includes("expired")) return "O código expirou. Digite o código novo que aparece no app.";
  if (m.includes("rate") || m.includes("too many")) return "Muitas tentativas. Espere um minuto e tente de novo.";
  if (m.includes("aal2")) return "Por segurança, confirme o código do app antes de continuar.";
  return msg || "Não foi possível concluir. Tente de novo.";
}

/** Código de recuperação: 10 letras/números, mostrado como XXXXX-XXXXX */
export function formatarCodigoRecuperacao(c: string): string {
  const limpo = (c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
  return limpo.length > 5 ? `${limpo.slice(0, 5)}-${limpo.slice(5)}` : limpo;
}

export const codigoRecuperacaoCompleto = (c: string) => (c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").length === 10;

/** Texto do arquivo .txt com os códigos de recuperação */
export function textoCodigosRecuperacao(codigos: string[], email: string | null | undefined, geradoEm = new Date()): string {
  return [
    "Atlas Control — códigos de recuperação",
    email ? `Conta: ${email}` : null,
    `Gerados em: ${geradoEm.toLocaleString("pt-BR")}`,
    "",
    "Use um destes códigos para entrar se perder o celular. Cada código vale uma vez só.",
    "Guarde num lugar seguro e não compartilhe.",
    "",
    ...codigos.map((c, i) => `${String(i + 1).padStart(2, " ")}. ${c}`),
    "",
  ].filter((l) => l !== null).join("\n");
}
