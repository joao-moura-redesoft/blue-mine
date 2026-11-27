import { useState } from 'react';
import {
  MATRIZ_CHAVES,
  mensagemErro,
  useGravando,
  useUpdateIntegracao,
  type Integracao,
} from '../../api/integracoes';

const TITULO: Record<string, string> = {
  auth: 'Auth',
  pedidos: 'Pedidos',
  catalogo: 'Catálogo',
  nota_fiscal: 'Nota fiscal',
  logistica: 'Logística',
  sandbox: 'Sandbox',
};

function Celula({ item, chave }: { item: Integracao; chave: string }) {
  const upd = useUpdateIntegracao();
  const gravando = useGravando();
  const valor = item.matriz?.[chave] ?? '';
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState(valor);

  const salvar = () => {
    setEditando(false);
    if (rascunho.trim() === String(valor) || gravando) return;
    upd.mutate({ item, fields: { matriz: { [chave]: rascunho.trim() } } });
  };

  if (editando) {
    return (
      <input
        autoFocus
        value={rascunho}
        onChange={(e) => setRascunho(e.target.value)}
        onBlur={salvar}
        onKeyDown={(e) => {
          if (e.key === 'Enter') salvar();
          if (e.key === 'Escape') setEditando(false);
        }}
        className="w-full min-w-[8rem] rounded border border-blue-500 bg-white dark:bg-slate-900 px-1.5 py-1 text-xs text-slate-800 dark:text-slate-100 focus:outline-none"
      />
    );
  }
  const desconhecido = !valor || valor === '?';
  return (
    <button
      onClick={() => {
        setRascunho(String(valor));
        setEditando(true);
      }}
      title={upd.isError ? mensagemErro(upd.error) : 'Clique para editar'}
      className={`w-full text-left text-xs rounded px-1.5 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 ${
        desconhecido ? 'text-slate-400 dark:text-slate-600' : 'text-slate-700 dark:text-slate-200'
      } ${upd.isError ? 'ring-1 ring-red-500' : ''}`}
    >
      {desconhecido ? '?' : valor}
    </button>
  );
}

export function MatrizTable({
  itens,
  onOpen,
}: {
  itens: Integracao[];
  onOpen: (i: Integracao) => void;
}) {
  const lista = itens.filter((i) => !i.erro);
  return (
    <>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
        Compare as integrações e reaproveite padrões. “?” = ainda não sabido. Clique numa célula
        para editar.
      </p>
      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <th className="px-3 py-2 sticky left-0 bg-white dark:bg-slate-900">Integração</th>
              {MATRIZ_CHAVES.map((k) => (
                <th key={k} className="px-2 py-2">
                  {TITULO[k]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {lista.map((i) => (
              <tr key={i.id}>
                <td className="px-3 py-1.5 sticky left-0 bg-white dark:bg-slate-900 whitespace-nowrap">
                  <button
                    onClick={() => onOpen(i)}
                    className="font-medium text-slate-800 dark:text-slate-100 hover:text-blue-600"
                  >
                    {i.plataforma}
                  </button>
                </td>
                {MATRIZ_CHAVES.map((k) => (
                  <td key={k} className="px-1 py-1 align-top">
                    <Celula key={`${i.id}-${k}-${i.mtime}`} item={i} chave={k} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
