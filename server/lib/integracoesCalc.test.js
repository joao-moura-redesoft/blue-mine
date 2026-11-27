import { describe, it, expect } from 'vitest';
import calc from './integracoesCalc.js';

describe('score', () => {
  it('2·demanda + abertura_api + (6 − esforço), máx. 20', () => {
    expect(calc.score({ demanda: 5, abertura_api: 5, esforco: 1 })).toBe(20);
    expect(calc.score({ demanda: 4, abertura_api: 2, esforco: 3 })).toBe(13);
    expect(calc.score({ demanda: 1, abertura_api: 1, esforco: 5 })).toBe(4);
  });
  it('sem os três números não há score', () => {
    expect(calc.score({ demanda: 4 })).toBeNull();
    expect(calc.score(undefined)).toBeNull();
    expect(calc.score({ demanda: 9, abertura_api: 1, esforco: 1 })).toBeNull();
  });
});

describe('faixaCobranca', () => {
  const hoje = '2026-12-01';
  const base = { fase: 'acesso', bola_com: 'parceiro' };
  it('classifica pela data', () => {
    expect(calc.faixaCobranca({ ...base, cobrar_em: '2026-11-30' }, hoje)).toBe('vencida');
    expect(calc.faixaCobranca({ ...base, cobrar_em: '2026-12-01' }, hoje)).toBe('hoje');
    expect(calc.faixaCobranca({ ...base, cobrar_em: '2026-12-08' }, hoje)).toBe('semana');
    expect(calc.faixaCobranca({ ...base, cobrar_em: '2026-12-09' }, hoje)).toBe('depois');
    expect(calc.faixaCobranca({ ...base }, hoje)).toBe('sem_data');
  });
  it('não se aplica a bola comigo nem a fase inativa', () => {
    expect(calc.faixaCobranca({ ...base, bola_com: 'eu' }, hoje)).toBeNull();
    expect(calc.faixaCobranca({ ...base, fase: 'fila' }, hoje)).toBeNull();
    expect(calc.faixaCobranca({ ...base, fase: 'producao' }, hoje)).toBeNull();
  });
});

describe('limite de ativas', () => {
  const itens = [
    { id: 'a', fase: 'analise', bola_com: 'eu' },
    { id: 'b', fase: 'acesso', bola_com: 'parceiro' },
    { id: 'c', fase: 'fila', bola_com: 'eu' },
    { id: 'd', fase: 'sandbox', bola_com: 'eu' },
  ];
  it('só conta fase ativa com bola comigo', () => {
    expect(calc.contarAtivasComigo(itens)).toBe(2);
  });
  it('detecta estouro ao puxar', () => {
    const puxar = { id: 'c', fase: 'analise', bola_com: 'eu' };
    expect(calc.estouraLimite(itens, 3, puxar)).toBe(false);
    expect(calc.estouraLimite(itens, 2, puxar)).toBe(true);
    expect(calc.estouraLimite(itens, 2, { id: 'c', fase: 'acesso', bola_com: 'parceiro' })).toBe(
      false,
    );
  });
});

describe('dias na fase e config', () => {
  it('calcula e gradua alerta', () => {
    expect(calc.diasNaFase('2026-11-24', '2026-12-01')).toBe(7);
    expect(calc.nivelDiasNaFase(7)).toBe(0);
    expect(calc.nivelDiasNaFase(8)).toBe(1);
    expect(calc.nivelDiasNaFase(15)).toBe(2);
    expect(calc.diasNaFase('lixo', '2026-12-01')).toBeNull();
  });
  it('sanitiza config', () => {
    expect(calc.sanitizeConfig(null)).toEqual({ raiz: '', limiteAtivas: 4, diasAlerta: [7, 14] });
    expect(calc.sanitizeConfig({ raiz: ' C:\\x ', limiteAtivas: 6, diasAlerta: [3, 5] })).toEqual({
      raiz: 'C:\\x',
      limiteAtivas: 6,
      diasAlerta: [3, 5],
    });
    expect(calc.sanitizeConfig({ limiteAtivas: 0, diasAlerta: [9, 2] }).diasAlerta).toEqual([
      7, 14,
    ]);
  });
});

describe('divergenciaRedmine', () => {
  it('avisa só quando o status contradiz a fase', () => {
    expect(calc.divergenciaRedmine('sandbox', 'Pendente Análise')).toMatch(/sandbox/);
    expect(calc.divergenciaRedmine('acesso', 'Pendente Análise')).toBeNull();
    expect(calc.divergenciaRedmine('producao', 'Em andamento')).toMatch(/produção/);
    expect(calc.divergenciaRedmine('producao', 'Concluída')).toBeNull();
    expect(calc.divergenciaRedmine('sandbox', 'Fechada')).toMatch(/fechado/);
    expect(calc.divergenciaRedmine('sandbox', 'Em andamento')).toBeNull();
    expect(calc.divergenciaRedmine('sandbox', null)).toBeNull();
  });
});
