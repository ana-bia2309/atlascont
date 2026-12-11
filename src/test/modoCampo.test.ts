import { describe, expect, it } from "vitest";
import {
  CampoOS, ItemFila, PacoteCampo, aplicarFila, dataLocal, descreverAcao, ehErroDeRede, ehMinhaAtividade,
  ehRegistroRepetido, formatarDuracao, materialReabreOrcamento, motivoParaNaoFinalizar, novoId, ordenarFila,
  resumoFila, segundosAtividade, textoFila, usuarioDaSessaoGuardada,
} from "@/lib/modoCampo";

const os = (extra: Partial<CampoOS> = {}): CampoOS => ({
  id: "os1", codigo_os: "OS-000010", titulo: "Trocar filtro", descricao: null, observacoes: null,
  status: "Aberta", prioridade: "Alta", prazo: null, orcamento_status: null, local: "Bloco A", equipamento: null,
  exige_fotos: false, fotos: { antes: 0, depois: 0, total: 0 },
  atividades: [{
    id: "a1", nome: "Limpeza", status: "Pendente", responsavel: "João Silva, Maria", timer_status: "none",
    timer_total_seconds: 0, timer_started_at: null, data_inicio: null, data_termino: null,
  }],
  materiais: [], comentarios: [],
  ...extra,
});

const pacote = (o: CampoOS = os()): PacoteCampo => ({
  perfil: { id: "p1", nome: "João Silva", company_id: "c1" },
  pode_editar: true, pode_finalizar: true, gerado_em: "2026-12-12T10:00:00Z", ordens: [o], catalogo: [],
});

let seq = 0;
const item = (acao: ItemFila["acao"], criadoEm: string, situacao: ItemFila["situacao"] = "pendente"): ItemFila =>
  ({ id: `i${++seq}`, userId: "u1", criadoEm, acao, situacao });

describe("Modo campo: atividades do técnico", () => {
  it("reconhece o nome na lista de responsáveis, sem ligar para acento e maiúsculas", () => {
    const a = os().atividades[0];
    expect(ehMinhaAtividade(a, "joão silva")).toBe(true);
    expect(ehMinhaAtividade({ responsavel: "Joao Silva" }, "João Silva")).toBe(true);
    expect(ehMinhaAtividade(a, "João")).toBe(false);
    expect(ehMinhaAtividade(a, "")).toBe(false);
    expect(ehMinhaAtividade({ responsavel: null }, "João Silva")).toBe(false);
  });

  it("conta o tempo do cronômetro", () => {
    const inicio = Date.parse("2026-12-12T10:00:00Z");
    expect(segundosAtividade({ timer_status: "running", timer_total_seconds: 60, timer_started_at: "2026-12-12T10:00:00Z" }, inicio + 90_000)).toBe(150);
    expect(segundosAtividade({ timer_status: "paused", timer_total_seconds: 60, timer_started_at: null }, inicio)).toBe(60);
    expect(formatarDuracao(3725)).toBe("01:02:05");
  });
});

