import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { Integracao } from '../../api/integracoes';

const mutateAsync = vi.fn();
vi.mock('../../api/integracoes', async (orig) => ({
  ...(await orig<typeof import('../../api/integracoes')>()),
  useCobranca: () => ({
    mutateAsync,
    reset: vi.fn(),
    isPending: false,
    isError: false,
    error: null,
  }),
}));

const { useMovimento } = await import('./MoveDialog');

const mk = (over: Partial<Integracao>): Integracao =>
  ({
    id: 'x-1',
    mtime: 1,
    erro: null,
    avisos: [],
    diario: [],
    plataforma: 'X',
    tipo: 'food',
    fase: 'fila',
    bola_com: 'eu',
    cobrar_em: null,
    calc: { ativa: false, score: null, diasNaFase: 0, alertaDias: 0, cobranca: null },
    ...over,
  }) as Integracao;

const config = { raiz: '/tmp/x', limiteAtivas: 1, diasAlerta: [7, 14] as [number, number] };

describe('useMovimento', () => {
  beforeEach(() => mutateAsync.mockReset().mockResolvedValue(mk({})));

  it('grava direto quando nada exige confirmação', () => {
    const a = mk({ id: 'a', fase: 'fila' });
    const { result } = renderHook(() => useMovimento([a], config));
    act(() => void result.current.pedir(a, { fase: 'analise' }));
    expect(mutateAsync).toHaveBeenCalledTimes(1);
    expect(result.current.dialog).toBeNull();
  });

  it('segura a gravação e abre o diálogo quando estoura o limite', () => {
    const ativa = mk({ id: 'b', fase: 'sandbox', bola_com: 'eu' });
    const a = mk({ id: 'a', fase: 'fila' });
    const { result } = renderHook(() => useMovimento([a, ativa], config));
    act(() => void result.current.pedir(a, { fase: 'analise' }));
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(result.current.dialog).not.toBeNull();
  });

  it('estacionar abre o diálogo do motivo', () => {
    const a = mk({ id: 'a', fase: 'analise' });
    const { result } = renderHook(() => useMovimento([a], { ...config, limiteAtivas: 4 }));
    act(() => void result.current.pedir(a, { fase: 'estacionada' }));
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(result.current.dialog).not.toBeNull();
  });

  it('editar só texto não interrompe, mesmo estando acima do limite', () => {
    const ativa = mk({ id: 'b', fase: 'sandbox', bola_com: 'eu' });
    const { result } = renderHook(() => useMovimento([ativa], config));
    act(() => void result.current.pedir(ativa, { aguardando: 'x' }));
    expect(mutateAsync).toHaveBeenCalledTimes(1);
  });
});
