import { describe, expect, it } from "vitest";
import { cabecaSeta, espessura, tamanhoFinal } from "@/lib/marcarFoto";

describe("marcar nas fotos", () => {
  it("reduz fotos grandes para no máximo 2000 px", () => {
    expect(tamanhoFinal(4000, 3000)).toEqual({ largura: 2000, altura: 1500, fator: 0.5 });
    expect(tamanhoFinal(800, 600)).toEqual({ largura: 800, altura: 600, fator: 1 });
  });

  it("traço proporcional à foto", () => {
    expect(espessura(4000, 3000)).toBe(25);
    expect(espessura(320, 240)).toBe(3);
  });

  it("a cabeça da seta fica atrás da ponta", () => {
    const [a, b] = cabecaSeta({ x: 0, y: 0 }, { x: 100, y: 0 }, 10);
    expect(a.x).toBeLessThan(100);
    expect(b.x).toBeLessThan(100);
    expect(Math.sign(a.y)).toBe(-Math.sign(b.y));
  });
});
