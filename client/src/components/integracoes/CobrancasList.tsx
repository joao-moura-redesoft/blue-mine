import { useState } from 'react';
import { Check, MessageSquareReply, Megaphone } from 'lucide-react';
import { mensagemErro, useCobranca, type Faixa, type Integracao } from '../../api/integracoes';
import { diasDeAtraso } from '../../utils/integracoes';
import { BolaBadge, btnGhost, btnPrimary, fmtDM, hojeISO, inputCls, somaDias } from './ui';

const GRUPOS: { faixa: Faixa; titulo: string; cor: string }[] = [
  { faixa: 'vencida', titulo: 'Vencidas', cor: 'text-red-600 dark:text-red-400' },
  { faixa: 'hoje', titulo: 'Hoje', cor: 'text-amber-600 dark:text-amber-400' },
  { faixa: 'semana', titulo: 'Esta semana', cor: 'text-slate-600 dark:text-slate-300' },
  { faixa: 'depois', titulo: 'Depois', cor: 'text-slate-500 dark:text-slate-400' },
  { faixa: 'sem_data', titulo: 'Sem data (erro)', cor: 'text-red-600 dark:text-red-400' },
];

type Modo = 'cobrei' | 'respondeu';

function Linha({ item, onOpen }: { item: Integracao; onOpen?: (i: Integracao) => void }) {
  const [modo, setModo] = useState<Modo | null>(null);
  const [data, setData] = useState(somaDias(hojeISO(), 3));
  const [texto, setTexto] = useState('');
  const cob = useCobranca();

  const fechar = () => {
    setModo(null);
    setTexto('');
    cob.reset();
  };

  // Adiar sem conversa: nova data a partir de hoje e uma linha no Diário.
  const adiar = (dias: number) => {
    const nova = somaDias(hojeISO(), dias);
    cob.mutate({
      item,
      fields: { cobrar_em: nova },
      texto: `Cobrança adiada para ${fmtDM(nova)}.`,
    });
  };

  const atraso = diasDeAtraso(item.cobrar_em, hojeISO());

  const confirmar = () => {
    if (!texto.trim() && modo === 'respondeu') return;
    const fields =
      modo === 'cobrei' ? { cobrar_em: data } : { bola_com: 'eu' as const, cobrar_em: null };
    const msg = modo === 'cobrei' ? texto.trim() || 'Cobrado.' : `Respondeu: ${texto.trim()}`;
    cob.mutate({ item, fields, texto: msg }, { onSuccess: fechar });
  };

  return (
    <li className="px-3 py-2.5">
      <div className="flex items-center gap-2">
        <button
          onClick={() => onOpen?.(item)}
          className="flex-1 min-w-0 text-left"
          title="Abrir integração"
        >
          <span className="text-sm font-medium text-slate-800 dark:text-slate-100 hover:text-blue-600">
            {item.plataforma}
          </span>
          {item.redmine != null && (
            <span className="text-[11px] text-slate-400 ml-1.5">#{item.redmine}</span>
          )}
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {item.aguardando || '—'}
          </p>
        </button>
        <BolaBadge bola={item.bola_com} />
        <span className="text-xs text-slate-500 min-w-[4.5rem] text-right">
          {fmtDM(item.cobrar_em)}
          {atraso != null && atraso > 0 && (
            <span className="block text-[10px] text-red-500">há {atraso} d</span>
          )}
        </span>
        <span
          className="flex rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden"
          title="Adiar a cobrança"
        >
          {[1, 3, 7].map((d) => (
            <button
              key={d}
              disabled={cob.isPending}
              onClick={() => adiar(d)}
              className="px-1.5 py-1 text-[11px] text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              aria-label={`Adiar ${d} dia${d > 1 ? 's' : ''}`}
            >
              +{d}d
            </button>
          ))}
        </span>
        <button className={btnGhost} onClick={() => setModo('cobrei')}>
          <Megaphone size={12} /> Cobrei hoje
        </button>
        <button className={btnGhost} onClick={() => setModo('respondeu')}>
          <MessageSquareReply size={12} /> Respondeu
        </button>
      </div>
      {modo && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-slate-100 dark:bg-slate-800/70 p-2">
          {modo === 'cobrei' && (
            <label className="text-xs text-slate-500 flex items-center gap-1">
              Nova data
              <input
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
                className={`${inputCls} !w-auto`}
              />
            </label>
          )}
          <input
            autoFocus
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && confirmar()}
            placeholder={modo === 'cobrei' ? 'O que foi dito (opcional)' : 'O que responderam?'}
            className={`${inputCls} flex-1 min-w-[12rem]`}
          />
          <button
            className={btnPrimary}
            disabled={cob.isPending || (modo === 'cobrei' && !data)}
            onClick={confirmar}
          >
            <Check size={12} /> Gravar no Diário
          </button>
          <button className={btnGhost} onClick={fechar}>
            Cancelar
          </button>
          {cob.isError && <p className="w-full text-xs text-red-500">{mensagemErro(cob.error)}</p>}
        </div>
      )}
    </li>
  );
}

/** Integrações com a bola fora de mim, por faixa de cobrança. Reusada no Meu Dia (faixas = Vencidas + Hoje). */
export function CobrancasList({
  itens,
  faixas,
  onOpen,
  vazio = 'Nada a cobrar. 🎉',
}: {
  itens: Integracao[];
  faixas?: Faixa[];
  onOpen?: (i: Integracao) => void;
  vazio?: string;
}) {
  const grupos = GRUPOS.filter((g) => !faixas || faixas.includes(g.faixa))
    .map((g) => ({
      ...g,
      itens: itens
        .filter((i) => i.calc.cobranca === g.faixa)
        .sort((a, b) => (a.cobrar_em ?? '').localeCompare(b.cobrar_em ?? '')),
    }))
    .filter((g) => g.itens.length);

  if (!grupos.length) return <p className="text-sm text-slate-400 py-6 text-center">{vazio}</p>;
  return (
    <div className="space-y-4">
      {grupos.map((g) => (
        <section key={g.faixa}>
          <h3 className={`text-xs font-semibold uppercase tracking-wide mb-1.5 ${g.cor}`}>
            {g.titulo} <span className="text-slate-400 font-normal">({g.itens.length})</span>
          </h3>
          <ul className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
            {g.itens.map((i) => (
              <Linha key={i.id} item={i} onOpen={onOpen} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
