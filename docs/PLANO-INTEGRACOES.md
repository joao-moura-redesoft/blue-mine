# Plano — Central de Integrações no Bluemine

> Especificação para implementação. Escopo: uma tela pessoal no Bluemine para **gerir o portfólio de integrações** (delivery e marketplaces) que o João desenvolve com sessões do Claude Code. Não é uma tela de tarefas do Redmine: é uma visão de **gestão** (funil, quem segura cada uma, o que cobrar, o que puxar em seguida).

---

## 1. Problema e princípios

Hoje o estado de cada integração está espalhado: transcrições de sessões do Claude, arquivos de memória, notas soltas nas pastas de trabalho e o Redmine. Para saber "o que eu cobro hoje?" é preciso abrir cada sessão.

Integração com parceiro externo passa a maior parte do tempo **esperando alguém** (NDA, credencial, suporte, outro dev). O status do Redmine ("Em andamento") esconde isso.

Princípios:

1. **Fonte única = um arquivo `ESTADO.md` por integração**, em texto aberto, dentro da pasta de trabalho que já existe. O Claude e o Bluemine leem e escrevem o mesmo arquivo.
2. **Bluemine é a tela.** Nada do estado vai para o Redmine; o Redmine é só lido (status oficial) para apontar divergência.
3. **Sessão do Claude é descartável.** Toda sessão começa lendo o `ESTADO.md` e termina atualizando. Bola saiu das mãos do João → a sessão pode ser arquivada sem perda.
4. **Gestão por exceção.** A tela destaca o que precisa de ação: cobrança vencida, bola comigo, parada há muitos dias, limite de ativas estourado.

---

## 2. Visão geral

```mermaid
flowchart LR
  subgraph PASTA["Pasta raiz das integrações (ex.: Downloads\\mcp-server\\mcp-server)"]
    Z["zedelivery-97477/ESTADO.md"]
    K["keeta-97476/ESTADO.md"]
    R["rappi-97466/ESTADO.md"]
    N["99food-97429/ESTADO.md"]
    M["shopee-97487/ESTADO.md ... (12 marketplaces)"]
  end

  subgraph CLAUDE["Sessões do Claude Code"]
    S1["Sessão Zé"]
    S2["Sessão Keeta"]
    SK["/integracoes (skill de resumo)"]
  end

  subgraph BM["Bluemine (local, 127.0.0.1)"]
    API["server/routes/integracoes.js\nlê, valida, grava atômico"]
    W["fs.watch na pasta\n-> evento SSE de invalidação"]
    UI["Tela Integrações\nFunil | Cobranças | Fila | Matriz | Resumo"]
    MD["Meu Dia\n(bloco Cobranças)"]
    KB["Minhas Tarefas\n(selo fase + bola no card)"]
  end

  RM[("Redmine\n(só leitura: status, assunto)")]

  S1 -- "lê no início / atualiza no fim" --> Z
  S2 -- "lê / atualiza" --> K
  SK -- "lê todos" --> PASTA
  API <-- "lê / grava" --> PASTA
  W -- "mudou arquivo" --> API
  API --> UI
  API --> MD
  API --> KB
  RM -- "status oficial" --> API
```

---

## 3. Modelo de dados — `ESTADO.md`

Um arquivo por integração, na raiz da pasta de trabalho dela (`<raiz>/<slug>/ESTADO.md`). Front-matter YAML + corpo Markdown com seções fixas.

