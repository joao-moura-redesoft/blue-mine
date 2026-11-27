import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { Plug } from 'lucide-react';
import { FASE_LABEL, useIntegracoes } from '../../api/integracoes';

/**
 * Selo `fase · bola` nos cards de Minhas Tarefas cujo número aparece em algum
 * ESTADO.md. Vai por contexto (e não por prop) para não quebrar a memoização do
 * IssueCard: o valor só muda quando uma integração muda de verdade.
 */
interface Selo {
  id: string;
  texto: string;
}
const Ctx = createContext<ReadonlyMap<number, Selo>>(new Map());

export function IntegracaoSeloProvider({ children }: { children: ReactNode }) {
  const { data } = useIntegracoes();
  const mapa = useMemo(() => {
    const m = new Map<number, Selo>();
    for (const i of data?.itens ?? []) {
      if (i.redmine != null && i.fase && !i.erro) {
        m.set(i.redmine, {
          id: i.id,
          texto: `${FASE_LABEL[i.fase].toLowerCase()} · ${i.bola_com}`,
        });
      }
    }
    return m;
  }, [data]);
  return <Ctx.Provider value={mapa}>{children}</Ctx.Provider>;
}

/** Selo do card da tarefa `issueId`, ou nada se ela não é uma integração. */
export function IntegracaoSelo({ issueId }: { issueId: number }) {
  const selo = useContext(Ctx).get(issueId);
  if (!selo) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        window.dispatchEvent(
          new CustomEvent('bluemine:navigate', { detail: `/integracoes?abrir=${selo.id}` }),
        );
      }}
      onPointerDown={(e) => e.stopPropagation()}
      title="Abrir na Central de Integrações"
      className="inline-flex items-center gap-1 max-w-full text-[10px] font-medium leading-none px-1.5 py-1 rounded-full border border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300"
    >
      <Plug size={9} className="flex-shrink-0" />
      <span className="truncate">{selo.texto}</span>
    </button>
  );
}
