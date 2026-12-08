/**
 * Novidades do sistema: quais avisos cada pessoa ainda não viu.
 */
import { isModuleEnabled } from "@/lib/company-modules";

export type Novidade = {
  id: string;
  titulo: string;
  resumo: string;
  itens: string[];
  modulo: string | null;
  publico: "todos" | "administradores";
  rota: string | null;
  publicada: boolean;
  publicada_em: string | null;
  created_at: string;
};

/** Novidades que fazem sentido para esta pessoa (pacotes da empresa e público), mais recentes primeiro. */
export function novidadesParaMim(
  lista: Novidade[],
  opts: { modulos: string[] | null | undefined; isAdmin: boolean },
): Novidade[] {
  return lista
    .filter((n) => n.publicada && n.publicada_em)
    .filter((n) => !n.modulo || isModuleEnabled(opts.modulos, n.modulo))
    .filter((n) => n.publico === "todos" || opts.isAdmin)
    .sort((a, b) => (b.publicada_em || "").localeCompare(a.publicada_em || ""));
}

/**
 * As que a pessoa ainda não viu: publicadas depois da última vez que ela fechou a janela.
 * Quem nunca viu conta a partir do dia em que a conta foi criada (conta nova não recebe o histórico todo).
 */
export function naoVistas(lista: Novidade[], vistasEm: string | null, contaCriadaEm: string | null): Novidade[] {
  const desde = vistasEm || contaCriadaEm;
  if (!desde) return [];
  return lista.filter((n) => (n.publicada_em || "") > desde);
}

/** Texto do campo "itens" (um por linha) → lista limpa */
export function itensDoTexto(texto: string): string[] {
  return texto.split("\n").map((l) => l.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean).slice(0, 8);
}
