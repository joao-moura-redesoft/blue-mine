import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  mensagemErro,
  useGravando,
  useUpdateIntegracao,
  type Integracao,
  type IntegracoesConfig,
  type Prioridade,
} from '../../api/integracoes';
import { ordenarFila, planejarMovimento } from '../../utils/integracoes';
import { btnGhost, btnPrimary, Modal } from './ui';

const CAMPOS: { key: keyof Prioridade; label: string; dica: string }[] = [
  { key: 'demanda', label: 'Demanda', dica: 'Clientes pedindo (peso 2)' },
  { key: 'abertura_api', label: 'Abertura API', dica: 'Facilidade de acesso/documentação' },
  { key: 'esforco', label: 'Esforço', dica: '1 = pouco, 5 = muito (entra como 6 − esforço)' },
];

function Nota({ item, campo }: { item: Integracao; campo: keyof Prioridade }) {
  const upd = useUpdateIntegracao();
  const gravando = useGravando();
  const atual = item.prioridade?.[campo] ?? '';
  return (
    <select
      value={atual}
      disabled={gravando}
      onChange={(e) =>
        upd.mutate({
          item,
          fields: {
            prioridade: { [campo]: e.target.value === '' ? null : Number(e.target.value) },
          },
        })
      }
      className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-slate-100 px-1 py-0.5 w-14"
      aria-label={`${campo} de ${item.plataforma}`}
    >
      <option value="">—</option>
      {[1, 2, 3, 4, 5].map((n) => (
        <option key={n} value={n}>
          {n}
        </option>
      ))}
    </select>
  );
}

export function FilaPriorizada({
  itens,
  todos,
  config,
  onOpen,
}: {
  itens: Integracao[];
  todos: Integracao[];
  config: IntegracoesConfig;
  onOpen: (i: Integracao) => void;
}) {
  const fila = ordenarFila(itens.filter((i) => i.fase === 'fila' && !i.erro));
  const upd = useUpdateIntegracao();
  const [confirmar, setConfirmar] = useState<Integracao | null>(null);

  const puxar = (item: Integracao) =>
    upd.mutate({ item, fields: { fase: 'analise' } }, { onSuccess: () => setConfirmar(null) });

  const clicarPuxar = (item: Integracao) => {
    const plano = planejarMovimento(todos, item, 'analise', config.limiteAtivas);
    if (plano.estoura) setConfirmar(item);
    else puxar(item);
  };

  if (!fila.length) {
    return <p className="text-sm text-slate-400 py-6 text-center">A fila está vazia.</p>;
  }
  return (
    <>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
        score = 2·demanda + abertura da API + (6 − esforço), máximo 20. Edite as notas direto na
        linha.
      </p>
      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <th className="px-3 py-2 w-10">#</th>
              <th className="px-3 py-2">Integração</th>
              {CAMPOS.map((c) => (
                <th key={c.key} className="px-3 py-2" title={c.dica}>
                  {c.label}
                </th>
              ))}
              <th className="px-3 py-2">Score</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {fila.map((i, n) => (
              <tr key={i.id}>
                <td className="px-3 py-2 text-slate-400">{n + 1}</td>
                <td className="px-3 py-2">
                  <button
                    onClick={() => onOpen(i)}
                    className="font-medium text-slate-800 dark:text-slate-100 hover:text-blue-600"
                  >
                    {i.plataforma}
                  </button>
                  {i.redmine != null && (
                    <span className="text-[11px] text-slate-400 ml-1.5">#{i.redmine}</span>
                  )}
                </td>
                {CAMPOS.map((c) => (
                  <td key={c.key} className="px-3 py-2">
                    <Nota item={i} campo={c.key} />
                  </td>
                ))}
                <td className="px-3 py-2 font-semibold text-slate-700 dark:text-slate-200">
                  {i.calc.score != null ? (
                    `★ ${i.calc.score}`
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="px-3 py-2 text-right">
                  <button
                    className={btnGhost}
                    onClick={() => clicarPuxar(i)}
                    disabled={upd.isPending}
                  >
                    <ArrowUpRight size={12} /> Puxar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {upd.isError && !confirmar && (
        <p className="mt-2 text-xs text-red-500">{mensagemErro(upd.error)}</p>
      )}
      {confirmar && (
        <Modal title={`Puxar ${confirmar.plataforma}?`} onClose={() => setConfirmar(null)}>
          <p className="text-sm text-slate-600 dark:text-slate-300 mb-3">
            Já há {config.limiteAtivas} ativas com a bola comigo. Puxar mais uma estoura o limite.
          </p>
          <div className="flex justify-end gap-2">
            <button className={btnGhost} onClick={() => setConfirmar(null)}>
              Cancelar
            </button>
            <button className={btnPrimary} onClick={() => puxar(confirmar)}>
              Puxar mesmo assim
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
