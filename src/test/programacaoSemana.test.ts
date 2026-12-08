import { describe, expect, it } from "vitest";
import { inicioDaSemana, montarProgramacao, textoWhatsApp, type ItemProgramacao } from "@/lib/programacaoSemana";

const item = (p: Partial<ItemProgramacao>): ItemProgramacao => ({
  id: Math.random().toString(36), tipo: "os", codigo: "OS-1", titulo: "Troca de lâmpada", local: null, prioridade: "Média",
  status: "Não Iniciada", data_inicio: null, prazo: null, data_termino: null, responsaveis: ["joao"], ...p,
});
const tecnicos = [{ id: "joao", nome: "João Pereira" }, { id: "ana", nome: "Ana Lima" }];

describe("programação da semana", () => {
  it("começa na segunda-feira", () => {
    expect(inicioDaSemana(new Date("2026-12-10T12:00:00"))).toBe("2026-12-07");
    expect(inicioDaSemana(new Date("2026-12-13T12:00:00"))).toBe("2026-12-07");
  });

  it("coloca cada item no dia certo e separa atrasadas e sem data", () => {
    const p = montarProgramacao([
      item({ codigo: "OS-1", data_inicio: "2026-12-09" }),
      item({ codigo: "OS-2", prazo: "2026-12-11", prioridade: "Alta" }),
      item({ codigo: "OS-3", prazo: "2026-12-11", prioridade: "Baixa" }),
      item({ codigo: "OS-4", prazo: "2026-12-01" }),
      item({ codigo: "OS-5" }),
      item({ codigo: "OS-6", data_inicio: "2026-12-20" }),
      item({ codigo: "OS-7", data_inicio: "2026-12-09", status: "Concluída" }),
      item({ codigo: "OS-8", data_inicio: "2026-12-09", responsaveis: ["ana"] }),
    ], tecnicos, "2026-12-07");
    expect(p.map((x) => x.nome)).toEqual(["Ana Lima", "João Pereira"]);
    const joao = p[1];
    expect(joao.dias[2].itens.map((i) => i.codigo)).toEqual(["OS-1"]);
    expect(joao.dias[4].itens.map((i) => i.codigo)).toEqual(["OS-2", "OS-3"]);
    expect(joao.atrasadas.map((i) => i.codigo)).toEqual(["OS-4"]);
    expect(joao.semData.map((i) => i.codigo)).toEqual(["OS-5"]);
    expect(joao.total).toBe(5);
    expect(joao.dias[0].rotulo).toBe("Segunda-feira 07/12");
  });

  it("monta a mensagem do WhatsApp", () => {
    const [ana] = montarProgramacao([item({ codigo: "OS-8", data_inicio: "2026-12-09", responsaveis: ["ana"], local: "Bloco A" })], tecnicos, "2026-12-07");
    const t = textoWhatsApp(ana, "07/12 a 13/12");
    expect(t).toContain("Olá, Ana!");
    expect(t).toContain("*Quarta-feira 09/12*");
    expect(t).toContain("• OS-8 Troca de lâmpada (Bloco A)");
  });
});
