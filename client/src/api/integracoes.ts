import { useSyncExternalStore } from 'react';
import { useQuery, useMutation, useQueryClient, useIsMutating } from '@tanstack/react-query';
import { createAuthedClient } from './client';
import { getStoredAuth } from './redmine';
import { asApiError } from '../utils/httpError';

// Central de Integrações: o estado de cada integração mora num ESTADO.md (ver
// server/services/integracoesStore.js). O servidor devolve os campos do arquivo
// + `calc` (score, dias na fase, faixa de cobrança) já calculados.

export type Fase =
  | 'fila'
  | 'analise'
  | 'acesso'
  | 'sandbox'
  | 'desenvolvimento'
  | 'homologacao'
  | 'producao'
  | 'estacionada';
export type Bola = 'eu' | 'parceiro' | 'interno';
export type Tipo = 'food' | 'marketplace';
export type Faixa = 'vencida' | 'hoje' | 'semana' | 'depois' | 'sem_data';

export const FASES: Fase[] = [
  'fila',
  'analise',
  'acesso',
  'sandbox',
  'desenvolvimento',
  'homologacao',
  'producao',
  'estacionada',
];
export const FASES_ATIVAS: Fase[] = [
  'analise',
  'acesso',
  'sandbox',
  'desenvolvimento',
  'homologacao',
];

export const FASE_LABEL: Record<Fase, string> = {
  fila: 'Fila',
  analise: 'Análise',
  acesso: 'Acesso',
  sandbox: 'Sandbox',
  desenvolvimento: 'Dev',
  homologacao: 'Homolog.',
  producao: 'Produção',
  estacionada: 'Estacionada',
};

export const BOLA_LABEL: Record<Bola, string> = {
  eu: 'eu',
  parceiro: 'parceiro',
  interno: 'interno',
};

export interface Prioridade {
  demanda?: number | null;
  abertura_api?: number | null;
  esforco?: number | null;
}

export interface Contato {
  nome?: string;
  canal?: string;
  papel?: string;
}

export interface Entrega {
  versao?: string;
  data?: string;
  onde?: string;
}

export const MATRIZ_CHAVES = [
  'auth',
  'pedidos',
  'catalogo',
  'nota_fiscal',
  'logistica',
  'sandbox',
] as const;

export interface DiarioLinha {
  data: string;
  texto: string;
}

export interface Integracao {
  id: string;
  mtime: number;
  /** Mensagem do parser/validador; o card aparece com selo "arquivo com erro". */
  erro: string | null;
  avisos: string[];
  diario: DiarioLinha[];
  redmine?: number | null;
  plataforma: string;
  api?: string;
  tipo: Tipo | null;
  fase: Fase | null;
  entrou_na_fase_em?: string;
  bola_com: Bola | null;
  aguardando?: string | null;
  cobrar_em?: string | null;
  proximo_passo?: string | null;
  prioridade?: Prioridade;
  sessao_claude?: string | null;
  /** Há BRIEFING-INICIO.md na pasta (método das integrações iFood para a sessão nova). */
  temBriefing?: boolean;
  contatos?: Contato[];
  matriz?: Record<string, string>;
  entregas?: Entrega[];
  /** Só em GET /integracoes/:id. */
  corpo?: string;
  calc: {
    ativa: boolean;
    score: number | null;
    diasNaFase: number | null;
    alertaDias: 0 | 1 | 2;
    cobranca: Faixa | null;
  };
  redmineStatus: string | null;
  redmineAssunto: string | null;
  /** Texto do aviso quando o status do Redmine contradiz a fase. */
  divergencia: string | null;
}

export interface IntegracoesConfig {
  raiz: string;
  limiteAtivas: number;
  diasAlerta: [number, number];
}

export interface IntegracoesResumo {
  hoje: string;
  limiteAtivas: number;
  ativasComigo: number;
  esperandoParceiro: number;
  interno: number;
  vencidas: number;
  comErro: number;
}

export interface IntegracoesData {
  config: IntegracoesConfig;
  erroRaiz: string | null;
  redmineOk: boolean;
  resumo: IntegracoesResumo;
  itens: Integracao[];
}

export type CamposIntegracao = Partial<
  Omit<Integracao, 'id' | 'mtime' | 'erro' | 'avisos' | 'diario' | 'calc' | 'corpo'>
>;

const api = createAuthedClient();
const KEY = ['integracoes'] as const;

// ── Aviso de conflito (409) ─────────────────────────────────────────────────
// Fora do React para qualquer tela (Funil, Cobranças, Meu Dia) poder levantar o
// aviso e a IntegracoesView mostrá-lo.
let notice: string | null = null;
const listeners = new Set<() => void>();
export function setIntegracaoNotice(msg: string | null) {
  notice = msg;
  listeners.forEach((l) => l());
}
export function useIntegracaoNotice() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => notice,
    () => null,
  );
}

export const MSG_CONFLITO = 'O arquivo mudou em outra sessão — recarreguei, confira e refaça.';

/** Mensagem legível de um erro de mutation; o 409 também levanta o aviso global. */
export function mensagemErro(err: unknown): string {
  const e = asApiError(err);
  if (e.response?.status === 409) return MSG_CONFLITO;
  return e.response?.data?.error || e.message || 'Falha ao gravar';
}

export async function fetchIntegracoes(): Promise<IntegracoesData> {
  const { data } = await api.get<IntegracoesData>('/integracoes');
  return data;
}

