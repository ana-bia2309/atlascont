import { describe, expect, it } from "vitest";
import { ehErroDeVersao, podeRecarregar, INTERVALO_RECARGA_MS } from "@/lib/versaoNova";

describe("ehErroDeVersao", () => {
  it("reconhece o erro do Chrome/Edge (o da tela de Cronogramas)", () => {
    expect(ehErroDeVersao(new TypeError("Failed to fetch dynamically imported module: https://www.atlascontrol.systems/assets/Cronogramas-7u84jnoY.js"))).toBe(true);
  });
  it("reconhece Safari e Firefox", () => {
    expect(ehErroDeVersao(new TypeError("Importing a module script failed."))).toBe(true);
    expect(ehErroDeVersao(new TypeError("error loading dynamically imported module: https://x/assets/a.js"))).toBe(true);
  });
  it("reconhece falha ao pré-carregar CSS e chunks", () => {
    expect(ehErroDeVersao(new Error("Unable to preload CSS for /assets/index-abc.css"))).toBe(true);
    expect(ehErroDeVersao("Loading chunk 123 failed.")).toBe(true);
  });
  it("não confunde com erros de verdade", () => {
    expect(ehErroDeVersao(new TypeError("Cannot read properties of undefined (reading 'nome')"))).toBe(false);
    expect(ehErroDeVersao(new Error("Failed to fetch"))).toBe(false);
    expect(ehErroDeVersao(null)).toBe(false);
  });
});

describe("podeRecarregar", () => {
  it("recarrega na primeira vez", () => {
    expect(podeRecarregar(1_000_000, null)).toBe(true);
  });
  it("não recarrega de novo logo em seguida (evita ficar em loop)", () => {
    expect(podeRecarregar(1_000_000, 1_000_000 - 5_000)).toBe(false);
  });
  it("volta a poder recarregar depois do intervalo (uma nova publicação mais tarde)", () => {
    expect(podeRecarregar(1_000_000, 1_000_000 - INTERVALO_RECARGA_MS)).toBe(true);
  });
});
