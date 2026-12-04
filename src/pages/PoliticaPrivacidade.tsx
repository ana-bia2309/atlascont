import { LegalPage, LEGAL_INFO, type SecaoLegal } from "@/components/LegalPage";

const I = LEGAL_INFO;

const secoes: SecaoLegal[] = [
  {
    id: "quem-somos",
    titulo: "Quem somos e como esta Política se aplica",
    conteudo: (
      <>
        <p>
          O Atlas Control é uma plataforma de gestão de manutenção predial oferecida por{" "}
          <strong>{I.responsavel}</strong>, sob a marca <strong>{I.marca}</strong>. Esta Política explica quais
          dados pessoais tratamos, para quê, com quem compartilhamos e como você exerce seus direitos, conforme a Lei
          Geral de Proteção de Dados (Lei nº 13.709/2018, LGPD).
        </p>
        <p>O tratamento acontece em dois papéis diferentes:</p>
        <ul>
          <li>
            <strong>Como controladores:</strong> para os dados de conta dos Usuários (nome, e-mail, login) e os
            registros técnicos de uso, que tratamos para oferecer e proteger a plataforma.
          </li>
          <li>
            <strong>Como operadores:</strong> para os dados que cada empresa cliente cadastra no Atlas Control
            (ordens de serviço, fotos, assinaturas, contatos de responsáveis etc.). Nesse caso, a empresa cliente é
            a controladora e decide como esses dados são usados. Nós os tratamos seguindo as instruções dela.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "dados",
    titulo: "Quais dados tratamos",
    conteudo: (
      <ul>
        <li><strong>Cadastro de Usuários:</strong> nome, e-mail, CPF (quando informado pela empresa), empresa, cargo ou perfil de acesso.</li>
        <li><strong>Dados de uso da plataforma:</strong> ordens de serviço e preventivas, comentários, fotos e anexos, assinaturas digitais, avaliações de serviço, empréstimos de ferramentas, pedidos de compra e boletos (que podem conter CPF ou CNPJ).</li>
        <li><strong>Contatos cadastrados pela empresa:</strong> nome, telefone, celular e endereço de responsáveis por unidades, de solicitantes de chamados e de fornecedores.</li>
        <li><strong>Registros técnicos:</strong> data e hora de acesso, histórico de atividades na plataforma (quem fez o quê e quando), endereço IP e informações do navegador registradas pelos provedores de infraestrutura.</li>
        <li><strong>Armazenamento no navegador:</strong> usamos o armazenamento local do navegador para manter você conectado e lembrar preferências, como o tema claro ou escuro. Não usamos cookies de publicidade nem ferramentas de rastreamento de terceiros.</li>
      </ul>
    ),
  },
  {
    id: "finalidades",
    titulo: "Para que usamos e com qual base legal",
    conteudo: (
      <ul>
        <li><strong>Prestar o serviço contratado</strong> (criar contas, permitir login, registrar e exibir as informações da empresa, gerar relatórios e documentos): execução de contrato (art. 7º, V, da LGPD).</li>
        <li><strong>Enviar e-mails do sistema</strong> (convites, redefinição de senha, confirmação de e-mail): execução de contrato.</li>
        <li><strong>Segurança e prevenção de fraudes</strong> (controle de acesso, registros de atividade, investigação de uso indevido): legítimo interesse (art. 7º, IX).</li>
        <li><strong>Cumprir obrigações legais ou atender autoridades</strong>: cumprimento de obrigação legal ou regulatória (art. 7º, II).</li>
        <li><strong>Suporte e comunicação</strong> sobre a conta e o serviço: execução de contrato e legítimo interesse.</li>
      </ul>
    ),
  },
  {
    id: "compartilhamento",
    titulo: "Com quem compartilhamos",
    conteudo: (
      <>
        <p>Não vendemos dados pessoais. Compartilhamos apenas o necessário com fornecedores que viabilizam a plataforma:</p>
        <ul>
          <li><strong>Supabase:</strong> banco de dados, autenticação, armazenamento de arquivos e envio de e-mails do sistema.</li>
          <li><strong>Vercel:</strong> hospedagem do site do Atlas Control.</li>
          <li><strong>Anthropic:</strong> processa as perguntas e os dados enviados ao assistente IA Atlas para gerar as respostas, somente quando esse recurso é usado.</li>
          <li><strong>Open-Meteo:</strong> consulta de informações de clima a partir de uma localização geográfica fixa, sem envio de dados pessoais.</li>
        </ul>
        <p>
          Também podemos compartilhar dados quando exigido por lei, ordem judicial ou autoridade competente, ou para
          defender direitos em processos.
        </p>
      </>
    ),
  },
  {
    id: "transferencia",
    titulo: "Transferência internacional",
    conteudo: (
      <p>
        Os servidores dos fornecedores acima ficam fora do Brasil, principalmente nos Estados Unidos. Essas
        transferências são feitas para executar o contrato com a empresa cliente e com fornecedores que adotam
        medidas de segurança e compromissos contratuais de proteção de dados, nos termos do art. 33 da LGPD.
      </p>
    ),
  },
  {
    id: "retencao",
    titulo: "Por quanto tempo guardamos",
    conteudo: (
      <ul>
        <li>Os dados de conta e os dados cadastrados pela empresa ficam guardados enquanto o contrato com a empresa cliente estiver ativo.</li>
        <li>Após o encerramento, a empresa pode solicitar a exportação em até 30 dias. Depois disso, os dados são excluídos.</li>
        <li>Podemos manter por mais tempo apenas o que for necessário para cumprir obrigação legal ou para exercer direitos em processos, pelo prazo exigido.</li>
        <li>Quando o acesso de um Usuário é retirado pela empresa, os registros que ele fez (como ordens de serviço) continuam na conta da empresa, que é a controladora desses dados.</li>
      </ul>
    ),
  },
  {
    id: "seguranca",
    titulo: "Como protegemos os dados",
    conteudo: (
      <ul>
        <li>Conexão criptografada (HTTPS) entre o navegador e a plataforma.</li>
        <li>Separação entre empresas: cada Usuário só acessa os dados da própria empresa, com regras aplicadas diretamente no banco de dados.</li>
        <li>Perfis de permissão definidos pelo Administrador de cada empresa.</li>
        <li>Senhas guardadas de forma protegida pelo provedor de autenticação; nós não temos acesso a elas.</li>
        <li>Registro das atividades realizadas na plataforma.</li>
      </ul>
    ),
  },
  {
    id: "direitos",
    titulo: "Seus direitos",
    conteudo: (
      <>
        <p>Nos termos do art. 18 da LGPD, você pode pedir:</p>
        <ul>
          <li>confirmação de que tratamos seus dados e acesso a eles;</li>
          <li>correção de dados incompletos, inexatos ou desatualizados;</li>
          <li>anonimização, bloqueio ou eliminação de dados desnecessários, excessivos ou tratados em desacordo com a lei;</li>
          <li>portabilidade dos dados;</li>
          <li>informação sobre com quem compartilhamos seus dados;</li>
          <li>revogação de consentimento, quando o tratamento se basear nele, e oposição a tratamentos que considere irregulares.</li>
        </ul>
        <p>
          Para exercer esses direitos, escreva para <a href={`mailto:${I.email}`}>{I.email}</a>. Se o pedido for
          sobre dados cadastrados por uma empresa cliente, também é possível falar diretamente com ela. Nesse caso,
          encaminharemos o pedido à empresa, que é a controladora. Responderemos no prazo previsto em lei.
        </p>
        <p>
          Você também pode apresentar reclamação à Autoridade Nacional de Proteção de Dados (ANPD).
        </p>
      </>
    ),
  },
  {
    id: "encarregado",
    titulo: "Encarregado pelo tratamento de dados",
    conteudo: (
      <p>
        A pessoa encarregada de atender titulares e a ANPD é <strong>{I.responsavel}</strong>, pelo e-mail{" "}
        <a href={`mailto:${I.email}`}>{I.email}</a>.
      </p>
    ),
  },
  {
    id: "menores",
    titulo: "Crianças e adolescentes",
    conteudo: (
      <p>
        O Atlas Control é uma ferramenta profissional destinada a maiores de 18 anos e não deve ser usado para
        cadastrar dados de crianças ou adolescentes, salvo quando estritamente necessário e com base legal
        adequada, sob responsabilidade da empresa cliente.
      </p>
    ),
  },
  {
    id: "alteracoes",
    titulo: "Alterações desta Política",
    conteudo: (
      <p>
        Esta Política pode ser atualizada. A data da última atualização fica no topo da página e mudanças
        relevantes serão comunicadas pela plataforma ou por e-mail. Veja também os{" "}
        <a href="/termos">Termos de Uso</a>.
      </p>
    ),
  },
];

export default function PoliticaPrivacidade() {
  return (
    <LegalPage
      titulo="Política de Privacidade"
      resumo={
        <p>
          <strong>Em resumo:</strong> usamos seus dados para fazer o Atlas Control funcionar e mantê-lo seguro.
          Cada empresa vê só os próprios dados, não vendemos informações e não usamos rastreamento de publicidade.
          Os dados ficam em servidores de fornecedores como Supabase e Vercel. Para acessar, corrigir ou excluir seus
          dados, escreva para <a className="text-primary underline" href={`mailto:${I.email}`}>{I.email}</a>.
        </p>
      }
      secoes={secoes}
      outro={{ rota: "/termos", rotulo: "Ler os Termos de Uso" }}
    />
  );
}
