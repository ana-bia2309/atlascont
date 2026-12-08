import { describe, expect, it } from "vitest";
import { montarPassos, resumoPassos, type ProgressoImplantacao } from "@/lib/primeirosPassos";

const vazio: ProgressoImplantacao = { unidades: 0, equipamentos: 0, pessoas: 1, planos: 0, qr_em: null, links_em: null, oculto_em: null };

describe("primeiros passos", () => {
  it("empresa nova começa do zero", () => {
    const p = montarPassos(vazio, null);
    expect(p.map((x) => x.chave)).toEqual(["unidades", "equipamentos", "equipe", "qr", "preventiva", "links"]);
    expect(resumoPassos(p)).toEqual({ feitos: 0, total: 6, completo: false });
  });

  it("marca sozinho o que já existe", () => {
    const p = montarPassos({ ...vazio, unidades: 12, equipamentos: 1, pessoas: 9, qr_em: "2026-12-08T10:00:00Z" }, null);
    expect(resumoPassos(p).feitos).toBe(4);
    expect(p[0].detalhe).toBe("12 cadastradas");
    expect(p[1].detalhe).toBe("1 cadastrado");
  });

  it("só o administrador sozinho não conta como equipe", () => {
    expect(montarPassos({ ...vazio, pessoas: 1 }, null).find((x) => x.chave === "equipe")?.feito).toBe(false);
  });

  it("respeita os pacotes da empresa", () => {
    expect(montarPassos(vazio, ["os"]).map((x) => x.chave)).toEqual(["preventiva", "links"]);
    const tudo = montarPassos({ ...vazio, planos: 2, links_em: "x" }, ["os"]);
    expect(resumoPassos(tudo).completo).toBe(true);
  });
});
