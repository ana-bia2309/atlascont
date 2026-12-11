import { describe, expect, it } from "vitest";
import { lerListaEmails } from "@/lib/medicao";

describe("e-mails do relatório do mês", () => {
  it("aceita um por linha, vírgula ou ponto e vírgula, sem repetir", () => {
    const r = lerListaEmails("Sindico@Condominio.com.br\nadm@exemplo.com, adm@exemplo.com; outro@x.org");
    expect(r.validos).toEqual(["sindico@condominio.com.br", "adm@exemplo.com", "outro@x.org"]);
    expect(r.invalidos).toEqual([]);
  });
  it("aponta o que não é e-mail", () => {
    expect(lerListaEmails("joao\nmaria@exemplo").invalidos).toEqual(["joao", "maria@exemplo"]);
  });
  it("vazio não quebra e limita a 20", () => {
    expect(lerListaEmails("").validos).toEqual([]);
    const muitos = Array.from({ length: 25 }, (_, i) => `p${i}@x.com`).join(",");
    expect(lerListaEmails(muitos).validos).toHaveLength(20);
  });
});
