import { describe, expect, it } from "vitest";
import { itensDoTexto, naoVistas, novidadesParaMim, type Novidade } from "@/lib/novidades";

const nov = (p: Partial<Novidade>): Novidade => ({
  id: Math.random().toString(36), titulo: "T", resumo: "", itens: [], modulo: null, publico: "todos", rota: null,
  publicada: true, publicada_em: "2026-12-10T10:00:00Z", created_at: "2026-12-10T09:00:00Z", ...p,
});

describe("novidades", () => {
  it("filtra por pacote, público e publicação", () => {
    const lista = [
      nov({ titulo: "geral" }),
      nov({ titulo: "comercial", modulo: "comercial" }),
      nov({ titulo: "admins", publico: "administradores" }),
      nov({ titulo: "rascunho", publicada: false, publicada_em: null }),
    ];
    expect(novidadesParaMim(lista, { modulos: ["os"], isAdmin: false }).map((n) => n.titulo)).toEqual(["geral"]);
    expect(novidadesParaMim(lista, { modulos: null, isAdmin: true }).map((n) => n.titulo).sort()).toEqual(["admins", "comercial", "geral"]);
  });

  it("mostra só o que saiu depois da última visita (ou da criação da conta)", () => {
    const lista = [nov({ titulo: "velha", publicada_em: "2026-11-01T00:00:00Z" }), nov({ titulo: "nova", publicada_em: "2026-12-10T00:00:00Z" })];
    expect(naoVistas(lista, "2026-12-01T00:00:00Z", "2026-01-01T00:00:00Z").map((n) => n.titulo)).toEqual(["nova"]);
    expect(naoVistas(lista, null, "2026-12-05T00:00:00Z").map((n) => n.titulo)).toEqual(["nova"]);
    expect(naoVistas(lista, null, null)).toEqual([]);
  });

  it("transforma o texto em itens", () => {
    expect(itensDoTexto("- um\n\n• dois \n três")).toEqual(["um", "dois", "três"]);
  });
});
