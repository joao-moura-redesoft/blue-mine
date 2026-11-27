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
  type Fase,
  type Integracao,
  type IntegracoesConfig,
} from '../../api/integracoes';
import { ordenarFila } from '../../utils/integracoes';
import { IntegracaoCard } from './IntegracaoCard';
import { useMovimento } from './MoveDialog';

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
  const mov = useMovimento(todos, config);
  const [ativo, setAtivo] = useState<Integracao | null>(null);

  const comFase = useMemo(() => itens.filter((i) => i.fase && !i.erro), [itens]);
  const comErro = useMemo(() => itens.filter((i) => i.erro), [itens]);
  const porFase = (f: Fase) => comFase.filter((i) => i.fase === f);

  const onDragStart = (e: DragStartEvent) =>
    setAtivo(itens.find((i) => i.id === e.active.id) ?? null);

  const onDragEnd = (e: DragEndEvent) => {
    setAtivo(null);
    const item = itens.find((i) => i.id === e.active.id);
    const fase = e.over?.id as Fase | undefined;
    if (!item || !fase || item.fase === fase) return;
    mov.pedir(item, { fase });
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
      {mov.erro && <p className="mt-2 text-xs text-red-500">{mov.erro}</p>}
      {mov.dialog}
    </>
  );
}