```markdown
---
id: zedelivery-97477            # = nome da pasta; chave estável
redmine: 97477
plataforma: Zé Delivery
api: Seller Public API
tipo: food                      # food | marketplace
fase: acesso                    # ver §4
entrou_na_fase_em: 2026-11-24
bola_com: parceiro              # eu | parceiro | interno
aguardando: "Zé — aprovação comercial (chamado 6286587)"
cobrar_em: 2026-12-01           # vazio se bola_com = eu
proximo_passo: "Com credencial: rodar ROTEIRO-V2.md (sonda -> build v2 -> newman)"
prioridade:                     # usado na Fila (§6.3); escala 1-5
  demanda: 4                    # clientes pedindo
  abertura_api: 2               # facilidade de acesso/documentação
  esforco: 3                    # 1 = pouco, 5 = muito
sessao_claude: "local_xxxxxxxx" # opcional; id da sessão ativa
contatos:
  - { nome: "Portal do Parceiro Zé", canal: "chamado 6286587", papel: "acesso" }
matriz:                         # ver §6.4; valores livres curtos, "?" = não sabido
  auth: "OAuth2 client_credentials"
  pedidos: "polling (webhook depois)"
  catalogo: "?"
  nota_fiscal: "?"
  logistica: "entrega do parceiro"
  sandbox: "não (só com aprovação)"
entregas:
  - { versao: v1, data: 2026-11-23, onde: "nota na #97477" }
---

## Diário
- 2026-11-24 · Pedido de acesso pelo Portal do Parceiro (chamado 6286586, e-mail errado; corrigido no 6286587).
- 2026-11-23 · v1 (só documentação, validada em mock) postada como marco na #97477.

## Notas
Texto livre. Nada de credenciais (ficam em `.local/`). CPF sempre mascarado.
```

Regras do arquivo:

| Campo | Obrigatório | Validação |
|---|---|---|
| `id` | sim | igual ao nome da pasta |
| `redmine` | não | inteiro |
| `plataforma`, `tipo`, `fase`, `bola_com` | sim | enums fixos |
| `cobrar_em` | obrigatório se `bola_com ≠ eu` e fase ativa | data ISO |
| `entrou_na_fase_em` | sim | atualizado automaticamente quando `fase` muda |
| `prioridade.*` | não | 1–5 |
| Diário | — | linhas `- AAAA-MM-DD · texto`, mais recente no topo |

- Campos desconhecidos são **preservados** na gravação (o Claude pode adicionar coisas).
- O corpo fora de "## Diário" é preservado byte a byte.
- Arquivo inválido não some da tela: aparece com selo "arquivo com erro" e a mensagem do parser.

---

## 4. Fases (ciclo de vida)

```mermaid
stateDiagram-v2
  [*] --> fila
  fila --> analise : puxei (respeita limite de ativas)
  analise --> acesso : doc lida, v1 montada
  acesso --> sandbox : credencial / loja de teste
  sandbox --> desenvolvimento : fluxos comprovados (v2)
  desenvolvimento --> homologacao : entrega ao parceiro
  homologacao --> producao : parceiro aprovou
  producao --> [*]

  analise --> estacionada
  acesso --> estacionada
  sandbox --> estacionada
  estacionada --> fila : retomar
```

| Fase | Significado | Conta como "ativa"? |
|---|---|---|
| `fila` | Ainda não começou | não |
| `analise` | Lendo documentação, montando v1 | sim |
| `acesso` | Esperando credencial / NDA / conta | sim |
| `sandbox` | Testando contra ambiente do parceiro | sim |
| `desenvolvimento` | Código no ERP/hub | sim |
| `homologacao` | Parceiro validando | sim |
| `producao` | Concluída | não |
| `estacionada` | Parada por decisão (ex.: "ninguém pediu") | não |

**Limite de ativas** (configurável, padrão 4) conta só fases ativas **com `bola_com = eu`** — esperar parceiro não consome capacidade do João.

---

## 5. Ciclo de uma sessão do Claude

```mermaid
sequenceDiagram
  actor J as João
  participant BM as Bluemine
  participant C as Sessão Claude
  participant F as ESTADO.md

  J->>BM: abre card "Keeta"
  BM->>J: botão "Abrir sessão" (copia comando / prompt inicial)
  J->>C: inicia sessão na pasta keeta-97476
  C->>F: lê estado (fase, aguardando, próximo passo)
  C->>J: "Retomando: aguardando NDA, cobrar 02/12"
  Note over C: trabalho
  C->>F: atualiza fase / bola_com / cobrar_em / próximo passo<br/>+ linha no Diário
  F-->>BM: fs.watch dispara
  BM->>J: card se move de coluna / cobrança aparece no Meu Dia
  alt bola foi para parceiro/interno
    J->>C: arquivar sessão (estado já está no arquivo)
  end
```

