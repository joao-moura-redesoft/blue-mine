# Lado do Claude (§9 de PLANO-INTEGRACOES.md)

Rascunhos para o repositório `mcp-server` (raiz `C:\Users\joao.moura\Downloads\mcp-server\mcp-server`). Ficam aqui, no Bluemine, porque esta sessão não altera nada fora deste repositório. Para ativar, copie:

| De (aqui) | Para (mcp-server) |
|---|---|
| `docs/lado-claude/CLAUDE.md` | `CLAUDE.md` na raiz (não existe hoje; se já houver um, acrescente o conteúdo) |
| `docs/lado-claude/skills/integracoes/SKILL.md` | `.claude/skills/integracoes/SKILL.md` (ao lado de `gerar-prompt-tarefa`) |

```powershell
$mcp = "C:\Users\joao.moura\Downloads\mcp-server\mcp-server"
Copy-Item docs\lado-claude\CLAUDE.md "$mcp\CLAUDE.md"
New-Item -ItemType Directory -Force "$mcp\.claude\skills\integracoes" | Out-Null
Copy-Item docs\lado-claude\skills\integracoes\SKILL.md "$mcp\.claude\skills\integracoes\SKILL.md"
```

Pontos a conferir depois de copiar:

- O limite de 4 ativas está escrito no `CLAUDE.md` e na skill; se mudar na tela (engrenagem), ajuste aqui também.
- Os arquivos de memória por integração devem ficar só com um ponteiro para o `ESTADO.md` (regra "Memória do Claude" do `CLAUDE.md`).
- A pasta `.local/` (credenciais, NDA, CPF) não pode entrar em commit do `mcp-server`.
