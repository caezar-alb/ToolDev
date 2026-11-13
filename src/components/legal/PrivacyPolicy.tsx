import React from 'react';

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="space-y-2">
    <h2 className="text-base font-bold text-white">{title}</h2>
    <div className="space-y-2 text-sm leading-7 text-neutral-300">{children}</div>
  </section>
);

export const PrivacyPolicy: React.FC = () => (
  <article className="mx-auto max-w-4xl space-y-8 rounded-2xl border border-white/10 bg-[#151815] p-5 sm:p-8">
    <header className="space-y-2 border-b border-white/10 pb-6">
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#00e676]">ForgeDevWorks · Privacidade</p>
      <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">Política de Privacidade e Termos de Uso</h1>
      <p className="text-xs text-neutral-500">Última atualização: 13 de novembro de 2026 · Versão 2026-11-13</p>
      <p className="text-sm leading-7 text-neutral-300">
        Este documento explica como o ForgeDevWorks trata informações quando você visita o site,
        usa ferramentas locais, cria uma conta ou escolhe recursos de inteligência artificial.
        Você pode utilizar as ferramentas locais sem criar uma conta.
      </p>
    </header>

    <Section title="1. Quem é responsável pelo tratamento">
      <p>
        O serviço é apresentado sob o nome ForgeDevWorks. Para assuntos de privacidade, solicitações
        de titulares ou dúvidas sobre este documento, utilize o canal
        <a className="mx-1 text-[#00e676] underline" href="mailto:privacidade@forgedevworks.com">privacidade@forgedevworks.com</a>.
        O responsável pela operação deve manter esse endereço ativo e monitorado. A identificação
        do controlador e o canal efetivo de atendimento devem ser confirmados antes da divulgação pública.
      </p>
    </Section>

    <Section title="2. Informações que podemos tratar">
      <p><strong className="text-white">Sem login:</strong> dados técnicos de acesso e segurança recebidos pela hospedagem e serviços de infraestrutura, como endereço IP, horário, navegador e informações de requisição; um cookie técnico HTTP-only chamado forge_device pode guardar um identificador aleatório para consultar e limitar o uso de ferramentas, inclusive para prevenir abuso. Nas consultas autenticadas, o identificador interno da conta é usado para a cota. O identificador usado para a cota é transformado por SHA-256 antes de ser registrado no D1; o banco guarda a ferramenta, a quantidade de usos e o início da janela de 24 horas, não o valor original do identificador. A preferência visual do site pode ser guardada no armazenamento local do navegador.</p>
      <p><strong className="text-white">Com conta:</strong> UID do Firebase, e-mail, nome de exibição, foto de perfil, provedor de autenticação, estado de confirmação do e-mail, dados necessários para manter a sessão e registro da versão e data em que os Termos/Política foram aceitos.</p>
      <p><strong className="text-white">Kanban e tarefas:</strong> nomes de quadros, títulos e descrições de tarefas, status, prioridades, identificadores e dados dos participantes que você adiciona ou compartilha. Quadros compartilhados ficam acessíveis aos membros autorizados conforme as permissões do quadro.</p>
      <p><strong className="text-white">Uso de IA:</strong> quando você inicia uma operação de IA, o conteúdo necessário para executá-la é enviado à infraestrutura do ForgeDevWorks e ao provedor de IA. Isso pode incluir a imagem de referência, instruções, código enviado para refinamento, mensagens de erro, logs e contexto escrito por você. Os endpoints de IA exigem sessão Firebase válida e e-mail confirmado.</p>
    </Section>

    <Section title="3. Processamento local e envio para serviços externos">
      <p>
        Removedor de fundo, conversor, gerador de QR Code, formatador JSON, Base64, organização
        básica de assets e Humanizador de Textos são processados no navegador. O Humanizador
        aplica regras determinísticas de revisão local e não envia o texto informado a uma API. No removedor de fundo, o navegador baixa
        os arquivos do modelo de IA necessários para executar o processamento local; a imagem
        original não é enviada ao servidor do ForgeDevWorks por essa operação.
      </p>
      <p>
        As funções de IA são diferentes e só enviam dados quando você solicita a operação:
        o Gerador de Interfaces envia a imagem, o prompt e, no refinamento, o código atual;
        o Explicador de Erros envia a mensagem de erro e o contexto; o reconhecimento visual
        do Organizador de Assets envia as imagens selecionadas para classificação.
      </p>
      <p>
        Essas solicitações são encaminhadas à Groq para inferência. Segundo a documentação do
        GroqCloud consultada em 8 de novembro de 2026, os dados de entrada e saída de inferência
        não são retidos por padrão; em situações de confiabilidade, diagnóstico ou investigação
        de abuso, podem ser registrados temporariamente por até 30 dias, salvo obrigação legal
        de retenção maior. Os dados retidos pelo provedor ficam em infraestrutura nos Estados
        Unidos. Consulte
        <a className="ml-1 text-[#00e676] underline" href="https://console.groq.com/docs/your-data" target="_blank" rel="noreferrer">os controles de dados da Groq</a>
        e a <a className="text-[#00e676] underline" href="https://groq.com/privacy-policy" target="_blank" rel="noreferrer">Política de Privacidade da Groq</a>.
      </p>
      <p>
        Não envie senhas, chaves privadas, tokens, dados pessoais de terceiros ou código
        confidencial sem autorização. Revise e remova informações sensíveis antes de usar
        recursos de IA.
      </p>
    </Section>

    <Section title="4. Serviços que participam da operação">
      <ul className="list-disc space-y-1 pl-5">
        <li><strong className="text-white">Google Firebase / Google:</strong> autenticação e armazenamento de perfis, quadros e tarefas.</li>
        <li><strong className="text-white">Cloudflare:</strong> hospedagem/execução de rotas de servidor e banco D1 para controle de uso. As cotas utilizam identificadores transformados por SHA-256.</li>
        <li><strong className="text-white">Groq:</strong> processamento das solicitações de IA iniciadas pelo usuário.</li>
        <li><strong className="text-white">Hugging Face:</strong> entrega de arquivos de modelo usados pelo processamento local do removedor de fundo.</li>
        <li><strong className="text-white">Google Fonts:</strong> entrega das fontes tipográficas carregadas pelo site; a conexão pode transmitir dados técnicos, como IP e informações do navegador.</li>
      </ul>
      <p>
        Esses fornecedores podem processar dados em infraestrutura localizada fora do Brasil,
        de acordo com seus próprios termos e controles. O tratamento por terceiros é limitado
        ao que for necessário para fornecer os recursos utilizados.
      </p>
    </Section>

    <Section title="5. Finalidades e bases de tratamento">
      <p>
        Usamos as informações para fornecer as ferramentas e a conta solicitada, sincronizar
        quadros e tarefas, autenticar usuários, aplicar limites gratuitos de IA, prevenir abuso,
        proteger o serviço, corrigir falhas e cumprir obrigações legais. A base legal aplicável
        depende da finalidade e pode incluir execução de contrato/procedimentos preliminares,
        cumprimento de obrigação legal, exercício regular de direitos e legítimo interesse
        com avaliação dos direitos do titular. Quando a finalidade exigir consentimento,
        ele será solicitado separadamente e poderá ser retirado.
      </p>
    </Section>

    <Section title="6. Cookies e armazenamento no navegador">
      <p>
        O site pode usar armazenamento local para preferências e cookies técnicos necessários
        para recursos como segurança e limitação de uso. O cookie técnico de quota não é usado
        para personalizar publicidade.
      </p>
      <p>
        <strong className="text-white">Publicidade:</strong> no momento desta atualização,
        o ForgeDevWorks não carrega tags do Google AdSense, pixels publicitários ou ferramentas
        de analytics de terceiros. Se publicidade ou analytics forem adicionados, esta política
        será atualizada antes da ativação. As escolhas aplicáveis serão apresentadas em um
        controle separado, com opção de recusar tecnologias não necessárias; a recusa não
        deverá impedir o uso das ferramentas locais. Para visitantes do Espaço Econômico
        Europeu, Reino Unido ou Suíça, anúncios personalizados do Google exigem uma CMP
        certificada pelo Google e integrada ao TCF.
      </p>
    </Section>

    <Section title="7. Compartilhamento e venda de dados">
      <p>
        Não vendemos dados pessoais. Compartilhamos dados apenas com os
        fornecedores descritos nesta política, com pessoas que você autoriza a participar
        de quadros compartilhados, ou quando necessário para cumprir a lei, proteger direitos
        e investigar abuso ou incidentes de segurança.
      </p>
    </Section>

    <Section title="8. Retenção, segurança e exclusão">
      <p>
        Os dados de conta, quadros e tarefas permanecem enquanto forem necessários para manter
        o serviço e a conta, ou até recebermos uma solicitação válida de exclusão, ressalvadas
        as hipóteses de conservação previstas em lei. Os contadores de uso no D1 registram a
        quantidade por ferramenta e uma janela de 24 horas; linhas expiradas podem permanecer
        no banco até serem atualizadas ou removidas pela manutenção operacional. Registros
        técnicos de hospedagem podem seguir os prazos dos respectivos fornecedores. Não
        guardamos no banco de produto o conteúdo de imagens usado por ferramentas locais;
        conteúdo enviado à IA é tratado pelo provedor conforme os termos indicados acima.
      </p>
      <p>
        Adotamos controles de acesso, autenticação, regras de banco e cotas no servidor.
        Nenhuma transmissão ou armazenamento na internet é completamente isento de risco.
        Para solicitar acesso, correção ou exclusão de dados associados à sua conta, escreva
        ao canal de privacidade, informando dados suficientes para localizar a conta sem
        enviar sua senha ou tokens.
      </p>
    </Section>

    <Section title="9. Seus direitos">
      <p>
        Nos termos da LGPD, você pode solicitar confirmação do tratamento, acesso, correção,
        anonimização, bloqueio ou eliminação quando cabível, informações sobre compartilhamentos,
        portabilidade quando aplicável, revogação de consentimento e revisão de decisões
        automatizadas nos casos previstos em lei. O atendimento será realizado pelo canal
        de privacidade acima, observados os requisitos de confirmação de identidade e os
        prazos legais.
      </p>
    </Section>

    <Section title="10. Crianças e adolescentes">
      <p>
        O serviço é voltado a ferramentas de desenvolvimento. Não solicitamos deliberadamente
        dados de crianças para fins incompatíveis com a legislação. Se você for responsável
        por uma criança ou adolescente e acreditar que informações foram fornecidas de forma
        inadequada, entre em contato pelo canal de privacidade.
      </p>
    </Section>

    <Section title="11. Alterações desta política">
      <p>
        Esta política pode ser atualizada para refletir novas funções, fornecedores, anúncios
        ou exigências legais. Quando a alteração exigir novo aceite, o site solicitará a
        confirmação ao usuário autenticado. A versão e a data de aceite ficam registradas
        no perfil da conta.
      </p>
    </Section>

    <Section title="12. Termos de uso">
      <p>
        Você pode usar o ForgeDevWorks para fins pessoais ou profissionais de acordo com a lei.
        Não use o serviço para tentar acessar contas, quadros ou dados de terceiros sem
        autorização, distribuir código malicioso, violar direitos, sobrecarregar APIs ou
        contornar os limites técnicos.
      </p>
      <p>
        Os resultados de IA são sugestões automatizadas e podem conter erros, vulnerabilidades,
        código incompleto ou conteúdo inadequado. Revise, teste e valide todo resultado antes
        de utilizá-lo em produção. Você é responsável por possuir direitos e autorização para
        enviar arquivos, imagens, logs e código.
      </p>
      <p>
        As ferramentas são oferecidas gratuitamente no estado em que se encontram. Limites,
        disponibilidade e recursos podem mudar para manter a segurança, os custos e a
        sustentabilidade do serviço. Nenhum resultado gerado substitui uma revisão técnica
        profissional.
      </p>
    </Section>

    <footer className="border-t border-white/10 pt-5 text-xs leading-6 text-neutral-500">
      Este documento é uma comunicação de privacidade e regras de uso do produto, não um
      parecer jurídico. O responsável pelo ForgeDevWorks deve confirmar o canal de contato,
      a configuração real dos fornecedores e as práticas de retenção antes da publicação.
    </footer>
  </article>
);
