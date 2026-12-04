import { LegalPage, LEGAL_INFO, type SecaoLegal } from "@/components/LegalPage";

const I = LEGAL_INFO;

const secoes: SecaoLegal[] = [
  {
    id: "quem-somos",
    titulo: "Quem oferece o Atlas Control",
    conteudo: (
      <>
        <p>
          O Atlas Control é uma plataforma on-line de gestão de manutenção predial (ordens de serviço, preventivas,
          equipamentos, estoque, compras, relatórios e recursos relacionados), oferecida por{" "}
          <strong>{I.responsavel}</strong>, sob a marca <strong>{I.marca}</strong>, doravante "nós".
        </p>
        <p>
          Contato: <a href={`mailto:${I.email}`}>{I.email}</a>.
        </p>
      </>
    ),
  },
  {
    id: "aceite",
    titulo: "Aceite destes Termos",
    conteudo: (
      <>
        <p>
          Ao acessar ou usar o Atlas Control, você declara que leu e concorda com estes Termos de Uso e com a{" "}
          <a href="/privacidade">Política de Privacidade</a>. Se não concordar, não utilize a plataforma.
        </p>
        <p>
          Quando você usa o Atlas Control em nome de uma empresa, declara ter autorização para aceitar estes Termos
          em nome dela.
        </p>
      </>
    ),
  },
  {
    id: "definicoes",
    titulo: "Definições",
    conteudo: (
      <ul>
        <li><strong>Cliente:</strong> a empresa ou organização que contrata o Atlas Control.</li>
        <li><strong>Usuário:</strong> a pessoa com acesso à plataforma, cadastrada ou convidada pelo Cliente.</li>
        <li><strong>Administrador:</strong> o Usuário do Cliente que gerencia acessos, perfis e configurações da empresa.</li>
        <li><strong>Dados do Cliente:</strong> as informações que o Cliente e seus Usuários cadastram na plataforma, como ordens de serviço, equipamentos, fotos, documentos e assinaturas.</li>
      </ul>
    ),
  },
  {
    id: "contas",
    titulo: "Contas e acesso",
    conteudo: (
      <ul>
        <li>O acesso é pessoal e intransferível. Cada Usuário recebe login próprio, criado ou convidado pelo Administrador do Cliente.</li>
        <li>O Usuário é responsável por manter sua senha em sigilo e por toda atividade feita com seu login. Em caso de suspeita de uso indevido, avise o Administrador e entre em contato conosco.</li>
        <li>O Cliente é responsável por conceder, revisar e retirar os acessos dos seus Usuários, inclusive quando alguém deixa a empresa.</li>
        <li>As informações de cadastro devem ser verdadeiras e mantidas atualizadas.</li>
      </ul>
    ),
  },
  {
    id: "planos",
    titulo: "Planos, módulos e pagamento",
    conteudo: (
      <>
        <p>
          As funcionalidades disponíveis para cada Cliente dependem do plano e dos módulos contratados. Valores,
          forma de pagamento, prazo e reajustes são definidos na proposta comercial ou no contrato firmado com o
          Cliente, que prevalecem sobre estes Termos naquilo que forem específicos.
        </p>
        <p>
          Podemos incluir, alterar ou descontinuar funcionalidades para melhorar a plataforma. Mudanças que reduzam
          de forma relevante o que foi contratado serão comunicadas ao Cliente com antecedência razoável.
        </p>
      </>
    ),
  },
  {
    id: "uso",
    titulo: "Uso permitido e proibido",
    conteudo: (
      <>
        <p>O Atlas Control deve ser usado apenas para as atividades de gestão do Cliente. Não é permitido:</p>
        <ul>
          <li>tentar acessar dados de outras empresas ou áreas para as quais não tem permissão;</li>
          <li>burlar, testar ou desativar mecanismos de segurança sem autorização prévia por escrito;</li>
          <li>copiar, revender, sublicenciar ou fazer engenharia reversa da plataforma;</li>
          <li>enviar conteúdo ilegal, ofensivo, que viole direitos de terceiros ou que contenha programas maliciosos;</li>
          <li>sobrecarregar a plataforma de forma intencional ou usar robôs para extrair dados em massa.</li>
        </ul>
        <p>O descumprimento pode levar à suspensão do acesso, sem prejuízo de outras medidas cabíveis.</p>
      </>
    ),
  },
  {
    id: "dados-cliente",
    titulo: "Dados do Cliente",
    conteudo: (
      <>
        <p>
          Os Dados do Cliente pertencem ao Cliente. Nós os tratamos somente para prestar o serviço, manter a
          plataforma funcionando com segurança e cumprir obrigações legais, conforme a{" "}
          <a href="/privacidade">Política de Privacidade</a>.
        </p>
        <p>
          O Cliente é responsável pela legalidade e exatidão do que cadastra, inclusive por ter base legal para
          incluir dados pessoais de terceiros (como funcionários, prestadores e responsáveis por unidades).
        </p>
        <p>
          Os dados de cada Cliente ficam separados dos demais: um Usuário só enxerga as informações da própria
          empresa, conforme as permissões definidas pelo Administrador.
        </p>
      </>
    ),
  },
  {
    id: "ia",
    titulo: "Recursos de inteligência artificial",
    conteudo: (
      <>
        <p>
          Alguns recursos, como o assistente IA Atlas, usam inteligência artificial para responder perguntas e
          gerar análises. As respostas são geradas automaticamente e podem conter erros ou imprecisões. Elas não
          substituem a avaliação de um profissional habilitado, e decisões técnicas, de segurança ou financeiras
          devem ser conferidas antes de serem tomadas.
        </p>
        <p>
          Para gerar as respostas, o conteúdo enviado ao assistente é processado por um fornecedor de inteligência
          artificial, conforme descrito na Política de Privacidade. Evite incluir no assistente dados pessoais que
          não sejam necessários.
        </p>
      </>
    ),
  },
  {
    id: "disponibilidade",
    titulo: "Disponibilidade e suporte",
    conteudo: (
      <>
        <p>
          Trabalhamos para manter o Atlas Control disponível e com bom desempenho, mas não garantimos funcionamento
          ininterrupto ou livre de falhas. A plataforma pode ficar indisponível por manutenção, atualizações,
          falhas de fornecedores de infraestrutura ou de internet, ou por motivos de força maior.
        </p>
        <p>
          O suporte é prestado pelo e-mail <a href={`mailto:${I.email}`}>{I.email}</a> ou pelo canal combinado com
          o Cliente, nas condições previstas na proposta ou contrato.
        </p>
      </>
    ),
  },
  {
    id: "propriedade",
    titulo: "Propriedade intelectual",
    conteudo: (
      <p>
        O software, a marca Atlas Control, o layout, os textos, os modelos de documentos e demais elementos da
        plataforma pertencem a {I.responsavel} ({I.marca}). O Cliente recebe apenas o direito de uso, não exclusivo
        e intransferível, durante o período contratado. Logotipos e conteúdos do próprio Cliente continuam sendo
        dele.
      </p>
    ),
  },
  {
    id: "responsabilidade",
    titulo: "Limitação de responsabilidade",
    conteudo: (
      <>
        <p>
          O Atlas Control é uma ferramenta de apoio à gestão. A execução dos serviços de manutenção, as decisões
          técnicas e o cumprimento de normas e obrigações legais do Cliente continuam sendo de responsabilidade do
          Cliente e dos profissionais que ele designar.
        </p>
        <p>
          Na extensão permitida pela lei, não respondemos por lucros cessantes ou danos indiretos, nem por danos
          causados por informações incorretas cadastradas pelo Cliente, pelo uso indevido de senhas ou por falhas de
          serviços de terceiros fora do nosso controle. Nada nestes Termos afasta direitos que a lei não permita
          limitar.
        </p>
      </>
    ),
  },
  {
    id: "encerramento",
    titulo: "Suspensão e encerramento",
    conteudo: (
      <>
        <p>
          O Cliente pode encerrar o uso conforme as condições da proposta ou contrato. Podemos suspender ou encerrar
          o acesso em caso de falta de pagamento, violação destes Termos ou exigência legal, com aviso prévio sempre
          que possível.
        </p>
        <p>
          Após o encerramento, o Cliente poderá solicitar a exportação dos seus dados em até 30 dias. Depois desse
          prazo, os Dados do Cliente são excluídos, exceto aqueles que precisemos guardar para cumprir obrigação
          legal ou para exercício de direitos.
        </p>
      </>
    ),
  },
  {
    id: "alteracoes",
    titulo: "Alterações destes Termos",
    conteudo: (
      <p>
        Podemos atualizar estes Termos para refletir mudanças na plataforma ou na legislação. A data da última
        atualização fica no topo desta página. Mudanças relevantes serão comunicadas aos Clientes pela plataforma
        ou por e-mail. O uso continuado após a atualização indica concordância com a nova versão.
      </p>
    ),
  },
  {
    id: "lei-foro",
    titulo: "Lei aplicável e foro",
    conteudo: (
      <p>
        Estes Termos são regidos pelas leis da República Federativa do Brasil. Fica eleito o foro de {I.foro} para
        resolver eventuais controvérsias, ressalvados os casos em que a lei determine outro foro.
      </p>
    ),
  },
];

export default function TermosUso() {
  return (
    <LegalPage
      titulo="Termos de Uso"
      resumo={
        <p>
          <strong>Em resumo:</strong> o Atlas Control é uma ferramenta de gestão de manutenção contratada por
          empresas. Cada empresa controla os próprios dados e os acessos da sua equipe. O login é pessoal, a
          plataforma deve ser usada só para a gestão da empresa e as condições comerciais ficam na proposta ou
          contrato. Dúvidas: <a className="text-primary underline" href={`mailto:${I.email}`}>{I.email}</a>.
        </p>
      }
      secoes={secoes}
      outro={{ rota: "/privacidade", rotulo: "Ler a Política de Privacidade" }}
    />
  );
}
