# E-mail personalizado de confirmação do Temperdev

O fluxo usa o Firebase Authentication para criar o link de verificação e o Resend para entregar o HTML personalizado. O navegador nunca recebe o link de ação nem as credenciais administrativas.

## Serviços e variáveis

Configure estes itens no projeto Cloudflare Pages, em **Settings → Variables and Secrets**. Cadastre os dois valores como **Secrets** nos ambientes Production e Preview que forem utilizados:

- `RESEND_API_KEY`: chave de API do Resend com permissão de envio.
- `FIREBASE_SERVICE_ACCOUNT_JSON`: conteúdo completo do JSON de uma chave de conta de serviço do projeto Firebase `forgedevworks-192f8`.

Não adicione valores reais ao repositório, a arquivos versionados ou ao frontend.

## 1. Verificar o domínio no Resend

1. Acesse https://resend.com/domains e adicione `temperdevworks.com`.
2. Copie os registros DNS exibidos pelo Resend.
3. Adicione-os no Cloudflare, em DNS → Records, exatamente como fornecidos. Se já existir um registro SPF TXT no domínio, incorpore o mecanismo informado pelo Resend ao registro existente em vez de criar um segundo SPF. Não remova registros MX nem outros registros de e-mail que já estejam em uso.
4. Aguarde o Resend mostrar o domínio como verificado.
5. Crie uma API key do tipo **Sending access**, restrita ao domínio `temperdevworks.com`, e salve-a como `RESEND_API_KEY`. Essa chave só precisa enviar mensagens; não use Full access.

O remetente utilizado pelo código é `Temperdev <noreply@temperdevworks.com>`. O domínio precisa estar verificado no Resend antes do envio em produção.

## 2. Criar a credencial administrativa do Firebase

1. Abra o Google Cloud Console no projeto `forgedevworks-192f8`.
2. Entre em IAM & Admin → Service Accounts e crie uma conta de serviço exclusiva para o envio de links de verificação.
3. Crie um papel personalizado de privilégio mínimo contendo somente a permissão `firebaseauth.users.sendEmail` e atribua-o a essa conta de serviço. A documentação do Google identifica essa permissão como necessária para gerar links de ação de e-mail.
4. Gere uma chave JSON para essa conta de serviço e guarde-a em local seguro.
5. Cadastre o conteúdo integral do JSON no Secret `FIREBASE_SERVICE_ACCOUNT_JSON` do Cloudflare Pages.

Essa conta de serviço é usada somente no backend para solicitar ao Firebase um link de verificação. Nunca exponha a chave JSON ao cliente ou ao Git.

## 3. Configurar e publicar

1. No Cloudflare Pages, abra o projeto que publica `temperdevworks.com`.
2. Em Settings → Variables and Secrets, cadastre os dois Secrets em Production.
3. Faça um novo deploy depois de salvar os Secrets.
4. Confirme que `temperdevworks.com` continua listado em Firebase Authentication → Settings → Authorized domains.

## 4. Testar o fluxo

1. Cadastre uma conta de teste com e-mail ainda não utilizado.
2. Confirme que a mensagem chega com o remetente `Temperdev <noreply@temperdevworks.com>`.
3. Verifique o layout em celular e desktop.
4. Clique no botão de confirmação e confira o retorno para `https://temperdevworks.com/?emailVerified=1`.
5. Volte ao site e confirme que o estado de autenticação reconhece `emailVerified = true`.
6. Teste também o reenvio e uma tentativa de login antes da confirmação.

Se os Secrets ainda não estiverem cadastrados ou se o domínio do Resend não estiver verificado, o endpoint informa que o envio não está configurado; ele não retorna sucesso falso.

## Segurança e comportamento

- O endpoint aceita apenas uma sessão Firebase válida e usa o e-mail retornado pelo próprio Firebase, não um endereço enviado pelo navegador.
- Contas já verificadas não recebem outro e-mail.
- A chave administrativa e a chave Resend permanecem em Secrets do Cloudflare.
- A validação de e-mail do Firebase e as regras atuais do Firestore permanecem como autoridade de acesso.
