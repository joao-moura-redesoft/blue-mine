import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Loader2, Plus, Settings, X } from 'lucide-react';
import {
  mensagemErro,
  setIntegracaoNotice,
  useCriarIntegracao,
  useIntegracaoNotice,
  useIntegracoes,
  type Integracao,
  type Tipo,
} from '../../api/integracoes';
import { AtencaoStrip } from './AtencaoStrip';
import { CobrancasList } from './CobrancasList';
import { FilaPriorizada } from './FilaPriorizada';
import { FunilBoard } from './FunilBoard';
import { IntegracaoDrawer } from './IntegracaoDrawer';
import { IntegracoesSettings } from './IntegracoesSettings';
import { MatrizTable } from './MatrizTable';
import { ResumoSemanal } from './ResumoSemanal';
import { btnGhost, btnPrimary, inputCls, Modal } from './ui';

type Aba = 'funil' | 'cobrancas' | 'fila' | 'matriz' | 'resumo' | 'config';
type FiltroTipo = 'todas' | Tipo;

function NovaIntegracao({ onClose }: { onClose: () => void }) {
  const criar = useCriarIntegracao();
  const [plataforma, setPlataforma] = useState('');
  const [redmine, setRedmine] = useState('');
  const [tipo, setTipo] = useState<Tipo>('marketplace');
  const slug = useMemo(() => {
    const base = plataforma
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 40);
    return base ? `${base}${redmine ? `-${redmine}` : ''}` : '';
  }, [plataforma, redmine]);
  return (
    <Modal title="Nova integração (entra na Fila)" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          criar.mutate(
            {
              id: slug,
              plataforma: plataforma.trim(),
              tipo,
              ...(redmine ? { redmine: Number(redmine) } : {}),
            },
            { onSuccess: onClose },
          );
        }}
      >
        <input
          autoFocus
          value={plataforma}
          onChange={(e) => setPlataforma(e.target.value)}
          placeholder="Plataforma (ex.: Shopee)"
          className={inputCls}
        />
        <div className="grid grid-cols-2 gap-3">
          <input
            value={redmine}
            onChange={(e) => setRedmine(e.target.value.replace(/\D/g, ''))}
            placeholder="# Redmine (opcional)"
            className={inputCls}
          />
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value as Tipo)}
            className={inputCls}
          >
            <option value="marketplace">Marketplace</option>
            <option value="food">Food (delivery)</option>
          </select>
        </div>
        <p className="text-[11px] text-slate-400">
          Cria a pasta <code>{slug || '…'}</code> com um ESTADO.md na raiz configurada.
        </p>
        {criar.isError && <p className="text-xs text-red-500">{mensagemErro(criar.error)}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancelar
          </button>
          <button className={btnPrimary} disabled={!slug || !plataforma.trim() || criar.isPending}>
            Criar
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Indicador({
  rotulo,
  valor,
  cor,
}: {
  rotulo: string;
  valor: string | number;
  cor?: string;
}) {
  return (
    <span className="text-xs text-slate-500 dark:text-slate-400">
      {rotulo}: <b className={cor ?? 'text-slate-800 dark:text-slate-100'}>{valor}</b>
    </span>
  );
}

export function IntegracoesView({ onIssueClick }: { onIssueClick: (id: number) => void }) {
  const { data, isLoading, isError, error } = useIntegracoes();
  const notice = useIntegracaoNotice();
  const [aba, setAba] = useState<Aba>('funil');
  const [tipo, setTipo] = useState<FiltroTipo>('todas');
  const [novo, setNovo] = useState(false);
  const [params, setParams] = useSearchParams();

  const todos = useMemo(() => data?.itens ?? [], [data]);
  const filtradas = useMemo(
    () => (tipo === 'todas' ? todos : todos.filter((i) => i.tipo === tipo)),
    [todos, tipo],
  );
  // O drawer segue o id da URL (?abrir=): é por onde o selo do kanban e o Meu Dia chegam aqui.
  const abertoId = params.get('abrir');
  const aberto = todos.find((i) => i.id === abertoId) ?? null;
  const abrir = (i: Integracao) => setParams({ abrir: i.id }, { replace: true });
  const fechar = () => setParams({}, { replace: true });

  const cobrancas = filtradas.filter((i) => i.calc.cobranca);
  // Mesmo critério do selo da barra lateral: só vencidas e de hoje.
  const urgentes = cobrancas.filter(
    (i) =>
      i.calc.cobranca === 'vencida' || i.calc.cobranca === 'hoje' || i.calc.cobranca === 'sem_data',
  ).length;
  const semAba: { id: Aba; label: string; n?: number }[] = [
    { id: 'funil', label: 'Funil' },
    { id: 'cobrancas', label: 'Cobranças', n: urgentes },
    { id: 'fila', label: 'Fila' },
    { id: 'matriz', label: 'Matriz' },
    { id: 'resumo', label: 'Resumo' },
  ];
  const r = data?.resumo;
  const estourou = !!r && r.ativasComigo > r.limiteAtivas;

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-400 p-8">
        <Loader2 size={16} className="animate-spin" /> Carregando integrações…
      </div>
    );
  }
  if (isError || !data) {
    return <p className="p-8 text-sm text-red-500">{mensagemErro(error)}</p>;
  }

  return (
    <div className="flex flex-col gap-3 min-h-0">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold text-slate-800 dark:text-slate-100 mr-2">
          Integrações
        </h1>
        <nav className="flex items-center gap-1" aria-label="Seções">
          {semAba.map((a) => (
            <button
              key={a.id}
              onClick={() => setAba(a.id)}
              className={`px-3 py-1.5 rounded-md text-sm transition-colors ${
                aba === a.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {a.label}
              {a.n ? (
                <span
                  className={`ml-1.5 text-[11px] rounded-full px-1.5 py-0.5 ${
                    aba === a.id ? 'bg-white/25' : 'bg-red-500/15 text-red-600 dark:text-red-400'
                  }`}
                >
                  {a.n}
                </span>
              ) : null}
            </button>
          ))}
        </nav>
        <div className="flex-1" />
        <div className="flex rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden text-xs">
          {(
            [
              ['food', 'Food'],
              ['marketplace', 'Marketplace'],
              ['todas', 'Todas'],
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              onClick={() => setTipo(v)}
              className={`px-2.5 py-1.5 ${
                tipo === v
                  ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {l}
            </button>
          ))}
        </div>
        <button className={btnGhost} onClick={() => setNovo(true)}>
          <Plus size={13} /> Nova
        </button>
        <button
          className={btnGhost}
          onClick={() => setAba('config')}
          aria-label="Configurações das integrações"
          title="Configurações"
        >
          <Settings size={13} />
        </button>
      </div>

      {r && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <Indicador
            rotulo="Ativas comigo"
            valor={`${r.ativasComigo}/${r.limiteAtivas}`}
            cor={estourou ? 'text-red-500' : undefined}
          />
          <Indicador rotulo="Esperando parceiro" valor={r.esperandoParceiro} />
          <Indicador rotulo="Interno" valor={r.interno} />
          <Indicador
            rotulo="Vencidas"
            valor={r.vencidas}
            cor={r.vencidas ? 'text-red-500' : undefined}
          />
          {r.comErro > 0 && <Indicador rotulo="Com erro" valor={r.comErro} cor="text-red-500" />}
          {!data.redmineOk && (
            <span
              className="text-[11px] text-slate-400"
              title="Sem o Redmine não há aviso de divergência de status"
            >
              Redmine indisponível
            </span>
          )}
        </div>
      )}

      <AtencaoStrip
        itens={todos}
        limite={data.config.limiteAtivas}
        onOpen={(id) => setParams({ abrir: id }, { replace: true })}
      />

      {notice && (
        <div className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          <AlertTriangle size={14} /> {notice}
          <button
            className="ml-auto"
            onClick={() => setIntegracaoNotice(null)}
            aria-label="Dispensar"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {data.erroRaiz && aba !== 'config' && (
        <div className="rounded-md border border-slate-300 dark:border-slate-700 px-3 py-3 text-sm text-slate-600 dark:text-slate-300">
          {data.erroRaiz}.{' '}
          <button className="text-blue-600 underline" onClick={() => setAba('config')}>
            Configurar a pasta raiz
          </button>
        </div>
      )}

      <div className="min-h-0">
        {aba === 'funil' && (
          <FunilBoard itens={filtradas} todos={todos} config={data.config} onOpen={abrir} />
        )}
        {aba === 'cobrancas' && <CobrancasList itens={cobrancas} onOpen={abrir} />}
        {aba === 'fila' && (
          <FilaPriorizada itens={filtradas} todos={todos} config={data.config} onOpen={abrir} />
        )}
        {aba === 'matriz' && <MatrizTable itens={filtradas} onOpen={abrir} />}
        {aba === 'resumo' && <ResumoSemanal itens={todos} config={data.config} />}
        {aba === 'config' && <IntegracoesSettings config={data.config} erroRaiz={data.erroRaiz} />}
      </div>

      {aberto && (
        <IntegracaoDrawer
          item={aberto}
          todos={todos}
          config={data.config}
          onClose={fechar}
          onIssueClick={onIssueClick}
        />
      )}
      {novo && <NovaIntegracao onClose={() => setNovo(false)} />}
    </div>
  );
}
