/**
 * Primeiros passos — o roteiro de implantação de uma empresa no Atlas Control.
 * Cada passo se marca sozinho a partir dos dados (progresso_implantacao no banco).
 */
import { isModuleEnabled } from "@/lib/company-modules";

export type ProgressoImplantacao = {
  unidades: number;
  equipamentos: number;
  pessoas: number;
  planos: number;
  qr_em: string | null;
  links_em: string | null;
  oculto_em: string | null;
};

export type ChavePasso = "unidades" | "equipamentos" | "equipe" | "qr" | "preventiva" | "links";

export type Passo = {
  chave: ChavePasso;
  titulo: string;
  descricao: string;
  /** Mostra o que já existe, quando ajuda ("12 cadastradas") */
  detalhe: string | null;
  feito: boolean;
  botao: string;
  /** Tela para onde o botão leva; sem rota = abre a janela dos links */
  rota: string | null;
};

const plural = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

export function montarPassos(p: ProgressoImplantacao, modulos: string[] | null | undefined): Passo[] {
  const cadastros = isModuleEnabled(modulos, "cadastros");
  const os = isModuleEnabled(modulos, "os");
  const passos: Passo[] = [];
  if (cadastros) {
    passos.push(
      {
        chave: "unidades", titulo: "Cadastrar as unidades",
        descricao: "Os prédios, blocos ou lojas onde a manutenção acontece.",
        detalhe: p.unidades ? plural(p.unidades, "cadastrada", "cadastradas") : null,
        feito: p.unidades > 0, botao: "Cadastrar", rota: "/blocos",
      },
      {
        chave: "equipamentos", titulo: "Cadastrar os equipamentos",
        descricao: "Dá para importar todos de uma vez por planilha.",
        detalhe: p.equipamentos ? plural(p.equipamentos, "cadastrado", "cadastrados") : null,
        feito: p.equipamentos > 0, botao: "Importar", rota: "/ativos",
      },
      {
        chave: "equipe", titulo: "Convidar a equipe",
        descricao: "Técnicos, gestores e fiscais, cada um com o seu perfil de acesso.",
        detalhe: p.pessoas > 1 ? plural(p.pessoas, "pessoa", "pessoas") : null,
        feito: p.pessoas > 1, botao: "Convidar", rota: "/controle-acesso",
      },
      {
        chave: "qr", titulo: "Imprimir os QR Codes",
        descricao: "Cole a etiqueta em cada equipamento: quem ler abre um chamado na hora.",
        detalhe: null, feito: !!p.qr_em, botao: "Imprimir", rota: "/ativos/etiquetas",
      },
    );
  }
  if (os) {
    passos.push(
      {
        chave: "preventiva", titulo: "Criar o primeiro plano de preventiva",
        descricao: "As ordens preventivas passam a sair sozinhas, na frequência escolhida.",
        detalhe: p.planos ? plural(p.planos, "plano", "planos") : null,
        feito: p.planos > 0, botao: "Criar", rota: "/preventivas",
      },
      {
        chave: "links", titulo: "Divulgar como abrir chamado",
        descricao: "Mande para quem usa o prédio o endereço do portal de chamados (e o de pedir orçamento, se usar).",
        detalhe: null, feito: !!p.links_em, botao: "Ver os links", rota: null,
      },
    );
  }
  return passos;
}

export function resumoPassos(passos: Passo[]) {
  const feitos = passos.filter((x) => x.feito).length;
  return { feitos, total: passos.length, completo: passos.length > 0 && feitos === passos.length };
}
