import { describe, it, expect } from 'vitest';
import type { Integracao } from '../api/integracoes';
import { gerarResumo, inicioDaSemana, ordenarFila, planejarMovimento } from './integracoes';

const mk = (over: Partial<Integracao>): Integracao =>
  ({
    id: 'x-1',
    mtime: 1,
    erro: null,
    avisos: [],
    diario: [],
    plataforma: 'X',
    tipo: 'food',
    fase: 'acesso',
    bola_com: 'parceiro',
    cobrar_em: '2026-12-01',
    calc: { ativa: true, score: null, diasNaFase: 3, alertaDias: 0, cobranca: 'hoje' },
    redmineStatus: null,
    redmineAssunto: null,
    divergencia: null,
    ...over,
  }) as Integracao;

describe('planejarMovimento', () => {
  const todos = [
    mk({ id: 'a', fase: 'analise', bola_com: 'eu' }),
    mk({ id: 'b', fase: 'sandbox', bola_com: 'eu' }),
    mk({ id: 'c', fase: 'fila', bola_com: 'eu' }),
  ];
  it('puxar da fila com o limite cheio estoura', () => {
    expect(planejarMovimento(todos, todos[2], 'analise', 2).estoura).toBe(true);
    expect(planejarMovimento(todos, todos[2], 'analise', 3).estoura).toBe(false);
  });
  it('mover entre fases ativas com a bola comigo não consome mais', () => {
    expect(planejarMovimento(todos, todos[0], 'acesso', 2).estoura).toBe(false);
  });
  it('pede a data de cobrança quando a bola está fora e não há data', () => {
    const sem = mk({ cobrar_em: null });
    expect(planejarMovimento([sem], sem, 'sandbox', 4).precisaData).toBe(true);
    expect(planejarMovimento([mk({})], mk({}), 'sandbox', 4).precisaData).toBe(false);
    expect(planejarMovimento([sem], sem, 'producao', 4).precisaData).toBe(false);
  });
});

describe('ordenarFila', () => {
  it('maior score primeiro, sem score no fim', () => {
    const c = (id: string, score: number | null) =>
      mk({ id, plataforma: id, calc: { ...mk({}).calc, score } });
    expect(ordenarFila([c('a', null), c('b', 10), c('c', 18)]).map((i) => i.id)).toEqual([
      'c',
      'b',
      'a',
    ]);
  });
});

describe('resumo semanal', () => {
  it('semana começa na segunda', () => {
    expect(inicioDaSemana('2026-12-01')).toBe('2026-11-30'); // terça
    expect(inicioDaSemana('2026-11-29')).toBe('2026-11-23'); // domingo
  });
  it('lista avanços, entregas, paradas e cobranças da semana seguinte', () => {
    const itens = [
      mk({
        plataforma: 'Zé',
        diario: [{ data: '2026-11-25', texto: 'fase: acesso -> sandbox' }],
        entregas: [{ versao: 'v1', data: '2026-11-24', onde: 'nota na #1' }],
      }),
      mk({
        id: 'k-2',
        plataforma: 'Keeta',
        aguardando: 'NDA',
        cobrar_em: '2026-12-02',
        calc: { ativa: true, score: null, diasNaFase: 9, alertaDias: 1, cobranca: 'semana' },
      }),
    ];
    const txt = gerarResumo(itens, '2026-11-23', { diasAlerta: [7, 14] });
    expect(txt).toContain('semana de 23/11 a 29/11');
    expect(txt).toContain('25/11 · **Zé**: Acesso → Sandbox');
    expect(txt).toContain('24/11 · **Zé** v1 (nota na #1)');
    expect(txt).toContain('**Keeta** (Acesso, 9 dias): com parceiro — NDA');
    expect(txt).toContain('02/12 · **Keeta** — NDA');
  });
});
