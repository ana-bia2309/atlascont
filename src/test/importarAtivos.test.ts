import { describe, expect, it } from "vitest";
import { analisarPlanilha, campoDaColuna, emLotes, lerData, lerNumero, lerSituacao } from "@/lib/importarAtivos";

const ctx = (extra: Partial<Parameters<typeof analisarPlanilha>[1]> = {}) => ({
  unidades: [{ id: "u1", nome: "Bloco K", codigo: "BK" }],
  codigosExistentes: new Map([["eq-001", "a1"]]),
  criarUnidades: true,
  ...extra,
});

describe("importar ativos", () => {
  it("reconhece títulos com acento, asterisco e apelidos", () => {
    expect(campoDaColuna("Nome *")?.campo).toBe("nome");
    expect(campoDaColuna("CÓDIGO")?.campo).toBe("codigo_identificacao");
    expect(campoDaColuna("Nº de série")?.campo).toBe("numero_serie");
    expect(campoDaColuna("BTU")?.campo).toBe("capacidade_btu");
    expect(campoDaColuna("Fabricante")?.campo).toBe("marca");
    expect(campoDaColuna("codigo")?.campo).toBe("codigo_identificacao");
    expect(campoDaColuna("Coluna qualquer")).toBeUndefined();
  });

  it("lê números no formato brasileiro", () => {
    expect(lerNumero("12.000")).toBe(12000);
    expect(lerNumero("5,5")).toBe(5.5);
    expect(lerNumero("R$ 3.500,00")).toBe(3500);
    expect(lerNumero("5.5")).toBe(5.5);
    expect(lerNumero(220)).toBe(220);
    expect(lerNumero("abc")).toBeNaN();
  });

  it("lê datas", () => {
    expect(lerData("15/01/2024")).toBe("2024-01-15");
    expect(lerData("2024-01-15")).toBe("2024-01-15");
    expect(lerData("5-3-24")).toBe("2024-03-05");
    expect(lerData(45306)).toBe("2024-01-15");
    expect(lerData("31/02/2024")).toBeNull();
    expect(lerData("ontem")).toBeNull();
  });

  it("lê a situação", () => {
    expect(lerSituacao("Ativo")).toBe("ativo");
    expect(lerSituacao("Em manutenção")).toBe("manutenção");
    expect(lerSituacao("desativado")).toBe("inativo");
    expect(lerSituacao("talvez")).toBeNull();
  });

  it("classifica linhas em novo, atualizar e erro", () => {
    const r = analisarPlanilha([
      { "Nome *": "Split 1", Código: "EQ-002", Unidade: "bloco k", "Capacidade (BTU)": "12.000" },
      { "Nome *": "", Código: "eq-001", Marca: "LG" },
      { "Nome *": "", Código: "", Marca: "LG" },
      { "Nome *": "Split 3", Código: "EQ-002" },
      { "Nome *": "Split 4", Unidade: "Bloco Z", Situação: "parado", "Data de instalação": "10/10/2020" },
      { "Nome *": "", Código: "", Marca: "" },
      { "Nome *": "Split 5", Tensão: "duzentos" },
    ], ctx());

    expect(r.linhas).toHaveLength(6); // linha vazia ignorada
    const [a, b, c, d, e, f] = r.linhas;
    expect(a).toMatchObject({ linha: 2, acao: "novo", dados: { bloco_id: "u1", capacidade_btu: 12000, status: "ativo" } });
    expect(b).toMatchObject({ acao: "atualizar", ativoId: "a1", dados: { marca: "LG" } });
    expect(b.dados.status).toBeUndefined(); // atualização não mexe na situação
    expect(c.acao).toBe("erro");
    expect(c.problemas[0]).toMatch(/nome/);
    expect(d.acao).toBe("erro");
    expect(d.problemas[0]).toMatch(/repetido.*linha 2/);
    expect(e).toMatchObject({ acao: "novo", unidadeNova: "Bloco Z", dados: { status: "manutenção", data_instalacao: "2020-10-10" } });
    expect(f.acao).toBe("erro");
    expect(r.unidadesNovas).toEqual(["Bloco Z"]);
    expect(r.totais).toEqual({ novos: 2, atualizar: 1, erros: 3 });
  });

  it("dá erro na unidade desconhecida quando não pode cadastrar", () => {
    const r = analisarPlanilha([{ Nome: "X", Bloco: "Bloco Z" }], ctx({ criarUnidades: false }));
    expect(r.linhas[0].acao).toBe("erro");
    expect(r.unidadesNovas).toEqual([]);
  });

  it("aceita unidade pelo código e lista colunas ignoradas", () => {
    const r = analisarPlanilha([{ Nome: "X", Unidade: "BK", Cor: "azul" }], ctx());
    expect(r.linhas[0].dados.bloco_id).toBe("u1");
    expect(r.colunasIgnoradas).toEqual(["Cor"]);
  });

  it("divide em lotes", () => {
    expect(emLotes([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});
