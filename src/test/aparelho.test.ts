import { describe, it, expect } from "vitest";
import { descreverAparelho, inativoDemais, telaSemInatividade, INATIVIDADE_MS } from "@/lib/aparelho";

describe("descreverAparelho", () => {
  it("reconhece navegadores e sistemas comuns", () => {
    expect(descreverAparelho("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")).toBe("Chrome no Windows");
    expect(descreverAparelho("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1")).toBe("Safari no iPhone");
    expect(descreverAparelho("Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36")).toBe("Samsung Internet no Android");
    expect(descreverAparelho("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0")).toBe("Edge no Windows");
    expect(descreverAparelho("Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:133.0) Gecko/20100101 Firefox/133.0")).toBe("Firefox no Mac");
  });
  it("não quebra sem informação", () => {
    expect(descreverAparelho(null)).toBe("Aparelho desconhecido");
    expect(descreverAparelho("")).toBe("Aparelho desconhecido");
    expect(descreverAparelho("curl/8.0")).toBe("Aparelho desconhecido");
  });
});

describe("inativoDemais", () => {
  const agora = Date.UTC(2026, 11, 11, 18, 0);
  it("o limite é de 24 horas", () => {
    expect(INATIVIDADE_MS).toBe(24 * 60 * 60 * 1000);
  });
  it("encerra só depois de 24 horas sem uso", () => {
    expect(inativoDemais(agora - INATIVIDADE_MS + 60_000, agora)).toBe(false);
    expect(inativoDemais(agora - INATIVIDADE_MS, agora)).toBe(true);
    expect(inativoDemais(agora - 2 * INATIVIDADE_MS, agora)).toBe(true);
  });
  it("sem registro ou com horário no futuro não encerra", () => {
    expect(inativoDemais(null, agora)).toBe(false);
    expect(inativoDemais(Number.NaN, agora)).toBe(false);
    expect(inativoDemais(agora + 60_000, agora)).toBe(false);
  });
});

describe("telaSemInatividade", () => {
  it("só o Modo TV fica de fora", () => {
    expect(telaSemInatividade("/modo-tv")).toBe(true);
    expect(telaSemInatividade("/dashboard")).toBe(false);
    expect(telaSemInatividade("/modo-tvx")).toBe(false);
  });
});
