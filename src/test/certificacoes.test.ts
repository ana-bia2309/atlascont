import { describe, expect, it } from "vitest";
import { atuaisPorPessoa, avisosDeVencidas, resumoCertificacoes, validadeSugerida } from "@/lib/certificacoes";

const hoje = new Date("2026-12-08T12:00:00");
const c = (p: any) => ({ profile_id: "a", tipo: "NR-10 — Segurança em instalações elétricas", data_emissao: null, data_validade: null, alertar_dias: 30, ...p });

describe("certificações da equipe", () => {
  it("sugere a validade pelo tipo", () => {
    expect(validadeSugerida("NR-35 — Trabalho em altura", "2026-01-15")).toBe("2028-01-15");
    expect(validadeSugerida("CNH", "2026-01-15")).toBeNull();
    expect(validadeSugerida("NR-35 — Trabalho em altura", null)).toBeNull();
  });

  it("a renovada substitui a antiga", () => {
    const atuais = atuaisPorPessoa([
      c({ data_validade: "2026-11-01" }),
      c({ data_validade: "2028-11-01" }),
      c({ profile_id: "b", data_validade: "2026-12-20" }),
    ]);
    expect(atuais).toHaveLength(2);
    expect(atuais.find((x) => x.profile_id === "a")?.data_validade).toBe("2028-11-01");
  });

  it("conta vencidas, vencendo e em dia", () => {
    expect(resumoCertificacoes([
      c({ data_validade: "2026-12-01" }), c({ data_validade: "2026-12-20" }), c({ data_validade: "2027-12-01" }), c({}),
    ], hoje)).toEqual({ vencido: 1, vencendo: 1, em_dia: 1, sem_validade: 1 });
  });

  it("monta o aviso da O.S.", () => {
    const avisos = avisosDeVencidas(["a", "b"], [{ profile_id: "a", tipo: "NR-35 — Trabalho em altura", data_validade: "2026-12-01" }], new Map([["a", "João"]]));
    expect(avisos).toEqual(["João: NR-35 venceu em 01/12/2026"]);
  });
});