describe("Modo campo: fila de alterações", () => {
  it("mostra iniciar, pausar e concluir com a hora em que o botão foi apertado", () => {
    const fila = [
      item({ tipo: "cronometro", osId: "os1", atividadeId: "a1", acao: "iniciar" }, "2026-12-12T10:00:00.000Z"),
      item({ tipo: "cronometro", osId: "os1", atividadeId: "a1", acao: "pausar" }, "2026-12-12T10:30:00.000Z"),
    ];
    let r = aplicarFila(pacote(), fila).ordens[0];
    expect(r.atividades[0].timer_status).toBe("paused");
    expect(r.atividades[0].timer_total_seconds).toBe(1800);
    expect(r.atividades[0].status).toBe("Em andamento");
    expect(r.status).toBe("Em execução");

    fila.push(item({ tipo: "cronometro", osId: "os1", atividadeId: "a1", acao: "iniciar" }, "2026-12-12T11:00:00.000Z"));
    fila.push(item({ tipo: "cronometro", osId: "os1", atividadeId: "a1", acao: "concluir" }, "2026-12-12T11:10:00.000Z"));
    r = aplicarFila(pacote(), fila).ordens[0];
    expect(r.atividades[0].timer_status).toBe("stopped");
    expect(r.atividades[0].timer_total_seconds).toBe(2400);
    expect(r.atividades[0].status).toBe("Concluído");
  });

  it("repetir o mesmo botão não soma tempo duas vezes", () => {
    const fila = [
      item({ tipo: "cronometro", osId: "os1", atividadeId: "a1", acao: "iniciar" }, "2026-12-12T10:00:00.000Z"),
      item({ tipo: "cronometro", osId: "os1", atividadeId: "a1", acao: "iniciar" }, "2026-12-12T10:05:00.000Z"),
      item({ tipo: "cronometro", osId: "os1", atividadeId: "a1", acao: "pausar" }, "2026-12-12T10:10:00.000Z"),
      item({ tipo: "cronometro", osId: "os1", atividadeId: "a1", acao: "pausar" }, "2026-12-12T10:20:00.000Z"),
    ];
    expect(aplicarFila(pacote(), fila).ordens[0].atividades[0].timer_total_seconds).toBe(600);
  });

  it("aplica na ordem em que as coisas aconteceram, mesmo se a fila vier fora de ordem", () => {
    const fila = [
      item({ tipo: "cronometro", osId: "os1", atividadeId: "a1", acao: "pausar" }, "2026-12-12T10:30:00.000Z"),
      item({ tipo: "cronometro", osId: "os1", atividadeId: "a1", acao: "iniciar" }, "2026-12-12T10:00:00.000Z"),
    ];
    expect(ordenarFila(fila)[0].acao).toMatchObject({ acao: "iniciar" });
    expect(aplicarFila(pacote(), fila).ordens[0].atividades[0].timer_total_seconds).toBe(1800);
  });

  it("comentário, material, foto e finalização aparecem como pendentes", () => {
    const fila = [
      item({ tipo: "comentario", osId: "os1", texto: "Filtro trocado" }, "2026-12-12T10:00:00.000Z"),
      item({ tipo: "material", osId: "os1", material_id: "m1", nome_material: "Filtro G4", quantidade: 2, unidade: "un", custo_unitario: 30 }, "2026-12-12T10:01:00.000Z"),
      item({ tipo: "foto", osId: "os1", momento: "antes" }, "2026-12-12T10:02:00.000Z"),
      item({ tipo: "finalizar", osId: "os1", data: "2026-12-12" }, "2026-12-12T10:03:00.000Z"),
    ];
    const r = aplicarFila(pacote(), fila).ordens[0];
    expect(r.comentarios).toEqual([expect.objectContaining({ texto: "Filtro trocado", autor_nome: "João Silva", pendente: true })]);
    expect(r.materiais).toEqual([expect.objectContaining({ nome_material: "Filtro G4", quantidade: 2, pendente: true })]);
    expect(r.fotos).toEqual({ antes: 1, depois: 0, total: 1 });
    expect(r.fotosPendentes).toHaveLength(1);
    expect(r.finalizacaoPendente).toBe(true);
  });

  it("material lançado em orçamento aprovado deixa o orçamento aguardando aprovação", () => {
    const fila = [item({ tipo: "material", osId: "os1", material_id: "m1", nome_material: "Filtro", quantidade: 1, unidade: "un", custo_unitario: 0 }, "2026-12-12T10:00:00.000Z")];
    const r = aplicarFila(pacote(os({ orcamento_status: "aprovado" })), fila).ordens[0];
    expect(r.orcamento_status).toBe("pendente");
    expect(motivoParaNaoFinalizar(r)).toMatch(/aguardando aprovação/);
  });

  it("alteração recusada pelo servidor não aparece como feita", () => {
    const fila = [item({ tipo: "comentario", osId: "os1", texto: "x" }, "2026-12-12T10:00:00.000Z", "erro")];
    expect(aplicarFila(pacote(), fila).ordens[0].comentarios).toHaveLength(0);
    expect(resumoFila(fila)).toEqual({ pendentes: 0, erros: 1 });
  });

  it("não altera o pacote guardado", () => {
    const p = pacote();
    aplicarFila(p, [item({ tipo: "foto", osId: "os1", momento: "depois" }, "2026-12-12T10:00:00.000Z")]);
    expect(p.ordens[0].fotos.depois).toBe(0);
  });

  it("texto do contador", () => {
    expect(textoFila(0)).toBe("Tudo enviado");
    expect(textoFila(1)).toBe("1 alteração esperando internet");
    expect(textoFila(3)).toBe("3 alterações esperando internet");
  });

  it("descreve cada alteração para a lista de recusas", () => {
    const p = pacote();
    expect(descreverAcao({ tipo: "cronometro", osId: "os1", atividadeId: "a1", acao: "pausar" }, p)).toBe('Pausar "Limpeza" (O.S. OS-000010)');
    expect(descreverAcao({ tipo: "finalizar", osId: "os1", data: "2026-12-12" }, p)).toBe("Finalizar a O.S. OS-000010");
  });
});

