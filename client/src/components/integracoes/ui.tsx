import type { ReactNode } from 'react';
import type { Bola, Faixa, Integracao } from '../../api/integracoes';

/** AAAA-MM-DD → dd/mm. */
export function fmtDM(iso?: string | null): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

/** Hoje como AAAA-MM-DD no fuso local (as datas dos arquivos não têm hora). */
export function hojeISO(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function somaDias(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return hojeISO(new Date(y, m - 1, d + n));
}

const BOLA_CLS: Record<Bola, string> = {
  eu: 'bg-blue-600 text-white border-blue-600',
  parceiro: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/40',
  interno: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/40',
};

export function BolaBadge({ bola }: { bola: Bola | null }) {
  if (!bola) return null;
  return (
    <span
      className={`inline-flex items-center text-[10px] font-semibold uppercase tracking-wide leading-none px-1.5 py-1 rounded-full border ${BOLA_CLS[bola]}`}
      title={`Bola com: ${bola}`}
    >
      {bola}
    </span>
  );
}

const FAIXA_TXT: Record<Faixa, string> = {
  vencida: 'text-red-600 dark:text-red-400 font-semibold',
  hoje: 'text-amber-600 dark:text-amber-400 font-semibold',
  semana: 'text-slate-600 dark:text-slate-300',
  depois: 'text-slate-500 dark:text-slate-400',
  sem_data: 'text-red-600 dark:text-red-400 font-semibold',
};

/** "cobrar 01/12" com a cor da faixa (vermelho vencida, âmbar hoje). */
export function CobrarEm({ item }: { item: Integracao }) {
  const faixa = item.calc.cobranca;
  if (!faixa) return null;
  return (
    <span className={`text-[11px] ${FAIXA_TXT[faixa]}`}>
      {faixa === 'sem_data' ? 'sem data de cobrança' : `cobrar ${fmtDM(item.cobrar_em)}`}
      {faixa === 'vencida' && ' · vencida'}
      {faixa === 'hoje' && ' · hoje'}
    </span>
  );
}

const DIAS_CLS = [
  'text-slate-400',
  'text-amber-600 dark:text-amber-400',
  'text-red-600 dark:text-red-400',
];

export function DiasNaFase({ item }: { item: Integracao }) {
  const d = item.calc.diasNaFase;
  if (d == null) return null;
  return (
    <span className={`text-[11px] ${DIAS_CLS[item.calc.alertaDias]}`}>
      {d === 0 ? 'entrou hoje' : `${d} ${d === 1 ? 'dia' : 'dias'} na fase`}
    </span>
  );
}

export const inputCls =
  'w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50';

export const btnPrimary =
  'inline-flex items-center gap-1.5 rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium px-3 py-1.5 transition-colors';
export const btnGhost =
  'inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium px-3 py-1.5 transition-colors';

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-label={title}
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-xl">
        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 mb-3">{title}</h3>
        {children}
      </div>
    </div>
  );
}

/** Aviso de erro de gravação/arquivo. */
export function ErroBadge({ msg }: { msg: string }) {
  return (
    <span
      className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-1 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/40"
      title={msg}
    >
      arquivo com erro
    </span>
  );
}
