import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "fs";
import { join, relative } from "path";

// "Sair" desconecta só o aparelho em uso. Desconectar de todos os aparelhos
// é uma ação separada, que só existe em Segurança da conta.
const RAIZ = join(__dirname, "..");

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return nome === "test" ? [] : arquivos(caminho);
    return /\.(ts|tsx)$/.test(nome) ? [caminho] : [];
  });
}

describe("saída da conta", () => {
  const chamadas = arquivos(RAIZ).flatMap((arquivo) => {
    const texto = readFileSync(arquivo, "utf8");
    return [...texto.matchAll(/\.signOut\(([^)]*)\)/g)].map((m) => ({ arquivo: relative(RAIZ, arquivo), args: m[1].trim() }));
  });

  it("encontra as saídas do sistema", () => {
    expect(chamadas.length).toBeGreaterThan(3);
  });

  it("toda saída diz se é só deste aparelho ou de todos", () => {
    const semEscopo = chamadas.filter((c) => !/scope:\s*"(local|global)"/.test(c.args));
    expect(semEscopo).toEqual([]);
  });

  it("só a tela Segurança da conta desconecta de todos os aparelhos", () => {
    const gerais = chamadas.filter((c) => /scope:\s*"global"/.test(c.args)).map((c) => c.arquivo);
    expect(gerais).toEqual(["pages/Seguranca.tsx"]);
  });
});