describe("Modo campo: finalizar", () => {
  it("segue as regras de orçamento e fotos da tela de O.S.", () => {
    expect(motivoParaNaoFinalizar(os())).toBeNull();
    expect(motivoParaNaoFinalizar(os({ materiais: [{ id: "m", nome_material: "x", quantidade: 1, unidade: "un" }] }))).toMatch(/orçamento/);
    expect(motivoParaNaoFinalizar(os({ orcamento_status: "pendente" }))).toMatch(/aguardando aprovação/);
    expect(motivoParaNaoFinalizar(os({ orcamento_status: "reprovado" }))).toMatch(/reprovado/);
    expect(motivoParaNaoFinalizar(os({ exige_fotos: true, fotos: { antes: 1, depois: 0, total: 1 } }))).toMatch(/depois/);
    expect(motivoParaNaoFinalizar(os({ exige_fotos: true, fotos: { antes: 1, depois: 1, total: 2 } }))).toBeNull();
    expect(motivoParaNaoFinalizar(os({ finalizacaoPendente: true }))).toMatch(/já está guardada/);
  });

  it("material novo reabre orçamento aprovado ou pendente", () => {
    expect(materialReabreOrcamento("aprovado")).toBe(true);
    expect(materialReabreOrcamento("pendente")).toBe(true);
    expect(materialReabreOrcamento(null)).toBe(false);
    expect(materialReabreOrcamento("reprovado")).toBe(false);
  });

  it("data do aparelho no formato do banco", () => {
    expect(dataLocal(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("Modo campo: envio", () => {
  it("separa falta de internet de recusa do servidor", () => {
    expect(ehErroDeRede({ message: "TypeError: Failed to fetch" })).toBe(true);
    expect(ehErroDeRede({ message: "Load failed" })).toBe(true);
    expect(ehErroDeRede({ message: "new row violates row-level security policy", code: "42501" })).toBe(false);
  });

  it("registro repetido conta como enviado", () => {
    expect(ehRegistroRepetido({ code: "23505", message: "duplicate key" })).toBe(true);
    expect(ehRegistroRepetido({ statusCode: "409", message: "The resource already exists" })).toBe(true);
    expect(ehRegistroRepetido({ code: "42501", message: "permission denied" })).toBe(false);
  });

  it("gera etiquetas únicas no formato de id do banco", () => {
    const a = novoId();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(novoId()).not.toBe(a);
  });

  it("acha quem está conectado no aparelho, sem internet", () => {
    const dados: Record<string, string> = {
      tema: "dark",
      "sb-abc-auth-token": JSON.stringify({ access_token: "x", user: { id: "u-123" } }),
    };
    const chaves = Object.keys(dados);
    const storage = { length: chaves.length, key: (i: number) => chaves[i] ?? null, getItem: (k: string) => dados[k] ?? null };
    expect(usuarioDaSessaoGuardada(storage)).toBe("u-123");
    expect(usuarioDaSessaoGuardada({ length: 0, key: () => null, getItem: () => null })).toBeNull();
  });
});
