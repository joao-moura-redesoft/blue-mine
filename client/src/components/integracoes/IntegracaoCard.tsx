import { AlertTriangle } from 'lucide-react';
import type { Integracao } from '../../api/integracoes';
import { BolaBadge, CobrarEm, DiasNaFase, ErroBadge } from './ui';

/** Cartão de uma integração (Funil). Só apresentação; o arrastar fica no FunilBoard. */
export function IntegracaoCard({
  item,
  onClick,
  compact = false,
}: {
  item: Integracao;
  onClick?: () => void;
  compact?: boolean;
}) {
  const faixa = item.calc.cobranca;
  const borda =
    item.erro || faixa === 'vencida' || faixa === 'sem_data'
      ? 'border-red-500/60'
      : 'border-slate-200 dark:border-slate-700';
  return (
    <div
      onClick={onClick}
      className={`rounded-lg border ${borda} bg-white dark:bg-slate-800/80 p-2.5 text-left cursor-pointer hover:border-blue-400 dark:hover:border-blue-500 transition-colors`}
    >
      <div className="flex items-start gap-2">
        <p className="flex-1 min-w-0 text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
          {item.plataforma}
        </p>
        {item.divergencia && (
          <span title={item.divergencia} className="text-amber-500 flex-shrink-0">
            <AlertTriangle size={13} />
          </span>
        )}
      </div>
      <div className="flex items-center flex-wrap gap-1.5 mt-1">
        {item.redmine != null && (
          <span className="text-[11px] text-slate-400">#{item.redmine}</span>
        )}
        <BolaBadge bola={item.bola_com} />
        {item.erro && <ErroBadge msg={item.erro} />}
        {compact && item.calc.score != null && (
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            ★ {item.calc.score}
          </span>
        )}
      </div>
      {!compact && (
        <>
          {item.aguardando && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-1">
              {item.aguardando}
            </p>
          )}
          <div className="flex items-center justify-between gap-2 mt-1">
            <CobrarEm item={item} />
            <DiasNaFase item={item} />
          </div>
          {item.erro && <p className="text-[11px] text-red-500 mt-1 line-clamp-2">{item.erro}</p>}
        </>
      )}
    </div>
  );
}
