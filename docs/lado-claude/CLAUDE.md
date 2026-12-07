# Integrações — regras para sessões do Claude

Cada pasta `<integracao>-<redmine>/` desta raiz (ex.: `zedelivery-97477/`) tem um `ESTADO.md`: a **fonte única** do estado dela. O Bluemine (tela Integrações) lê e escreve o mesmo arquivo. A sessão do Claude é descartável; o estado não.

## Ao começar numa pasta de integração

1. Leia `ESTADO.md` **antes de qualquer outra coisa** (e só depois os demais arquivos da pasta).
2. Diga em uma frase em que pé está: fase, com quem está a bola (`bola_com`), o que se espera (`aguardando`), quando cobrar (`cobrar_em`) e o `proximo_passo`. Se a cobrança estiver vencida, avise.
3. Continue do `proximo_passo`. Não refaça o que o Diário já registra como feito.

## Integração nova (chat aberto pelo botão "Iniciar no Claude" do Bluemine)

O Bluemine cria a pasta com `ESTADO.md` e `BRIEFING-INICIO.md`. Este último é gerado a partir de `_modelo-integracao/BRIEFING-MODELO.md`; edite o modelo para mudar todas as próximas integrações. Ele traz o método das integrações iFood:
- collection gerada por script com respostas reais;
- environment sem credenciais;
- README guia único;
- guia visual em HTML;
- matriz de testes e evidências limpas.

Depois do `ESTADO.md`, leia o briefing e a tarefa do Redmine inteira e siga os "Primeiros passos sugeridos". Uma integração sem briefing ganha um pelo botão "Gerar briefing" do painel.

## Antes de terminar (ou ao mudar a situação)

Atualize o `ESTADO.md`. É obrigatório sempre que a sessão mudar qualquer um destes pontos, e sempre ao encerrar:

- `fase` — ver fases abaixo. **Ao mudar a fase**, atualize `entrou_na_fase_em` para a data de hoje e acrescente no Diário a linha exata `- AAAA-MM-DD · fase: <antiga> -> <nova>` (o Resumo semanal do Bluemine lê esse formato).
- `bola_com` — `eu` (João), `parceiro` ou `interno`.
- `aguardando` — em uma linha, quem/o quê. Vazio se a bola é do João.
- `cobrar_em` — data `AAAA-MM-DD`. **Obrigatória** quando `bola_com` ≠ `eu` e a fase é ativa. Vazia quando a bola é do João.
- `proximo_passo` — a próxima ação concreta, para a próxima sessão retomar sem contexto.
- **Diário** — uma linha nova no **topo** da seção `## Diário`, no formato `- AAAA-MM-DD · texto curto` (mais recente primeiro). Registre o que aconteceu, não o que se pretende.

Quando a bola sair das mãos do João (parceiro ou interno), diga no fim da sessão: "estado atualizado, esta sessão pode ser arquivada".

## Fases

`fila` → `analise` → `acesso` → `sandbox` → `desenvolvimento` → `homologacao` → `producao`; mais `estacionada` (parada por decisão, com o motivo no Diário). São ativas: analise, acesso, sandbox, desenvolvimento, homologacao.

**Limite de ativas:** o João trabalha com no máximo 4 integrações ativas **com a bola dele**. Esperar parceiro não conta. Não puxe uma integração da `fila` para `analise` por conta própria; isso é decisão dele (ele puxa pelo Bluemine).

## Como editar o arquivo (importante: o Bluemine escreve nele também)

- Faça **edição mínima**, só nas linhas que mudam. Não reformate o arquivo, não reordene chaves, não reescreva a seção `## Notas`.
- **Preserve** campos que você não conhece e todo o texto fora do Diário.
- Releia o arquivo logo antes de gravar se a sessão foi longa: o João pode ter mexido pelo Bluemine.
- Datas sempre `AAAA-MM-DD`. Use a data de hoje do ambiente, nunca invente.
- Valores: `fase`, `bola_com` e `tipo` só aceitam os valores listados (o Bluemine mostra "arquivo com erro" se o YAML ou os valores estiverem inválidos).

## O que nunca entra no ESTADO.md

- **Credenciais, tokens, senhas, client_secret, chaves.** Ficam em `.local/` (fora do versionamento).
- **CPF** (nem mascarado pela metade) e dados do NDA/jurídico. Idem `.local/`.
- Texto longo. O `ESTADO.md` é um painel: detalhes técnicos vão para os outros arquivos da pasta e o Diário só aponta para eles.

## Redmine

O estado **não** é postado no Redmine; ele só é lido pelo Bluemine para apontar divergência de status. Notas e marcos de entrega na tarefa continuam seguindo o processo normal de cada integração, e só quando o João pedir.

## Memória do Claude

Não duplique o estado de uma integração em arquivos de memória. Se existir memória de uma integração, deixe só um ponteiro: "o estado vive em `<pasta>/ESTADO.md`".

## Perguntas rápidas

Para um panorama de todas as integrações (vencidas, hoje, bola comigo, limite), use a skill `/integracoes`.
