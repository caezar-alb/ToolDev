# Firestore do TemperDevWorks no Google AI Studio

## Configuração que o aplicativo usa

O frontend lê \`firebase-applet-config.json\` e conecta explicitamente ao banco:

- Projeto Firebase: \`forgedevworks-192f8\`
- ID do banco: \`ai-studio-tooldevferrament-9e61d051-49ae-4375-87b8-e8c0459527ce\`

Esse é um banco nomeado do Firebase/Google AI Studio. Não publique as regras somente em \`(default)\`: o aplicativo não consulta o banco padrão.

O arquivo \`firebase.json\` deste repositório associa \`firestore.rules\` e \`firestore.indexes.json\` ao ID acima.

## Como publicar as regras no mesmo banco

No terminal do projeto (no Google AI Studio Build Mode ou em um terminal local autenticado com acesso ao projeto), execute:

\`\`\`bash
npx -y firebase-tools@latest deploy --only firestore:ai-studio-tooldevferrament-9e61d051-49ae-4375-87b8-e8c0459527ce --project forgedevworks-192f8
\`\`\`

O script equivalente é:

\`\`\`bash
npm run deploy:firestore-rules
\`\`\`

Se a CLI solicitar autenticação, autentique uma conta Google que tenha permissão de administrar as regras desse projeto Firebase. A implantação substitui as regras existentes desse banco pelo conteúdo versionado em \`firestore.rules\`; revise o arquivo antes de publicar.

Para confirmar a integração no Google AI Studio, abra **Settings → Integrations → Firebase Firestore & Auth** e confira se o projeto e o ID do banco coincidem com os valores acima. A documentação do Google AI Studio informa que esses detalhes da integração podem ser consultados nessa tela.

## Diagnóstico de salvamento

O Kanban agora:
- mantém o texto do cartão no campo quando a gravação falha;
- só esvazia o campo depois que \`updateDoc\` confirma a gravação;
- mostra erros de permissão com orientação sobre as regras do banco;
- só marca a operação como sincronizada depois de sucesso no Firestore;
- usa o mesmo documento \`kanbanBoards/{boardId}\` para cartões To-do, Em andamento e Concluídos.

Se aparecer "O Firestore recusou a gravação", publique as regras no banco nomeado acima e recarregue o app. Verifique também se a aba Firebase do AI Studio aponta para o mesmo projeto.

## Links de compartilhamento e ambiente de teste

Os convites são gerados com \`window.location.origin\`. Portanto, quando o aplicativo está aberto no preview do Google AI Studio, o link usa a origem desse preview. O código não força o domínio do Cloudflare Workers/Pages. Depois que o app estiver publicado pelo Google AI Studio, gere um link novo na versão publicada para que os convidados recebam o endereço estável.
