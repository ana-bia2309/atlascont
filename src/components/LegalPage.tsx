import * as React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "@/lib/icons";

/**
 * Molde das páginas públicas de Termos de Uso e Política de Privacidade.
 * Leitura confortável: coluna de até ~70 caracteres, índice no topo e
 * links entre os dois documentos.
 */

export const LEGAL_INFO = {
  responsavel: "Ana Beatriz França Barros",
  marca: "AMRSystems",
  email: "amrsystems.atlas@gmail.com",
  foro: "Brasília/DF",
  atualizado: "4 de dezembro de 2026",
};

export type SecaoLegal = { id: string; titulo: string; conteudo: React.ReactNode };

type Props = {
  titulo: string;
  resumo: React.ReactNode;
  secoes: SecaoLegal[];
  outro: { rota: string; rotulo: string };
};

export function LegalPage({ titulo, resumo, secoes, outro }: Props) {
  React.useEffect(() => {
    document.title = `${titulo} · Atlas Control`;
    window.scrollTo(0, 0);
  }, [titulo]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link to="/login" className="flex items-center gap-2.5">
            <img src="/icons/icon-128.png" alt="" className="h-8 w-8 object-contain" />
            <span className="text-[15px] font-bold tracking-tight text-primary">Atlas Control</span>
          </Link>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Voltar
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{titulo}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Última atualização: {LEGAL_INFO.atualizado}</p>

        <div className="mt-6 rounded-lg border bg-card p-5 text-[15px] leading-relaxed">{resumo}</div>

        <nav aria-label="Índice" className="mt-8">
          <p className="mb-2 text-sm font-semibold">Neste documento</p>
          <ol className="grid gap-1 text-sm sm:grid-cols-2">
            {secoes.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="text-muted-foreground hover:text-primary hover:underline">
                  {i + 1}. {s.titulo}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-10 space-y-10">
          {secoes.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-6">
              <h2 className="text-xl font-semibold tracking-tight">
                {i + 1}. {s.titulo}
              </h2>
              <div className="legal-texto mt-3 space-y-3 text-[15px] leading-relaxed text-foreground/90 [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:space-y-1.5 [&_a]:text-primary [&_a]:underline">
                {s.conteudo}
              </div>
            </section>
          ))}
        </div>

        <footer className="mt-14 flex flex-wrap items-center justify-between gap-3 border-t pt-6 text-sm text-muted-foreground">
          <span>
            Atlas Control · {LEGAL_INFO.marca} · <a className="hover:underline" href={`mailto:${LEGAL_INFO.email}`}>{LEGAL_INFO.email}</a>
          </span>
          <Link to={outro.rota} className="font-medium text-primary hover:underline">
            {outro.rotulo}
          </Link>
        </footer>
      </main>
    </div>
  );
}
