import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  X,
  ExternalLink,
  MonitorPlay,
  Terminal,
  FolderOpen,
  Check,
  AlertTriangle,
  Rocket,
  FileText,
} from 'lucide-react';
import {
  BOLA_LABEL,
  FASES,
  FASE_LABEL,
  fetchIntegracao,
  mensagemErro,
  useAddDiario,
  useGerarBriefing,
  type Bola,
  type CamposIntegracao,
  type Fase,
  type Integracao,
  type IntegracoesConfig,
} from '../../api/integracoes';
import { Markdown } from '../Markdown';
import { useMovimento } from './MoveDialog';
import {
  BolaBadge,
  btnGhost,
  btnPrimary,
  CobrarEm,
  DiasNaFase,
  ErroBadge,
  fmtDM,
  inputCls,
} from './ui';

const Campo = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="block">
    <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</span>
    <div className="mt-0.5">{children}</div>
  </label>
);

function pastaDe(config: IntegracoesConfig, id: string) {
  return `${config.raiz.replace(/[\\/]+$/, '')}\\${id}`;
}

async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}

function Formulario({
  item,
  todos,
  config,
  onIssueClick,
  onReload,
}: {
  item: Integracao;
  todos: Integracao[];
  config: IntegracoesConfig;
  onIssueClick: (id: number) => void;
  onReload: () => void;
}) {
  const mov = useMovimento(todos, config);
  // Foto do arquivo quando o formulário abriu (ou foi gravado por aqui). O rascunho é
  // comparado com ela, e não com o `item` vivo: se outra sessão mudar o arquivo, só
  // o que VOCÊ editou é enviado, e nada digitado é jogado fora.
  const [base, setBase] = useState(item);
  const [salvo, setSalvo] = useState(false);
  const arquivoMudou = item.mtime !== base.mtime;
  const dia = useAddDiario();
  const [fase, setFase] = useState<Fase | ''>(item.fase ?? '');
  const [bola, setBola] = useState<Bola | ''>(item.bola_com ?? '');
  const [aguardando, setAguardando] = useState(item.aguardando ?? '');
  const [cobrarEm, setCobrarEm] = useState(item.cobrar_em ?? '');
  const [proximo, setProximo] = useState(item.proximo_passo ?? '');
  const [sessao, setSessao] = useState(item.sessao_claude ?? '');
  const [prio, setPrio] = useState({
    demanda: String(item.prioridade?.demanda ?? ''),
    abertura_api: String(item.prioridade?.abertura_api ?? ''),
    esforco: String(item.prioridade?.esforco ?? ''),
  });
  const [novaLinha, setNovaLinha] = useState('');
  const [copiado, setCopiado] = useState<string | null>(null);

  const corpo = useQuery({
    queryKey: ['integracoes', item.id, item.mtime],
    queryFn: () => fetchIntegracao(item.id),
  });
  const notas = (() => {
    const c = corpo.data?.corpo ?? '';
    const i = c.search(/^##[ \t]+Notas[ \t]*$/m);
    return i >= 0
      ? c
          .slice(i)
          .replace(/^##[ \t]+Notas[ \t]*\r?\n/, '')
          .trim()
      : '';
  })();

  const num = (s: string) => (s === '' ? null : Number(s));
  // Só o que mudou: salvar não pode acrescentar chaves vazias a arquivos que não as
  // tinham nem achatar um campo multilinha que ninguém editou.
  const salvar = () => {
    const fields: CamposIntegracao = {};
    const txt = (v: string | null | undefined) => v ?? '';
    if (fase && fase !== base.fase) fields.fase = fase;
    if (bola && bola !== base.bola_com) fields.bola_com = bola;
    if (aguardando !== txt(base.aguardando)) fields.aguardando = aguardando;
    if (cobrarEm !== txt(base.cobrar_em)) fields.cobrar_em = cobrarEm;
    if (proximo !== txt(base.proximo_passo)) fields.proximo_passo = proximo;
    if (sessao !== txt(base.sessao_claude)) fields.sessao_claude = sessao;
    const prioridade: Record<string, number | null> = {};
    for (const k of ['demanda', 'abertura_api', 'esforco'] as const) {
      if (prio[k] !== String(base.prioridade?.[k] ?? '')) prioridade[k] = num(prio[k]);
    }
    if (Object.keys(prioridade).length) fields.prioridade = prioridade;
    if (!Object.keys(fields).length) return;
    setSalvo(false);
    mov.pedir(item, fields, {
      onSuccess: (atualizada) => {
        setBase(atualizada);
        setSalvo(true);
      },
    });
  };

  const pasta = pastaDe(config, item.id);
  const copia = async (qual: string, texto: string) => {
    if (await copiar(texto)) {
      setCopiado(qual);
      setTimeout(() => setCopiado(null), 2000);
    }
  };
  const comandoSessao = `cd "${pasta}"; claude`;
  const promptInicial = `Retome a integração ${item.plataforma}: leia ESTADO.md, diga em que pé está (fase, bola, o que falta cobrar) e continue do próximo passo. Antes de terminar, atualize o ESTADO.md (fase, bola_com, cobrar_em, próximo passo e uma linha no Diário).`;
  // claude://code/new?folder=<pasta>&q=<prompt>, valores codificados (limite ~14 mil caracteres).
  const linkClaude = (prompt: string) =>
    `claude://code/new?folder=${encodeURIComponent(pasta)}&q=${encodeURIComponent(prompt)}`;
  const linkDesktop = linkClaude(promptInicial);
  // Chat novo de uma integração que ainda não começou: segue o BRIEFING-INICIO.md (método iFood).
  const tarefa = item.redmine != null ? ` (Redmine #${item.redmine})` : '';
  const promptInicio = `Inicie a integração b2click x ${item.plataforma}${tarefa}, seguindo o método das integrações iFood (collection gerada por script com respostas reais, environment sem credenciais, README guia único, guia visual em HTML, matriz de testes e evidências limpas). Leia, nesta ordem: ../CLAUDE.md, ESTADO.md, BRIEFING-INICIO.md e a tarefa${tarefa} completa (descrição, notas e anexos) pela API direta do Redmine com o ../.env. Depois siga os "Primeiros passos sugeridos" do briefing. Primeira resposta: resumo do que a tarefa pede, quais endpoints importam para conveniência, o bloqueio de acesso e o plano. Ações externas (cadastro, NDA, chamado, e-mail) só com o meu sim. Nunca repita credenciais. Antes de terminar, atualize o ESTADO.md (fase, bola_com, cobrar_em, próximo passo e uma linha no Diário).`;
  const [briefingGerado, setBriefingGerado] = useState(false);
  const temBriefing = !!item.temBriefing || briefingGerado;
  const naoIniciada = !item.sessao_claude;
  const gerar = useGerarBriefing();

  return (
    <div className="p-4 space-y-4 overflow-y-auto">
      <div className="flex flex-wrap items-center gap-2">
        <BolaBadge bola={item.bola_com} />
        <CobrarEm item={item} />
        <DiasNaFase item={item} />
        {item.erro && <ErroBadge msg={item.erro} />}
      </div>
      {arquivoMudou && (
        <div className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          O arquivo mudou em outra sessão. O que você digitou foi mantido; só o que você alterou
          será gravado.
          <button className="ml-auto underline whitespace-nowrap" onClick={onReload}>
            Descartar e recarregar
          </button>
        </div>
      )}
      {item.erro && <p className="text-xs text-red-500">{item.erro}</p>}
      {item.avisos.map((a) => (
        <p key={a} className="text-xs text-amber-600 dark:text-amber-400">
          ⚠ {a}
        </p>
      ))}
      {item.divergencia && (
        <p className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
          <AlertTriangle size={12} /> {item.divergencia} (só aviso; o Redmine não é alterado)
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {item.redmine != null && (
          <button className={btnGhost} onClick={() => onIssueClick(item.redmine as number)}>
            <ExternalLink size={12} /> Tarefa #{item.redmine}
            {item.redmineStatus ? ` · ${item.redmineStatus}` : ''}
          </button>
        )}
        {/* Deep link do Claude Desktop: abre a aba Code na pasta, com o prompt preenchido.
            Não executa nada; o Desktop pede para confirmar a pasta. */}
        {temBriefing ? (
          <a
            className={naoIniciada ? btnPrimary : btnGhost}
            href={linkClaude(promptInicio)}
            title="Chat novo no Claude Desktop, nesta pasta, que lê o BRIEFING-INICIO.md e começa a integração pelo método iFood"
          >
            <Rocket size={12} /> Iniciar no Claude (chat novo)
          </a>
        ) : (
          <button
            className={btnGhost}
            disabled={gerar.isPending}
            onClick={() => gerar.mutate(item.id, { onSuccess: () => setBriefingGerado(true) })}
            title="Cria o BRIEFING-INICIO.md nesta pasta, a partir do modelo das integrações iFood"
          >
            <FileText size={12} /> Gerar briefing
          </button>
        )}
        <a
          className={temBriefing && naoIniciada ? btnGhost : btnPrimary}
          href={linkDesktop}
          title="Abre uma nova sessão no Claude Desktop, nesta pasta, retomando pelo ESTADO.md"
        >
          <MonitorPlay size={12} /> Retomar no Claude Desktop
        </a>
        <button
          className={btnGhost}
          onClick={() => copia('sessao', `${comandoSessao}\n\n${promptInicial}`)}
        >
          {copiado === 'sessao' ? <Check size={12} /> : <Terminal size={12} />} Copiar comando
          (terminal)
        </button>
        <button className={btnGhost} onClick={() => copia('pasta', pasta)}>
          {copiado === 'pasta' ? <Check size={12} /> : <FolderOpen size={12} />} Copiar pasta
        </button>
      </div>
      {gerar.isError && <p className="text-xs text-red-500">{mensagemErro(gerar.error)}</p>}
      {copiado === 'sessao' && (
        <p className="text-[11px] text-slate-500">
          Copiado: comando <code>{comandoSessao}</code> + prompt inicial. Cole no terminal.
        </p>
      )}

      {!item.erro && (
        <section className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Fase">
              <select
                value={fase}
                onChange={(e) => setFase(e.target.value as Fase)}
                className={inputCls}
              >
                {FASES.map((f) => (
                  <option key={f} value={f}>
                    {FASE_LABEL[f]}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo label="Bola com">
              <select
                value={bola}
                onChange={(e) => setBola(e.target.value as Bola)}
                className={inputCls}
              >
                {(Object.keys(BOLA_LABEL) as Bola[]).map((b) => (
                  <option key={b} value={b}>
                    {BOLA_LABEL[b]}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
          <Campo label="Aguardando">
            <input
              value={aguardando}
              onChange={(e) => setAguardando(e.target.value)}
              className={inputCls}
            />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Cobrar em">
              <input
                type="date"
                value={cobrarEm}
                onChange={(e) => setCobrarEm(e.target.value)}
                className={inputCls}
              />
            </Campo>
            <Campo label="Sessão Claude">
              <input
                value={sessao}
                onChange={(e) => setSessao(e.target.value)}
                className={inputCls}
                placeholder="local_…"
              />
            </Campo>
          </div>
          <Campo label="Próximo passo">
            <textarea
              value={proximo}
              onChange={(e) => setProximo(e.target.value)}
              rows={2}
              className={inputCls}
            />
          </Campo>
          <div className="grid grid-cols-3 gap-3">
            {(
              [
                ['demanda', 'Demanda'],
                ['abertura_api', 'Abertura API'],
                ['esforco', 'Esforço'],
              ] as const
            ).map(([k, l]) => (
              <Campo key={k} label={`${l} (1–5)`}>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={prio[k]}
                  onChange={(e) => setPrio({ ...prio, [k]: e.target.value })}
                  className={inputCls}
                />
              </Campo>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <button className={btnPrimary} onClick={salvar} disabled={mov.gravando}>
              Salvar no ESTADO.md
            </button>
            {salvo && <span className="text-xs text-green-600">Gravado.</span>}
            {mov.erro && <span className="text-xs text-red-500">{mov.erro}</span>}
          </div>
        </section>
      )}

      {(item.contatos?.length || item.entregas?.length) && (
        <section className="text-xs text-slate-600 dark:text-slate-300 space-y-2">
          {item.contatos && item.contatos.length > 0 && (
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                Contatos
              </h4>
              <ul className="space-y-0.5">
                {item.contatos.map((c, i) => (
                  <li key={i}>
                    {c.nome} {c.canal ? `· ${c.canal}` : ''} {c.papel ? `(${c.papel})` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {item.entregas && item.entregas.length > 0 && (
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                Entregas
              </h4>
              <ul className="space-y-0.5">
                {item.entregas.map((e, i) => (
                  <li key={i}>
                    {e.versao} · {fmtDM(e.data)} {e.onde ? `· ${e.onde}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <section>
        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
          Diário
        </h4>
        {!item.erro && (
          <form
            className="flex gap-2 mb-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!novaLinha.trim()) return;
              dia.mutate(
                { item, texto: novaLinha },
                {
                  onSuccess: (atualizada) => {
                    setNovaLinha('');
                    setBase((b) => ({ ...b, mtime: atualizada.mtime }));
                  },
                },
              );
            }}
          >
            <input
              value={novaLinha}
              onChange={(e) => setNovaLinha(e.target.value)}
              placeholder="Nova linha no topo do Diário…"
              className={inputCls}
            />
            <button className={btnPrimary} disabled={dia.isPending || !novaLinha.trim()}>
              Adicionar
            </button>
          </form>
        )}
        {dia.isError && <p className="text-xs text-red-500 mb-1">{mensagemErro(dia.error)}</p>}
        <ul className="space-y-1">
          {item.diario.map((l, i) => (
            <li key={i} className="text-xs text-slate-600 dark:text-slate-300">
              <span className="text-slate-400">{fmtDM(l.data)} · </span>
              {l.texto}
            </li>
          ))}
          {item.diario.length === 0 && <li className="text-xs text-slate-400">Sem registros.</li>}
        </ul>
      </section>

      <section>
        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
          Notas
        </h4>
        {notas ? (
          <Markdown text={notas} className="text-sm" />
        ) : (
          <p className="text-xs text-slate-400">{corpo.isLoading ? 'Carregando…' : 'Sem notas.'}</p>
        )}
        <p className="text-[11px] text-slate-400 mt-1">
          Somente leitura aqui; edite o arquivo para alterar.
        </p>
      </section>
      {mov.dialog}
    </div>
  );
}

/** Painel lateral do card (como o IssueModal): campos do front-matter, Diário e Notas. */
export function IntegracaoDrawer({
  item,
  todos,
  config,
  onClose,
  onIssueClick,
}: {
  item: Integracao;
  todos: Integracao[];
  config: IntegracoesConfig;
  onClose: () => void;
  onIssueClick: (id: number) => void;
}) {
  const [recarga, setRecarga] = useState(0);
  return (
    <div
      className="fixed inset-0 z-[60] flex justify-end modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <aside
        role="dialog"
        aria-label={`Integração ${item.plataforma}`}
        className="w-full max-w-lg h-full flex flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-700 shadow-2xl"
      >
        <header className="flex items-start gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100 truncate">
              {item.plataforma}
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              {item.id}
              {item.api ? ` · ${item.api}` : ''}
              {item.fase ? ` · ${FASE_LABEL[item.fase]}` : ''}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </header>
        {/* key só muda ao trocar de integração ou ao descartar o rascunho de propósito. */}
        <Formulario
          key={`${item.id}:${recarga}`}
          item={item}
          todos={todos}
          onReload={() => setRecarga((n) => n + 1)}
          config={config}
          onIssueClick={onIssueClick}
        />
      </aside>
    </div>
  );
}
