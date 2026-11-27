import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown } from 'lucide-react';
import type { Integracao } from '../../api/integracoes';
import { calcularAtencao, type NivelAtencao } from '../../utils/integracoes';
import { hojeISO } from './ui';

const COR: Record<NivelAtencao, string> = {
  critico: 'border-red-500/50 bg-red-500/10 text-red-700 dark:text-red-300',
  aviso: 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  info: 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300',
};

const VISIVEIS = 6;

/** "O que precisa de você": o que está vencido, parado, com erro ou na sua mão, do mais grave ao menos. */
export function AtencaoStrip({
  itens,
  limite,
  onOpen,
}: {
  itens: Integracao[];
  limite: number;
  onOpen: (id: string) => void;
}) {
  const [todos, setTodos] = useState(false);
  const lista = useMemo(() => calcularAtencao(itens, limite, hojeISO()), [itens, limite]);
  if (!lista.length) return null;
  const mostrar = todos ? lista : lista.slice(0, VISIVEIS);
  const resto = lista.length - mostrar.length;
  return (
    <section
      aria-label="Precisa de você"
      className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 px-3 py-2"
    >
      <span className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">
        <AlertTriangle size={13} className="text-amber-500" /> Precisa de você
      </span>
      {mostrar.map((a, n) => (
        <button
          key={`${a.id}-${n}`}
          disabled={!a.id}
          onClick={() => a.id && onOpen(a.id)}
          className={`text-[11px] rounded-full border px-2 py-1 leading-none ${COR[a.nivel]} ${a.id ? 'hover:brightness-110' : 'cursor-default'}`}
        >
          {a.texto}
        </button>
      ))}
      {(resto > 0 || todos) && (
        <button
          onClick={() => setTodos((t) => !t)}
          className="flex items-center gap-0.5 text-[11px] text-slate-500 hover:text-slate-300"
        >
          {todos ? 'menos' : `+${resto}`}
          <ChevronDown size={11} className={todos ? 'rotate-180' : ''} />
        </button>
      )}
    </section>
  );
}
