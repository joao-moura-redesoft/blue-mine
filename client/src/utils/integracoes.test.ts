import { describe, it, expect } from 'vitest';
import type { Integracao } from '../api/integracoes';
import {
  calcularAtencao,
  diasDeAtraso,
  gerarResumo,
  inicioDaSemana,
  ordenarFila,
  planejarMovimento,
} from './integracoes';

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

describe('planejarMovimento com rascunho do painel', () => {
  const todos = [
    mk({ id: 'a', fase: 'analise', bola_com: 'eu' }),
    mk({ id: 'p', fase: 'acesso', bola_com: 'parceiro', cobrar_em: '2026-12-01' }),
  ];
  it('passar a bola para mim numa fase ativa conta no limite', () => {
    const p = todos[1];
    expect(planejarMovimento(todos, p, 'acesso', 1, { bola_com: 'eu' }).estoura).toBe(true);
    expect(planejarMovimento(todos, p, 'acesso', 2, { bola_com: 'eu' }).estoura).toBe(false);
  });
  it('limpar a data com a bola fora pede a data de novo', () => {
    const p = todos[1];
    expect(planejarMovimento(todos, p, 'sandbox', 4, { cobrar_em: null }).precisaData).toBe(true);
    expect(planejarMovimento(todos, p, 'sandbox', 4, { cobrar_em: '2026-12-05' }).precisaData).toBe(
      false,
    );
  });
  it('estacionar pede o motivo, só na entrada', () => {
    expect(planejarMovimento(todos, todos[0], 'estacionada', 4).pedeMotivo).toBe(true);
    const parada = mk({ fase: 'estacionada' });
    expect(planejarMovimento([parada], parada, 'estacionada', 4).pedeMotivo).toBe(false);
  });
});

describe('calcularAtencao', () => {
  const hoje = '2026-12-01';
  const calc = (over: object) => ({ ...mk({}).calc, ...over });
  it('ordena do crítico ao informativo e conta dias de atraso', () => {
    const lista = calcularAtencao(
      [
        mk({ id: 'c', plataforma: 'Com você', bola_com: 'eu', calc: calc({ cobranca: null }) }),
        mk({
          id: 'v',
          plataforma: 'Zé',
          cobrar_em: '2026-11-28',
          calc: calc({ cobranca: 'vencida' }),
        }),
        mk({ id: 'h', plataforma: '99', calc: calc({ cobranca: 'hoje' }) }),
        mk({ id: 'e', plataforma: 'Quebrada', erro: 'YAML inválido' }),
      ],
      4,
      hoje,
    );
    expect(lista.map((a) => a.nivel)).toEqual(['critico', 'critico', 'aviso', 'info']);
    expect(lista.find((a) => a.id === 'v')?.texto).toBe('Zé: cobrança vencida há 3 dias');
    expect(lista.at(-1)?.texto).toBe('Com você: bola com você');
  });
  it('avisa o estouro do limite sem apontar para uma integração', () => {
    const duas = [
      mk({ id: 'a', fase: 'analise', bola_com: 'eu', calc: calc({ cobranca: null }) }),
      mk({ id: 'b', fase: 'sandbox', bola_com: 'eu', calc: calc({ cobranca: null }) }),
    ];
    const lista = calcularAtencao(duas, 1, hoje);
    expect(lista[0]).toMatchObject({ id: '', nivel: 'critico' });
    expect(lista[0].texto).toMatch(/2 de 1/);
  });
  it('tudo em dia não gera nada', () => {
    expect(
      calcularAtencao(
        [mk({ fase: 'fila', bola_com: 'eu', calc: calc({ cobranca: null, ativa: false }) })],
        4,
        hoje,
      ),
    ).toEqual([]);
  });
});

describe('diasDeAtraso', () => {
  it('positivo se vencida, 0 hoje, negativo se futura', () => {
    expect(diasDeAtraso('2026-11-28', '2026-12-01')).toBe(3);
    expect(diasDeAtraso('2026-12-01', '2026-12-01')).toBe(0);
    expect(diasDeAtraso('2026-12-03', '2026-12-01')).toBe(-2);
    expect(diasDeAtraso(null, '2026-12-01')).toBeNull();
  });
});
