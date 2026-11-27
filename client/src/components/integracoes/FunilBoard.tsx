import { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { ChevronRight } from 'lucide-react';
import {
  FASE_LABEL,
  mensagemErro,
  useUpdateIntegracao,
  type Fase,
  type Integracao,
  type IntegracoesConfig,
} from '../../api/integracoes';
import { ordenarFila, planejarMovimento, type PlanoMovimento } from '../../utils/integracoes';
import { IntegracaoCard } from './IntegracaoCard';
import { btnGhost, btnPrimary, fmtDM, hojeISO, inputCls, Modal, somaDias } from './ui';

const COLUNAS: Fase[] = [
  'fila',
  'analise',
  'acesso',
  'sandbox',
  'desenvolvimento',
  'homologacao',
  'producao',
];

function Coluna({
  fase,
  itens,
  onOpen,
  fila,
}: {
  fase: Fase;
  itens: Integracao[];
  onOpen: (i: Integracao) => void;
  fila?: boolean;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: fase });
  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col w-60 flex-shrink-0 rounded-xl border bg-slate-100/70 dark:bg-slate-900/60 transition-colors ${
        isOver ? 'border-blue-500 bg-blue-500/5' : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      <div className="flex items-center justify-between px-3 py-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          {FASE_LABEL[fase]}
        </h3>
        <span className="text-xs text-slate-400">{itens.length}</span>
      </div>
      <div className="flex flex-col gap-2 px-2 pb-2 min-h-[4rem] max-h-[calc(100vh-17rem)] overflow-y-auto scrollbar-thin">
        {itens.map((i) => (
          <CardArrastavel key={i.id} item={i} onOpen={onOpen} compact={fila} />
        ))}
      </div>
    </div>
  );
}

function CardArrastavel({
  item,
  onOpen,
  compact,
}: {
  item: Integracao;
  onOpen: (i: Integracao) => void;
  compact?: boolean;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: item.id });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={isDragging ? 'opacity-40' : ''}
      data-testid={`card-${item.id}`}
    >
      <IntegracaoCard item={item} compact={compact} onClick={() => onOpen(item)} />
    </div>
  );
}

function Estacionadas({ itens, onOpen }: { itens: Integracao[]; onOpen: (i: Integracao) => void }) {
  const [aberto, setAberto] = useState(false);
  const { isOver, setNodeRef } = useDroppable({ id: 'estacionada' });
  return (
    <div
      ref={setNodeRef}
      className={`rounded-xl border px-3 py-2 ${isOver ? 'border-blue-500 bg-blue-500/5' : 'border-slate-200 dark:border-slate-800'}`}
    >
      <button
        onClick={() => setAberto((a) => !a)}
        className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400"
        aria-expanded={aberto}
      >
        <ChevronRight size={13} className={`transition-transform ${aberto ? 'rotate-90' : ''}`} />
        Estacionadas ({itens.length})
      </button>
      {aberto && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2 mt-2">
          {itens.map((i) => (
            <CardArrastavel key={i.id} item={i} onOpen={onOpen} />
          ))}
        </div>
      )}
    </div>
  );
}

interface Pendente {
  item: Integracao;
  fase: Fase;
  plano: PlanoMovimento;
}

