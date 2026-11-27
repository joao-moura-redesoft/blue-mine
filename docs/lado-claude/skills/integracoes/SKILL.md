---
name: integracoes
description: "Use quando o usuário pedir o panorama das integrações (delivery e marketplaces) ou o que cobrar hoje. Gatilhos: '/integracoes', 'o que eu cobro hoje', 'como estão as integrações', 'quais integrações estão paradas', 'bola comigo', 'limite de ativas'. Lê todos os ESTADO.md das pastas de integração e responde com Vencidas, Hoje, Bola comigo e Limite de ativas. Somente leitura: não altera nenhum arquivo."
---

# Skill: integracoes

Resume o portfólio de integrações lendo os `ESTADO.md` (um por pasta `<integracao>-<redmine>/`, na raiz do projeto). **Somente leitura**: não edite arquivos, não poste nada no Redmine.

## Passos

1. **Descobrir os arquivos.** Use Glob `*/ESTADO.md` na raiz do projeto (a pasta onde esta skill vive). Leia todos, em paralelo.
2. **Interpretar cada um.** O front-matter YAML (entre os dois `---`) traz: `id`, `redmine`, `plataforma`, `tipo`, `fase`, `entrou_na_fase_em`, `bola_com`, `aguardando`, `cobrar_em`, `proximo_passo`, `prioridade` (`demanda`, `abertura_api`, `esforco`, de 1 a 5). O Diário são as linhas `- AAAA-MM-DD · texto` sob `## Diário` (mais recente primeiro).
   - Arquivo com YAML quebrado ou valor inválido: não esconda. Liste na seção **Com erro**, com o nome da pasta e o motivo (uma linha).
3. **Calcular** com a data de hoje (a do ambiente):
   - **Ativa**: `fase` em `analise`, `acesso`, `sandbox`, `desenvolvimento`, `homologacao`.
   - **Cobrança** (só para fase ativa com `bola_com` ≠ `eu`): `cobrar_em` < hoje → **vencida**; = hoje → **hoje**; até 7 dias → esta semana; depois → depois; ausente → **sem data** (erro a corrigir).
   - **Dias na fase** = hoje − `entrou_na_fase_em`. Marque âmbar > 7 e vermelho > 14.
   - **Ativas comigo** = fase ativa **e** `bola_com: eu`. O limite padrão é **4** (esperar parceiro não conta).
   - **Score da fila** (fase `fila`) = `2·demanda + abertura_api + (6 − esforco)`, máx. 20; sem os três números, não há score.
4. **Responder** neste formato, omitindo seções vazias (exceto a última linha de limite):

```
## Integrações — <dd/mm>

### Vencidas (N)
- **Zé Delivery** #97477 · cobrar desde 25/11 (há 2 d) · com parceiro — <aguardando>

### Hoje (N)
- **99Food** #97429 · com parceiro — <aguardando>

### Bola comigo (N)
- **Rappi** #97466 · sandbox há 3 dias — próximo passo: <proximo_passo>

### Paradas (> 7 dias na fase)
- **Keeta** · acesso há 9 dias · com parceiro

### Com erro
- `pasta-x`: YAML inválido (linha 4)

### Fila (top 3 por score)
1. Shopee ★18 · 2. Amazon ★10 · 3. …

**Limite de ativas:** 3/4 comigo · 4 esperando parceiro · 0 internas
```

## Regras

- Seja curto: uma linha por integração. Quem quiser o detalhe abre o `ESTADO.md` ou o card no Bluemine (tela Integrações).
- Em Vencidas e Hoje, sempre mostre **quem** segura a bola (`aguardando`) e há quantos dias venceu.
- Se o total de ativas comigo passar do limite, diga isso em destaque na última linha.
- Não infira o que não está nos arquivos. Campo vazio → "—".
- Não leia `.local/` nem outros arquivos da pasta: credenciais e dados sigilosos ficam lá.
- Se nenhum `ESTADO.md` for encontrado, diga que a raiz parece errada e peça o caminho.
