'use strict';

// Modelo do BRIEFING-INICIO.md de uma integração nova (método das integrações iFood:
// collection gerada por script com respostas reais, README guia único, guia HTML, evidências limpas).
// Se existir <raiz>/_modelo-integracao/BRIEFING-MODELO.md, ele tem precedência sobre este texto.
// Marcadores: {{plataforma}}, {{redmine}}, {{pasta}}, {{tipo}}, {{hoje}}.
// Os caminhos são relativos à pasta da integração, onde a sessão do Claude abre.

module.exports = `# Briefing: integração b2click x {{plataforma}} (#{{redmine}})

Sessão dedicada só a esta integração. Gerado pelo Bluemine em {{hoje}}, a partir do modelo das integrações iFood (#89141, #95558, #95559, #95560, #97372).

A sessão abre na pasta \`{{pasta}}/\`. A raiz das integrações é a pasta pai (\`../\`).

## Ordem de leitura
1. \`../CLAUDE.md\`: regras do \`ESTADO.md\`, fases e o que nunca entra nele.
2. \`ESTADO.md\` (desta pasta): fase, com quem está a bola, próximo passo.
3. Este briefing.
4. **A tarefa #{{redmine}} inteira** (descrição, notas e anexos) pela API direta do Redmine.
   - Use \`REDMINE_URL\` e \`REDMINE_API_KEY\` do \`../.env\`. Não imprima a chave.
   - Se o conector MCP do Redmine der 401, siga pela API direta.
   - Baixe os anexos (documentação, zips) para \`docs/\` desta pasta.

## Objetivo padrão (confirmar na tarefa)
- Collection Postman executada **de verdade** contra o ambiente de teste da {{plataforma}}, com respostas reais.
- Environment sem credenciais.
- README como guia único para implementar no b2click (ERP web), no b2clickpay e no b2clickPAF.
- Matriz de testes com o histórico de cada execução.
- Guia visual em HTML (diagramas, abre sem internet) e evidências limpas.
- Entrega na #{{redmine}}, com nota completa.

**Enquanto não houver credencial:** monte a v1 a partir da documentação (OpenAPI, collection oficial), com os exemplos marcados \`[DOC - nao executado]\`. A v2 troca esses exemplos pelas respostas reais.

## Segurança (obrigatório)
- Credenciais, tokens, secrets, hashes de webhook e chaves:
  - ficam em \`.local/creds.env\` (fora do versionamento) e os scripts leem de lá;
  - **nunca** em chat, nota, collection, README, evidência ou \`ESTADO.md\`.
- Se a descrição da tarefa trouxer credenciais, **não as repita**. Avise o João.
- Não digitar senha no navegador. Login, captcha, código de verificação e assinaturas (NDA) são com o João.
- **Limpar as evidências antes de anexar:** sem token, secret ou assinatura; CPF, telefone e e-mail mascarados.
  - Usar como base \`../ifood-picking-95558/tools/limpar_evidencias.py\`.
  - Conferir com grep usando \`LC_ALL=C\`.
- **Ações externas só com o "sim" explícito do João, uma a uma:** criar conta, aceitar termos ou NDA, preencher cadastro, abrir chamado, mandar e-mail ou mensagem. Prepare o texto e mostre antes.
- Documentação sob NDA não vai para terceiros nem para serviços externos.

## Padrão de entregável (o que funcionou no iFood)
Pasta de referência: \`../ifood-financial-logistics-promotion-97372/\`, a mais completa. Irmãs no mesmo padrão: \`../zedelivery-97477/\`, \`../keeta-97476/\` e \`../99food-97429/\`.

**Ferramentas a reaproveitar:**
- \`tools/build_collection.py\`: gera a collection a partir de uma lista de \`req()\`, com testes e exemplos reais. Também liga as **travas** (variáveis \`permitirAcoesPedido\` e \`permitirAlteracoes\`), para que requests que alteram dados só rodem quando ligadas.
- \`tools/sonda_*.py\`: chamam a API real e salvam a request e a resposta em \`evidencias/\`, de onde saem os exemplos da collection.
- \`tools/build_guia.py\`: gera o guia visual em HTML e um zip (use \`gerar()\` de \`../ifood-picking-95558/tools/build_guia.py\`). Valide servindo com \`python -m http.server\` e abrindo no navegador.

**Validação:**
- newman, com \`npx -y newman@6.2.3 run <collection> -e <environment>\`.
- Duas execuções, as duas com **0 falhas**:
  - **completa**, com as travas ligadas, só em credencial de teste;
  - **segura**, com as travas desligadas, só leituras e testes de erro.

**README como guia único**, contendo:
- o fluxo;
- estados e eventos;
- as regras de cada módulo;
- o que cada sistema (b2click, PAF, pay) precisa oferecer;
- uma tabela de **divergências entre a documentação e a API real**;
- os pontos de atenção;
- a matriz resumida.

**Lição do iFood:** a documentação erra com frequência (parâmetros, caminhos, formato da resposta). Teste cada endpoint de verdade e registre a divergência. Polling com ack e descarte de duplicados pelo eventId. Confira IDs e valores no tipo real (inteiro x string, centavos).

## Entrega no Redmine (só quando o João pedir)
- **Anexos:** os \`.json\` vão como \`.json.txt\`, avisando na nota para renomear.
- **Nota completa:**
  - situação;
  - anexos;
  - travas;
  - validação;
  - pontos de atenção;
  - situação do critério de pronto;
  - próximos passos.

  O João não aceita nota curta. Sem o caractere "→" (o Redmine responde 500).
- **Nota privada não existe pela API:** tudo sai público.
- **Script de entrega com arquivo marcador**, para nunca rodar duas vezes.
- **Entrega final:** PUT com status 71 (Pendente Revisão), \`assigned_to\` 5 (Walson), cf 140 "-", cf 229 "B2CLICK", cf 213 "-", cf 210 "5".
- **Horas:** lançar só quando o João pedir.
- **O que já foi entregue não se altera** sem perguntar.

## Navegador
- **Portais e documentação:** usar o Claude in Chrome. As sessões expiram com frequência; peça ao João para logar.
- **Prefira o zip anexado à tarefa** a navegar na documentação.

## Primeiros passos sugeridos
1. Ler a #{{redmine}} completa e baixar os anexos para \`docs/\`.
2. Mapear a API:
   - endpoints por módulo;
   - o que um ERP de PDV de conveniência precisa;
   - autenticação;
   - recebimento de pedidos (webhook ou polling);
   - ambiente de teste.
3. Listar o **bloqueio de acesso** (cadastro, aprovação comercial, NDA, credenciais) e as decisões que dependem do João. Prepare os textos e não envie nada.
4. Montar a collection v1 (com base na documentação), o environment sem credenciais, o README v1 e a matriz. Postar como marco só se o João concordar.
5. Com credencial: executar, salvar e limpar as evidências, gerar a v2 real, o guia HTML e entregar.

## Combinados com o João
- Sessão focada só na {{plataforma}}: não trazer outras tarefas do Redmine.
- Respostas em português, objetivas, em tabela quando couber.
- Quando houver dúvida de decisão, perguntar. Quando não houver, seguir.
- **Antes de terminar**, atualizar o \`ESTADO.md\` conforme o \`../CLAUDE.md\`: fase, bola_com, aguardando, cobrar_em, proximo_passo e uma linha no Diário.
`;