---

## 6. Telas

Rota nova `/integracoes`, aba **"Integrações"** no grupo de `myday`/`kanban` (App.tsx, `tabGroups`). Cabeçalho com abas internas e um filtro de tipo (Todas · Food · Marketplace).

```
┌ Integrações ────────────────────────────────────────────────────────────────┐
│ [Funil] [Cobranças 2] [Fila] [Matriz] [Resumo]      Food | Marketplace | Todas│
│ Ativas comigo: 1/4    Esperando parceiro: 3    Interno: 0    Vencidas: 0      │
├─────────┬──────────┬──────────┬──────────┬──────────┬──────────┬────────────┤
│ Fila 12 │ Análise 0│ Acesso 3 │ Sandbox 1│ Dev 0    │ Homolog 0│ Produção 0 │
│         │          │┌────────┐│┌────────┐│          │          │            │
│ Shopee  │          ││Zé  #97477││99Food   ││          │          │            │
│ ★ 3.8   │          ││🟠parceiro││🔵interno││          │          │            │
│ Amazon  │          ││cobrar 01/12│aguard.  ││          │          │            │
│ ★ 3.2   │          ││3 dias na f.│Robson   ││          │          │            │
│ ...     │          │└────────┘│└────────┘│          │          │            │
│         │          │ Keeta    │          │          │          │            │
│         │          │ Rappi    │          │          │          │            │
├─────────┴──────────┴──────────┴──────────┴──────────┴──────────┴────────────┤
│ Estacionadas (0) ▸                                                           │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 6.1 Funil (padrão)
- Colunas = fases ativas + `fila` (compacta, ordenada por score) + `producao`; `estacionada` recolhida no rodapé.
- **Card**: plataforma, `#redmine`, selo `bola_com` (eu = azul forte, parceiro = laranja, interno = roxo), `aguardando` em 1 linha, `cobrar_em` (vermelho se vencida, âmbar se hoje), "N dias na fase" (âmbar > 7, vermelho > 14).
- Aviso discreto ⚠ se status do Redmine divergir da fase (ex.: Redmine "Pendente Análise" e fase `sandbox`). Só aviso, sem sincronizar.
- Arrastar card entre colunas muda `fase` (pede confirmação ao sair de `fila` se o limite estourar; pede `cobrar_em` se a nova situação exigir).
- Indicador do limite de ativas no cabeçalho, vermelho quando excede.

### 6.2 Cobranças
- Lista de integrações com `bola_com ≠ eu`, agrupadas: **Vencidas · Hoje · Esta semana · Depois · Sem data (erro)**.
- Ações por linha: "Cobrei hoje" (abre campo: nova data + texto → grava no Diário e atualiza `cobrar_em`), "Respondeu" (muda `bola_com` para `eu`, pede texto para o Diário).
- **Meu Dia**: bloco "Cobranças de integrações" com Vencidas + Hoje (mesmas ações).

### 6.3 Fila priorizada
- Integrações em `fila`, ordenadas por `score = 2·demanda + abertura_api + (6 − esforco)` (máx. 20). Editar os três números inline.
- Botão "Puxar" → fase `analise` (respeita limite de ativas).

### 6.4 Matriz técnica
- Tabela: linhas = integrações, colunas = chaves de `matriz` (auth, pedidos, catalogo, nota_fiscal, logistica, sandbox). Célula editável; "?" em cinza.
- Serve para comparar marketplaces e reaproveitar padrões (ex.: "todas com OAuth2 + webhook").

### 6.5 Resumo
- Texto Markdown gerado **deterministicamente** (sem IA) para a semana escolhida: avançaram de fase, entregas, paradas e com quem, cobranças da próxima semana. Botão "Copiar".

### 6.6 Painel do card (drawer lateral, igual ao IssueModal)
- Campos editáveis do front-matter, Diário (adicionar linha no topo), Notas (Markdown, só leitura + "abrir pasta"), link para a tarefa do Redmine (abre o IssueModal existente), botão "Abrir sessão do Claude" (copia `cd "<pasta>"; claude` e um prompt inicial "Retome a integração: leia ESTADO.md").

