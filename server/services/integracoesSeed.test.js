// O seed (scripts/seed-integracoes.cjs) tem de gerar arquivos que o store aceita.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { buildSeed, renderEstado } = require('../../scripts/seed-integracoes.cjs');
const store = require('./integracoesStore.js');

describe('seed das integrações', () => {
  const hoje = '2026-11-27';
  const seed = buildSeed(hoje);

  it('gera as 16 integrações, 4 de delivery em andamento e o resto em fila', () => {
    expect(seed).toHaveLength(16);
    expect(new Set(seed.map((s) => s.id)).size).toBe(16);
    expect(seed.filter((s) => s.data.fase !== 'fila').map((s) => s.id)).toEqual([
      'zedelivery-97477',
      'keeta-97476',
      'rappi-97466',
      '99food-97429',
    ]);
  });

  it('todos os arquivos passam na validação do store e as cobranças têm data', () => {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'seed-'));
    try {
      for (const e of seed) {
        fs.mkdirSync(path.join(raiz, e.id));
        fs.writeFileSync(path.join(raiz, e.id, 'ESTADO.md'), renderEstado(e));
      }
      const itens = store.listarIntegracoes(raiz).map((i) => store.decorar(i, {}, hoje));
      expect(itens).toHaveLength(16);
      for (const i of itens) {
        expect(i.erro, i.id).toBeNull();
        expect(i.avisos, i.id).toEqual([]);
      }
      const ze = itens.find((i) => i.id === 'zedelivery-97477');
      expect(ze.diario).toHaveLength(2);
      expect(ze.matriz.auth).toBe('OAuth2 client_credentials');
      expect(store.resumo(itens, {}, hoje)).toMatchObject({
        ativasComigo: 0,
        esperandoParceiro: 4,
      });
    } finally {
      fs.rmSync(raiz, { recursive: true, force: true });
    }
  });

  it('não carrega credencial nem CPF', () => {
    const tudo = seed.map(renderEstado).join('\n');
    expect(tudo).not.toMatch(/\d{3}\.\d{3}\.\d{3}-\d{2}/);
    expect(tudo).not.toMatch(/senha\s*[:=]|client_secret\s*[:=]|token\s*[:=]/i);
  });
});
