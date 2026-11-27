import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Check } from 'lucide-react';
import type { Integracao, IntegracoesConfig } from '../../api/integracoes';
import { gerarResumo, inicioDaSemana } from '../../utils/integracoes';
import { btnGhost, fmtDM, hojeISO, somaDias } from './ui';

/** Resumo semanal em Markdown, gerado por regra (sem IA), para colar onde precisar. */
export function ResumoSemanal({
  itens,
  config,
}: {
  itens: Integracao[];
  config: IntegracoesConfig;
}) {
  const hoje = hojeISO();
  const [segunda, setSegunda] = useState(() => inicioDaSemana(hoje));
  const [copiado, setCopiado] = useState(false);
  const texto = useMemo(() => gerarResumo(itens, segunda, config), [itens, segunda, config]);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* sem permissão de área de transferência: o texto continua selecionável */
    }
  };

  return (
    <div className="max-w-3xl">
      <div className="flex items-center gap-2 mb-3">
        <button
          className={btnGhost}
          onClick={() => setSegunda(somaDias(segunda, -7))}
          aria-label="Semana anterior"
        >
          <ChevronLeft size={13} />
        </button>
        <span className="text-sm text-slate-700 dark:text-slate-200 min-w-[10rem] text-center">
          {fmtDM(segunda)} a {fmtDM(somaDias(segunda, 6))}
        </span>
        <button
          className={btnGhost}
          onClick={() => setSegunda(somaDias(segunda, 7))}
          aria-label="Próxima semana"
        >
          <ChevronRight size={13} />
        </button>
        <button className={btnGhost} onClick={() => setSegunda(inicioDaSemana(hoje))}>
          Esta semana
        </button>
        <div className="flex-1" />
        <button className={btnGhost} onClick={copiar}>
          {copiado ? <Check size={12} /> : <Copy size={12} />} {copiado ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 text-sm text-slate-700 dark:text-slate-200 font-sans">
        {texto}
      </pre>
    </div>
  );
}
