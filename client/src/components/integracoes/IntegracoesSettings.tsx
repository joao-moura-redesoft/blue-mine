import { useState } from 'react';
import { mensagemErro, useIntegracoesConfig, type IntegracoesConfig } from '../../api/integracoes';
import { btnPrimary, inputCls } from './ui';

/** Pasta raiz dos ESTADO.md, limite de ativas e dias de alerta. */
export function IntegracoesSettings({
  config,
  erroRaiz,
}: {
  config: IntegracoesConfig;
  erroRaiz: string | null;
}) {
  const [raiz, setRaiz] = useState(config.raiz);
  const [limite, setLimite] = useState(String(config.limiteAtivas));
  const [d1, setD1] = useState(String(config.diasAlerta[0]));
  const [d2, setD2] = useState(String(config.diasAlerta[1]));
  const save = useIntegracoesConfig();

  return (
    <form
      className="max-w-xl space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({
          raiz,
          limiteAtivas: Number(limite),
          diasAlerta: [Number(d1), Number(d2)],
        });
      }}
    >
      <label className="block">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Pasta raiz das integrações
        </span>
        <input
          value={raiz}
          onChange={(e) => setRaiz(e.target.value)}
          placeholder="C:\Users\...\mcp-server\mcp-server"
          className={`${inputCls} mt-1 font-mono`}
        />
        <span className="text-[11px] text-slate-400">
          Cada integração é uma subpasta com um ESTADO.md (ex.: zedelivery-97477/ESTADO.md).
        </span>
        {erroRaiz && <p className="text-xs text-red-500 mt-1">{erroRaiz}</p>}
      </label>
      <div className="grid grid-cols-3 gap-3">
        <label className="block">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Limite de ativas comigo
          </span>
          <input
            type="number"
            min={1}
            max={50}
            value={limite}
            onChange={(e) => setLimite(e.target.value)}
            className={`${inputCls} mt-1`}
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Alerta âmbar (dias na fase)
          </span>
          <input
            type="number"
            min={0}
            value={d1}
            onChange={(e) => setD1(e.target.value)}
            className={`${inputCls} mt-1`}
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Alerta vermelho (dias)
          </span>
          <input
            type="number"
            min={1}
            value={d2}
            onChange={(e) => setD2(e.target.value)}
            className={`${inputCls} mt-1`}
          />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" className={btnPrimary} disabled={save.isPending}>
          Salvar
        </button>
        {save.isSuccess && <span className="text-xs text-green-600">Salvo.</span>}
        {save.isError && <span className="text-xs text-red-500">{mensagemErro(save.error)}</span>}
      </div>
    </form>
  );
}

export type { IntegracoesConfig };