### 6.7 Minhas Tarefas (kanban existente)
- Card de issue cujo número aparece em algum `ESTADO.md` ganha um selo pequeno `fase · bola` (ex.: `acesso · parceiro`). Clique leva ao card na tela Integrações.

---

## 7. API (server)

Arquivo `server/routes/integracoes.js`, montado depois do `authMiddleware` em `server/app.js`. Serviço `server/services/integracoesStore.js`.

| Método | Rota | Faz |
|---|---|---|
| GET | `/api/integracoes` | Lista todas (front-matter parseado + diário + erros + `mtime`), com status Redmine anexado (`redmineStatus`) |
| GET | `/api/integracoes/:id` | Uma, com corpo completo |
| PATCH | `/api/integracoes/:id` | Atualiza campos do front-matter. Corpo: `{ fields, baseMtime }`. 409 se `mtime` mudou (outra sessão gravou) |
| POST | `/api/integracoes/:id/diario` | Acrescenta linha `{ data?, texto }` no topo do Diário |
| POST | `/api/integracoes` | Cria pasta + `ESTADO.md` a partir do modelo (`{ id, redmine, plataforma, tipo }`) |
| GET/PUT | `/api/integracoes/config` | `{ raiz, limiteAtivas, diasAlerta: [7,14] }` — guardado no store cifrado do usuário, como `frentes` |

Detalhes obrigatórios:
- **Confinamento de caminho**: só `<raiz>/<id>/ESTADO.md`, `id` casando `^[a-z0-9][a-z0-9-]{1,63}$`; recusar `..`, links simbólicos e caminhos absolutos.
- **Gravação atômica**: escrever `ESTADO.md.tmp` e renomear. Preservar campos desconhecidos e todo o corpo fora do Diário.
- **Ao mudar `fase`**, o servidor define `entrou_na_fase_em = hoje` e acrescenta no Diário `fase: X -> Y`.
- **Watch**: `fs.watch` (recursivo, debounce 300 ms) na raiz; ao mudar um `ESTADO.md`, publicar invalidação no canal SSE existente (`routes/events.js`) para o React Query recarregar `['integracoes']`.
- **Redmine**: buscar status das issues listadas com uma chamada só (`issue_id=1,2,3`), cache curto; falha do Redmine não quebra a tela.
- Parser YAML: usar a dependência já existente se houver; senão `yaml` (pequena). Não usar o store cifrado para os arquivos de estado — o Claude precisa ler e escrever.

---

## 8. Cliente

- `client/src/api/integracoes.ts` — hooks React Query (`useIntegracoes`, `useUpdateIntegracao`, `useAddDiario`) com tratamento do 409 (recarrega e avisa "o arquivo mudou em outra sessão").
- `client/src/components/integracoes/`:
  - `IntegracoesView.tsx` (abas internas)
  - `FunilBoard.tsx` (dnd-kit, igual ao KanbanBoard)
  - `IntegracaoCard.tsx`, `IntegracaoDrawer.tsx`
  - `CobrancasList.tsx` (reusada no MyDayView)
  - `FilaPriorizada.tsx`, `MatrizTable.tsx`, `ResumoSemanal.tsx`
  - `IntegracoesSettings.tsx` (raiz, limite, dias de alerta)
- `App.tsx`: rota `/integracoes`, aba com ícone (ex.: `Plug`), no grupo de `myday`/`kanban`.
- Regras visuais: seguir tokens/tema já usados no Kanban (modo escuro). Datas em `dd/mm`.

---

## 9. Lado do Claude (fora do Bluemine — fazer depois, no repositório `mcp-server`)

- `CLAUDE.md` da pasta raiz: "Ao trabalhar numa pasta de integração, leia `ESTADO.md` primeiro; antes de terminar, atualize fase, bola_com, cobrar_em, próximo passo e acrescente uma linha no Diário."
- Skill `/integracoes`: lê todos os `ESTADO.md` e responde com Vencidas, Hoje, Bola comigo, Limite de ativas.
- Os arquivos de memória por integração passam a ter só um ponteiro para o `ESTADO.md`.