/** Confirma estouro do limite e/ou pede a data de cobrança antes de gravar a mudança de fase. */
function MoveDialog({
  pendente,
  limite,
  onCancel,
  onConfirm,
  gravando,
  erro,
}: {
  pendente: Pendente;
  limite: number;
  onCancel: () => void;
  onConfirm: (cobrarEm?: string) => void;
  gravando: boolean;
  erro: string | null;
}) {
  const [data, setData] = useState(somaDias(hojeISO(), 7));
  const { item, fase, plano } = pendente;
  return (
    <Modal title={`Mover ${item.plataforma} para ${FASE_LABEL[fase]}`} onClose={onCancel}>
      <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
        {plano.estoura && (
          <p className="rounded-md bg-red-500/10 border border-red-500/40 px-3 py-2 text-red-600 dark:text-red-400">
            Isso passa do limite de {limite} ativas com a bola comigo. Confirma mesmo assim?
          </p>
        )}
        {plano.precisaData && (
          <label className="block">
            <span className="text-xs text-slate-500">
              A bola está com {item.bola_com}: quando cobrar? ({fmtDM(data)})
            </span>
            <input
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
              className={`${inputCls} mt-1`}
            />
          </label>
        )}
        {erro && <p className="text-xs text-red-500">{erro}</p>}
        <div className="flex justify-end gap-2">
          <button className={btnGhost} onClick={onCancel}>
            Cancelar
          </button>
          <button
            className={btnPrimary}
            disabled={gravando || (plano.precisaData && !data)}
            onClick={() => onConfirm(plano.precisaData ? data : undefined)}
          >
            Mover
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function FunilBoard({
  itens,
  todos,
  config,
  onOpen,
}: {
  /** Já filtradas pelo tipo escolhido. */
  itens: Integracao[];
  /** Todas (o limite de ativas vale para o portfólio inteiro, não só o filtro). */
  todos: Integracao[];
  config: IntegracoesConfig;
  onOpen: (i: Integracao) => void;
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));
  const upd = useUpdateIntegracao();
  const [ativo, setAtivo] = useState<Integracao | null>(null);
  const [pendente, setPendente] = useState<Pendente | null>(null);

  const comFase = useMemo(() => itens.filter((i) => i.fase && !i.erro), [itens]);
  const comErro = useMemo(() => itens.filter((i) => i.erro), [itens]);
  const porFase = (f: Fase) => comFase.filter((i) => i.fase === f);

  const gravar = (item: Integracao, fase: Fase, cobrarEm?: string) =>
    upd.mutateAsync(
      { item, fields: { fase, ...(cobrarEm ? { cobrar_em: cobrarEm } : {}) } },
      { onSuccess: () => setPendente(null) },
    );

  const onDragStart = (e: DragStartEvent) =>
    setAtivo(itens.find((i) => i.id === e.active.id) ?? null);

  const onDragEnd = (e: DragEndEvent) => {
    setAtivo(null);
    const item = itens.find((i) => i.id === e.active.id);
    const fase = e.over?.id as Fase | undefined;
    if (!item || !fase || item.fase === fase) return;
    const plano = planejarMovimento(todos, item, fase, config.limiteAtivas);
    if (plano.estoura || plano.precisaData) setPendente({ item, fase, plano });
    else gravar(item, fase).catch(() => undefined);
  };

  return (
    <>
      {comErro.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {comErro.map((i) => (
            <div key={i.id} className="w-60">
              <IntegracaoCard item={i} onClick={() => onOpen(i)} />
            </div>
          ))}
        </div>
      )}
      <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
        <div className="flex gap-3 overflow-x-auto pb-3 scrollbar-thin">
          {COLUNAS.map((f) => (
            <Coluna
              key={f}
              fase={f}
              fila={f === 'fila'}
              itens={f === 'fila' ? ordenarFila(porFase(f)) : porFase(f)}
              onOpen={onOpen}
            />
          ))}
        </div>
        <div className="mt-2">
          <Estacionadas itens={porFase('estacionada')} onOpen={onOpen} />
        </div>
        <DragOverlay>{ativo ? <IntegracaoCard item={ativo} /> : null}</DragOverlay>
      </DndContext>
      {upd.isError && !pendente && (
        <p className="mt-2 text-xs text-red-500">{mensagemErro(upd.error)}</p>
      )}
      {pendente && (
        <MoveDialog
          pendente={pendente}
          limite={config.limiteAtivas}
          gravando={upd.isPending}
          erro={upd.isError ? mensagemErro(upd.error) : null}
          onCancel={() => {
            upd.reset();
            setPendente(null);
          }}
          onConfirm={(d) => gravar(pendente.item, pendente.fase, d).catch(() => undefined)}
        />
      )}
    </>
  );
}