export async function fetchIntegracao(id: string): Promise<Integracao> {
  const { data } = await api.get<Integracao>(`/integracoes/${id}`);
  return data;
}

export async function patchIntegracao(
  id: string,
  fields: CamposIntegracao,
  baseMtime?: number,
): Promise<Integracao> {
  const { data } = await api.patch<Integracao>(`/integracoes/${id}`, { fields, baseMtime });
  return data;
}

export async function postDiario(
  id: string,
  texto: string,
  baseMtime?: number,
  data?: string,
): Promise<Integracao> {
  const { data: out } = await api.post<Integracao>(`/integracoes/${id}/diario`, {
    texto,
    data,
    baseMtime,
  });
  return out;
}

export async function criarIntegracao(body: {
  id: string;
  redmine?: number;
  plataforma: string;
  tipo: Tipo;
}): Promise<Integracao> {
  const { data } = await api.post<Integracao>('/integracoes', body);
  return data;
}

export async function gerarBriefing(id: string): Promise<Integracao> {
  const { data } = await api.post<Integracao>(`/integracoes/${id}/briefing`);
  return data;
}

export async function fetchConfig(): Promise<IntegracoesConfig> {
  const { data } = await api.get<IntegracoesConfig>('/integracoes/config');
  return data;
}

export async function saveConfig(cfg: IntegracoesConfig): Promise<IntegracoesConfig> {
  const { data } = await api.put<IntegracoesConfig>('/integracoes/config', cfg);
  return data;
}

// ── Hooks ───────────────────────────────────────────────────────────────────

export function useIntegracoes() {
  return useQuery({
    queryKey: KEY,
    queryFn: fetchIntegracoes,
    enabled: !!getStoredAuth(),
    staleTime: 30_000,
    // O SSE (fs.watch) é quem avisa; o intervalo é só a rede de segurança.
    refetchInterval: 120_000,
  });
}

const WRITE_KEY = ['integracao-write'] as const;

/** Há alguma gravação em andamento? As telas com várias células seguram a próxima até acabar. */
export function useGravando(): boolean {
  return useIsMutating({ mutationKey: WRITE_KEY }) > 0;
}

function useAposGravar() {
  const qc = useQueryClient();
  return {
    ok: (updated?: Integracao) => {
      setIntegracaoNotice(null);
      // O mtime novo entra no cache já: a próxima edição (ex.: outra célula da mesma
      // linha) manda o baseMtime certo em vez de tomar 409 da própria tela.
      if (updated) {
        qc.setQueryData<IntegracoesData>(KEY, (old) =>
          old
            ? {
                ...old,
                itens: old.itens.map((i) =>
                  i.id === updated.id
                    ? {
                        ...updated,
                        redmineStatus: i.redmineStatus,
                        redmineAssunto: i.redmineAssunto,
                        divergencia: i.divergencia,
                      }
                    : i,
                ),
              }
            : old,
        );
      }
      return qc.invalidateQueries({ queryKey: KEY });
    },
    erro: (err: unknown) => {
      if (asApiError(err).response?.status === 409) setIntegracaoNotice(MSG_CONFLITO);
      return qc.invalidateQueries({ queryKey: KEY });
    },
  };
}

/** `baseMtime` vem do item que a tela estava mostrando: é ele que detecta a escrita concorrente. */
export function useUpdateIntegracao() {
  const after = useAposGravar();
  return useMutation({
    mutationKey: WRITE_KEY,
    mutationFn: (v: { item: Pick<Integracao, 'id' | 'mtime'>; fields: CamposIntegracao }) =>
      patchIntegracao(v.item.id, v.fields, v.item.mtime),
    onSuccess: after.ok,
    onError: after.erro,
  });
}

export function useAddDiario() {
  const after = useAposGravar();
  return useMutation({
    mutationKey: WRITE_KEY,
    mutationFn: (v: { item: Pick<Integracao, 'id' | 'mtime'>; texto: string }) =>
      postDiario(v.item.id, v.texto, v.item.mtime),
    onSuccess: after.ok,
    onError: after.erro,
  });
}

/** "Cobrei hoje", "Respondeu", adiar, estacionar: muda os campos e registra no Diário na sequência. */
export function useCobranca() {
  const after = useAposGravar();
  return useMutation({
    mutationKey: WRITE_KEY,
    mutationFn: async (v: {
      item: Pick<Integracao, 'id' | 'mtime'>;
      fields: CamposIntegracao;
      /** Sem texto, só grava os campos. */
      texto?: string;
    }) => {
      const upd = await patchIntegracao(v.item.id, v.fields, v.item.mtime);
      return v.texto ? postDiario(v.item.id, v.texto, upd.mtime) : upd;
    },
    onSuccess: after.ok,
    onError: after.erro,
  });
}

export function useCriarIntegracao() {
  const after = useAposGravar();
  return useMutation({ mutationFn: criarIntegracao, onSuccess: after.ok, onError: after.erro });
}

export function useGerarBriefing() {
  const after = useAposGravar();
  return useMutation({
    mutationKey: WRITE_KEY,
    mutationFn: gerarBriefing,
    onSuccess: after.ok,
    onError: after.erro,
  });
}

export function useIntegracoesConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: saveConfig,
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

/** Para a tela chamar o sync com o SSE: ver useIssueStream. */
export const INTEGRACOES_QUERY_KEY = KEY;