---

## 10. Dados iniciais (seed)

Raiz: `C:\Users\joao.moura\Downloads\mcp-server\mcp-server`. Pastas que já existem recebem `ESTADO.md`; as demais são criadas.

| id (pasta) | #Redmine | Plataforma | tipo | fase | bola_com | aguardando | cobrar_em |
|---|---|---|---|---|---|---|---|
| zedelivery-97477 | 97477 | Zé Delivery | food | acesso | parceiro | Zé — aprovação comercial (chamado 6286587) | 2026-12-01 |
| keeta-97476 | 97476 | Keeta (Open Delivery) | food | acesso | parceiro | Keeta — NDA no jurídico (Matheus Leite) | 2026-12-02 |
| rappi-97466 | 97466 | Rappi | food | acesso | parceiro | Rappi — resposta de integraciones_rest | 2026-12-01 |
| 99food-97429 | 97429 | 99Food | food | sandbox | parceiro | Suporte 99Food (carga travada) + Robson (webhook) | 2026-12-01 |
| openfood-97475 | 97475 | Open … (confirmar no Redmine) | food? | fila | eu | — | — |
| amazon-97489 | 97489 | Amazon | marketplace | fila | eu | — | — |
| shopee-97487 | 97487 | Shopee | marketplace | fila | eu | — | — |
| magalu-97485 | 97485 | Magalu | marketplace | fila | eu | — | — |
| mercadolivre-97484 | 97484 | Mercado Livre | marketplace | fila | eu | — | — |
| casasbahia-97494 | 97494 | Casas Bahia | marketplace | fila | eu | — | — |
| americanas-97493 | 97493 | Americanas | marketplace | fila | eu | — | — |
| temu-97492 | 97492 | Temu | marketplace | fila | eu | — | — |
| aliexpress-97491 | 97491 | AliExpress | marketplace | fila | eu | — | — |
| shein-97490 | 97490 | SHEIN | marketplace | fila | eu | — | — |
| tiktokshop-97488 | 97488 | TikTok Shop | marketplace | fila | eu | — | — |
| marketplace-97486 | 97486 | (confirmar assunto) | marketplace | fila | eu | — | — |

Observações do seed:
- 99Food: tem 2 bloqueios (suporte 99Food e webhook na branch do Robson). Colocar o principal em `aguardando` e os dois no Diário.
- Keeta: dados do NDA e CPF **não** entram no `ESTADO.md`; continuam em `.local/`.
- Os nomes truncados (#97475, #97486) devem ser conferidos pelo assunto da issue no Redmine no momento do seed.

---

## 11. Critérios de aceite

1. Editar `ESTADO.md` num editor de texto → card muda na tela em até 2 s, sem recarregar.
2. Arrastar card de `acesso` para `sandbox` → arquivo grava `fase`, `entrou_na_fase_em` e linha no Diário; campos desconhecidos e Notas intactos.
3. Duas gravações concorrentes (tela + sessão Claude) → a segunda recebe 409 e a tela recarrega com aviso; nenhum dado perdido.
4. `cobrar_em` vencida aparece em vermelho no Funil, em Cobranças e no Meu Dia.
5. Puxar da Fila com limite estourado → pede confirmação.
6. Arquivo com YAML quebrado → card com erro visível, demais funcionam.
7. Redmine fora do ar → tela funciona, só sem o aviso de divergência.
8. `id` com `..` ou fora da raiz → 400.
9. Testes (vitest) para parser/gravador (preservação de corpo e campos desconhecidos, atomicidade, confinamento de caminho) e para o cálculo de score/limite/alertas.

---

## 12. Ordem de implementação

1. `integracoesStore` (parse, validação, gravação atômica, confinamento) + testes.
2. Rotas GET/PATCH/POST + watch + SSE.
3. `IntegracoesView` com Funil e Drawer.
4. Cobranças + bloco no Meu Dia.
5. Fila priorizada, Matriz, Resumo.
6. Selo nos cards de Minhas Tarefas.
7. Seed dos 16 `ESTADO.md` (§10).
