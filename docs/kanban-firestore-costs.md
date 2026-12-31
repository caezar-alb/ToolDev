# TemperDevWorks Kanban — limites e custo do Firestore

## Limites iniciais do plano gratuito

- 5 quadros próprios por conta (limite da interface).
- 200 cartões por quadro (validado pelas regras do Firestore).
- 8 participantes por quadro, incluindo o proprietário (validado pelas regras).
- 1 link de convite ativo por quadro.
- Permissão do convite: editor ou somente leitura.
- Sem anexos ou upload de arquivos no quadro.

Os limites são conservadores para acompanhar o uso real antes de ampliá-los.

## Estrutura econômica

Cada quadro fica em um documento \`kanbanBoards/{boardId}\`. Seus cartões ficam em um mapa dentro desse documento e a lista de membros em outro mapa/campo do mesmo documento. Isso evita ler até 200 documentos de cartão ao abrir o quadro.

A lista de quadros faz uma consulta pontual ao entrar na ferramenta. Só o quadro selecionado mantém \`onSnapshot\` em tempo real; os outros não ficam com listeners abertos. Cada criação, edição, movimentação ou exclusão de cartão faz uma gravação no documento do quadro. Cada membro conectado ao quadro selecionado recebe a atualização.

Links são tokens aleatórios longos, exigem login e podem ser revogados. O projeto guarda um convite ativo por quadro, sem listeners permanentes para convites.

## Estimativa ilustrativa

Cenário hipotético:
- 250 quadros ativos no dia.
- 4 participantes conectados por quadro.
- 20 alterações de cartões por quadro no dia.
- Cada participante abre a lista uma vez e mantém o quadro ativo conectado.

Por quadro, aproximadamente:
- 4 leituras iniciais do listener.
- 80 leituras de atualização (20 alterações × 4 membros).
- 4 leituras da consulta da lista de quadros.
- 20 gravações (uma por alteração).

Total aproximado para 250 quadros:
- 22.000 leituras/dia.
- 5.000 gravações/dia.

Usando como referência os preços publicados para Firestore Standard nos EUA — US$ 0,03 por 100 mil leituras e US$ 0,09 por 100 mil gravações — e supondo que todas as operações sejam cobradas:
- Leituras: 22.000 × 0,03 / 100.000 = US$ 0,0066/dia.
- Gravações: 5.000 × 0,09 / 100.000 = US$ 0,0045/dia.
- Total indicativo: US$ 0,0111/dia ou aproximadamente US$ 0,33 em 30 dias.

Isso não inclui armazenamento, transferência de dados, leituras adicionais, índices, reconexões nem variações por região e moeda. É uma estimativa de dimensionamento, não uma garantia de fatura. Menos membros conectados reduzem as leituras em tempo real.

## Práticas para segurar o custo

1. Manter um único documento por quadro, com limite de 200 cartões.
2. Nunca abrir listener em todos os quadros ao mesmo tempo.
3. Não criar histórico/audit log por movimento enquanto o produto for pequeno.
4. Não habilitar anexos sem um orçamento separado para Cloud Storage e transferência.
5. Gravar ao confirmar a ação; não gravar cada tecla digitada.
6. Monitorar leituras, gravações, armazenamento e tráfego no painel Usage do Firestore e configurar alertas de orçamento no Google Cloud.

## Atenção ao banco configurado

O cliente usa o ID de banco definido em \`firebase-applet-config.json\`, que é um ID nomeado em vez de \`(default)\`. O Firestore oferece uma cota gratuita por projeto, mas a documentação do Google Cloud informa que bancos nomeados podem não se qualificar. Confirme no Console qual database recebeu a cota gratuita antes de contar com as 50 mil leituras e 20 mil gravações diárias. Não troque o ID atual sem migrar os dados de usuário.

## Publicação das regras

O commit no GitHub e o deploy do Cloudflare Pages **não publicam as regras do Firestore**. Antes de liberar o Kanban, abra Firebase Console → Firestore Database → Rules, selecione o banco usado pelo app, publique o conteúdo de \`firestore.rules\` e valide a publicação. As regras antigas negam acesso às novas coleções.
