import { useState, type ReactNode } from 'react';
import {
  FASE_LABEL,
  mensagemErro,
  useCobranca,
  type CamposIntegracao,
  type Fase,
  type Integracao,
  type IntegracoesConfig,
} from '../../api/integracoes';
import { planejarMovimento, type PlanoMovimento } from '../../utils/integracoes';
import { btnGhost, btnPrimary, fmtDM, hojeISO, inputCls, Modal, somaDias } from './ui';

interface Pendente {
  item: Integracao;
  fields: CamposIntegracao;
  fase: Fase;
  plano: PlanoMovimento;
  onSuccess?: (atualizada: Integracao) => void;
}

function Dialogo({
  pendente,
  limite,
  gravando,
  erro,
  onCancel,
  onConfirm,
}: {
  pendente: Pendente;
  limite: number;
  gravando: boolean;
  erro: string | null;
  onCancel: () => void;
  onConfirm: (extra: { cobrarEm?: string; motivo?: string }) => void;
}) {
  const [data, setData] = useState(somaDias(hojeISO(), 7));
  const [motivo, setMotivo] = useState('');
  const { item, fase, plano } = pendente;
  const bola = pendente.fields.bola_com ?? item.bola_com;
  const falta = (plano.precisaData && !data) || (plano.pedeMotivo && !motivo.trim());
  return (
    <Modal title={`${item.plataforma} → ${FASE_LABEL[fase]}`} onClose={onCancel}>
      <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
        {plano.estoura && (
          <p className="rounded-md bg-red-500/10 border border-red-500/40 px-3 py-2 text-red-600 dark:text-red-400">
            Isso passa do limite de {limite} ativas com a bola comigo. Confirma mesmo assim?
          </p>
        )}
        {plano.precisaData && (
          <label className="block">
            <span className="text-xs text-slate-500">
              A bola está com {bola}: quando cobrar? ({fmtDM(data)})
            </span>
            <input
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
              className={`${inputCls} mt-1`}
            />
          </label>
        )}
        {plano.pedeMotivo && (
          <label className="block">
            <span className="text-xs text-slate-500">
              Por que está parando? (vai para o Diário)
            </span>
            <input
              autoFocus
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="ex.: ninguém pediu até agora"
              className={`${inputCls} mt-1`}
            />
          </label>
        )}
        {erro && <p className="text-xs text-red-500">{erro}</p>}
        <div className="flex justify-end gap-2">
          <button className={btnGhost} onClick={onCancel}>
            Cancelar
          </button>
          <button
            className={btnPrimary}
            disabled={gravando || falta}
            onClick={() =>
              onConfirm({
                cobrarEm: plano.precisaData ? data : undefined,
                motivo: plano.pedeMotivo ? motivo.trim() : undefined,
              })
            }
          >
            Confirmar
          </button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * Toda mudança de fase/bola/cobrança passa por aqui (arrastar no Funil e Salvar no
 * painel do card): confirma o estouro do limite, pede a data de cobrança quando a
 * nova situação exige e o motivo ao estacionar. `pedir` grava direto se nada disso
 * se aplica.
 */
export function useMovimento(todos: Integracao[], config: IntegracoesConfig) {
  const cob = useCobranca();
  const [pendente, setPendente] = useState<Pendente | null>(null);

  const gravar = (p: Pendente, extra: { cobrarEm?: string; motivo?: string } = {}) =>
    cob
      .mutateAsync(
        {
          item: p.item,
          fields: { ...p.fields, ...(extra.cobrarEm ? { cobrar_em: extra.cobrarEm } : {}) },
          texto: extra.motivo ? `Estacionada: ${extra.motivo}` : undefined,
        },
        {
          onSuccess: (atualizada) => {
            setPendente(null);
            p.onSuccess?.(atualizada);
          },
        },
      )
      .catch(() => undefined);

  const pedir = (
    item: Integracao,
    fields: CamposIntegracao,
    opts: { onSuccess?: (atualizada: Integracao) => void } = {},
  ) => {
    const fase = (fields.fase ?? item.fase) as Fase;
    const plano = planejarMovimento(todos, item, fase, config.limiteAtivas, {
      bola_com: fields.bola_com,
      cobrar_em: fields.cobrar_em,
    });
    const p: Pendente = { item, fields, fase, plano, onSuccess: opts.onSuccess };
    // Só pergunta quando a fase muda ou a bola passa para mim: editar um texto
    // numa integração que já estava assim não deve interromper.
    const mudaSituacao = fields.fase !== undefined || fields.bola_com !== undefined;
    if (mudaSituacao && (plano.estoura || plano.precisaData || plano.pedeMotivo)) {
      setPendente(p);
      return Promise.resolve();
    }
    return gravar(p);
  };

  const dialog: ReactNode = pendente ? (
    <Dialogo
      pendente={pendente}
      limite={config.limiteAtivas}
      gravando={cob.isPending}
      erro={cob.isError ? mensagemErro(cob.error) : null}
      onCancel={() => {
        cob.reset();
        setPendente(null);
      }}
      onConfirm={(extra) => gravar(pendente, extra)}
    />
  ) : null;

  return {
    pedir,
    dialog,
    gravando: cob.isPending,
    /** Erro de uma gravação direta (sem diálogo aberto). */
    erro: cob.isError && !pendente ? mensagemErro(cob.error) : null,
  };
}
