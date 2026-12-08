import { describe, expect, it } from "vitest";
import { avisoGarantia, diasRestantes, taxaRetrabalho, textoDias, textoGarantia, tomTaxa } from "@/lib/garantias";

const hoje = new Date(2026, 11, 8, 15, 0);

describe("textoDias", () => {
  it("meses e anos quando dá", () => {
    expect(textoDias(90)).toBe("3 meses");
    expect(textoDias(30)).toBe("1 mês");
    expect(textoDias(365)).toBe("1 ano");
    expect(textoDias(45)).toBe("45 dias");
    expect(textoDias(0)).toBe("sem garantia");
  });
});

describe("textoGarantia", () => {
  it("conta os dias que faltam", () => {
    expect(diasRestantes("2026-12-28", hoje)).toBe(20);
    expect(textoGarantia("2026-12-28", hoje)).toBe("Na garantia até 28/12/2026 (faltam 20 dias)");
    expect(textoGarantia("2026-12-09", hoje)).toBe("Na garantia até 09/12/2026 (falta 1 dia)");
    expect(textoGarantia("2026-12-08", hoje)).toBe("Garantia acaba hoje");
    expect(textoGarantia("2026-12-01", hoje)).toBe("Garantia acabou em 01/12/2026");
    expect(textoGarantia(null, hoje)).toBe("Sem garantia");
  });
});

describe("avisoGarantia", () => {
  it("diz quem fez e até quando", () => {
    expect(avisoGarantia({ os_id: "1", codigo_os: "OS-0123", titulo: null, finalizado_em: "2026-11-20T14:00:00-03:00", garantia_ate: "2027-02-18", quem_fez: "Carlos · FrioSul" }, hoje))
      .toBe("O serviço da OS-0123 foi concluído em 20/11/2026 por Carlos · FrioSul e ainda está na garantia até 18/02/2027 (faltam 72 dias).");
  });
});

describe("taxaRetrabalho", () => {
  it("percentual com uma casa", () => {
    expect(taxaRetrabalho(30, 2)).toBe(6.7);
    expect(taxaRetrabalho(0, 0)).toBe(0);
    expect(tomTaxa(2)).toBe("sucesso");
    expect(tomTaxa(6.7)).toBe("atencao");
    expect(tomTaxa(20)).toBe("perigo");
  });
});
