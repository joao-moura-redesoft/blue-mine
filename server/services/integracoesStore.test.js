import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import store from './integracoesStore.js';

const HOJE = '2026-12-01';
const ESTADO = `---
id: zedelivery-97477
redmine: 97477
plataforma: Zé Delivery
tipo: food
fase: acesso
entrou_na_fase_em: 2026-11-24
bola_com: parceiro
aguardando: "Zé — aprovação comercial"
cobrar_em: 2026-12-01
campo_do_claude:
  coisa: 1
prioridade:
  demanda: 4
---

## Diário
- 2026-11-24 · Pedido de acesso.

## Notas
Texto livre   com espaços
e uma tabela | a | b |
`;

let raiz;
const ID = 'zedelivery-97477';
const arquivo = (id = ID) => path.join(raiz, id, 'ESTADO.md');
const escreve = (id, txt) => {
  fs.mkdirSync(path.join(raiz, id), { recursive: true });
  fs.writeFileSync(arquivo(id), txt);
};
const le = (id = ID) => fs.readFileSync(arquivo(id), 'utf8');

beforeEach(() => {
  raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'integ-'));
  escreve(ID, ESTADO);
});
afterEach(() => fs.rmSync(raiz, { recursive: true, force: true }));

describe('leitura', () => {
  it('interpreta front-matter e diário', () => {
    const i = store.lerIntegracao(raiz, ID);
    expect(i.erro).toBeNull();
    expect(i.fase).toBe('acesso');
    expect(i.entrou_na_fase_em).toBe('2026-11-24');
    expect(i.diario).toEqual([{ data: '2026-11-24', texto: 'Pedido de acesso.' }]);
  });

  it('YAML quebrado vira item com erro e os demais seguem', () => {
    escreve('quebrado-1', '---\nid: [oops\n---\ncorpo\n');
    escreve('sem-fm-1', 'sem front matter');
    const itens = store.listarIntegracoes(raiz);
    expect(itens.map((i) => i.id)).toEqual(['quebrado-1', 'sem-fm-1', ID]);
    expect(itens[0].erro).toMatch(/YAML inválido/);
    expect(itens[1].erro).toMatch(/front-matter ausente/);
    expect(itens[2].erro).toBeNull();
  });

  it('id divergente da pasta é erro de validação', () => {
    escreve('outra-pasta', ESTADO);
    expect(store.lerIntegracao(raiz, 'outra-pasta').erro).toMatch(/difere do nome da pasta/);
  });
});

describe('gravação', () => {
  it('preserva campos desconhecidos e o corpo fora do Diário byte a byte', () => {
    store.atualizarCampos(raiz, ID, { fields: { aguardando: 'Novo' } });
    const txt = le();
    expect(txt).toContain('campo_do_claude:\n  coisa: 1');
    expect(txt.slice(txt.indexOf('## Notas'))).toBe(ESTADO.slice(ESTADO.indexOf('## Notas')));
    expect(store.lerIntegracao(raiz, ID).aguardando).toBe('Novo');
  });

  it('mudar a fase atualiza entrou_na_fase_em e registra no Diário', () => {
    const r = store.atualizarCampos(raiz, ID, { fields: { fase: 'sandbox' } }, { hoje: HOJE });
    expect(r.fase).toBe('sandbox');
    expect(r.entrou_na_fase_em).toBe(HOJE);
    expect(r.diario[0]).toEqual({ data: HOJE, texto: 'fase: acesso -> sandbox' });
    expect(r.diario).toHaveLength(2);
  });

  it('mescla objetos (prioridade) e remove chave com null', () => {
    store.atualizarCampos(raiz, ID, { fields: { prioridade: { esforco: 2 } } });
    expect(store.lerIntegracao(raiz, ID).prioridade).toEqual({ demanda: 4, esforco: 2 });
    store.atualizarCampos(raiz, ID, { fields: { prioridade: { demanda: null } } });
    expect(store.lerIntegracao(raiz, ID).prioridade).toEqual({ esforco: 2 });
  });

  it('rejeita valores inválidos sem tocar no arquivo', () => {
    expect(() => store.atualizarCampos(raiz, ID, { fields: { fase: 'inventada' } })).toThrow(
      /fase deve ser/,
    );
    expect(() =>
      store.atualizarCampos(raiz, ID, { fields: { prioridade: { demanda: 9 } } }),
    ).toThrow(/prioridade.demanda/);
    expect(le()).toBe(ESTADO);
  });

  it('não deixa .tmp para trás e não reescreve o id', () => {
    store.atualizarCampos(raiz, ID, { fields: { id: 'outro', aguardando: 'x' } });
    expect(fs.existsSync(`${arquivo()}.tmp`)).toBe(false);
    expect(store.lerIntegracao(raiz, ID).erro).toBeNull();
  });

  it('409 quando o arquivo mudou desde o baseMtime', () => {
    const { mtime } = store.lerIntegracao(raiz, ID);
    fs.writeFileSync(arquivo(), ESTADO.replace('Pedido', 'Outro'));
    const novo = new Date(mtime + 5000);
    fs.utimesSync(arquivo(), novo, novo);
    let err;
    try {
      store.atualizarCampos(raiz, ID, { fields: { aguardando: 'perdido?' }, baseMtime: mtime });
    } catch (e) {
      err = e;
    }
    expect(err.statusCode).toBe(409);
    expect(err.conflito).toBe(true);
    expect(err.atual.id).toBe(ID);
    expect(le()).toContain('Outro');
    expect(le()).not.toContain('perdido?');
  });

  it('escrita de outra sessão entre a leitura e o rename vira 409', () => {
    const { mtime } = store.lerIntegracao(raiz, ID);
    fs.writeFileSync(arquivo(), ESTADO + 'x');
    const novo = new Date(mtime + 9000);
    fs.utimesSync(arquivo(), novo, novo);
    expect(() => store.gravarAtomico(arquivo(), 'sobrescrita', mtime)).toThrow(
      /mudou em outra sessão/,
    );
    expect(le()).toBe(ESTADO + 'x');
    expect(fs.existsSync(`${arquivo()}.tmp`)).toBe(false);
  });

  it('com baseMtime correto grava', () => {
    const { mtime } = store.lerIntegracao(raiz, ID);
    const r = store.atualizarCampos(raiz, ID, { fields: { aguardando: 'ok' }, baseMtime: mtime });
    expect(r.aguardando).toBe('ok');
  });

  it('recusa editar arquivo com erro', () => {
    escreve('quebrado-1', '---\nid: [oops\n---\n');
    expect(() => store.atualizarCampos(raiz, 'quebrado-1', { fields: { fase: 'fila' } })).toThrow(
      /Arquivo com erro/,
    );
  });
});

describe('diário', () => {
  it('acrescenta no topo sem tocar no resto do arquivo', () => {
    store.adicionarDiario(raiz, ID, { texto: 'Cobrei hoje' }, { hoje: HOJE });
    expect(le()).toBe(ESTADO.replace('## Diário\n', `## Diário\n- ${HOJE} · Cobrei hoje\n`));
    expect(store.lerIntegracao(raiz, ID).diario[0].texto).toBe('Cobrei hoje');
  });

  it('cria a seção se não existir e respeita CRLF', () => {
    escreve(
      'crlf-1',
      '---\r\nid: crlf-1\r\nplataforma: X\r\ntipo: food\r\nfase: fila\r\nentrou_na_fase_em: 2026-11-01\r\nbola_com: eu\r\n---\r\nCorpo\r\n',
    );
    store.adicionarDiario(raiz, 'crlf-1', { texto: 'a\nb' }, { hoje: HOJE });
    const txt = le('crlf-1');
    expect(txt.endsWith(`## Diário\r\n- ${HOJE} · a b\r\n`)).toBe(true);
    expect(txt).not.toMatch(/[^\r]\n/);
  });

  it('arquivo só com front-matter e sem newline final não é corrompido', () => {
    const linhas = [
      '---',
      'id: curto-1',
      'plataforma: X',
      'tipo: food',
      'fase: fila',
      'entrou_na_fase_em: 2026-11-01',
      'bola_com: eu',
      '---',
    ];
    escreve('curto-1', linhas.join('\n')); // sem newline depois do último ---
    store.adicionarDiario(raiz, 'curto-1', { texto: 'oi' }, { hoje: HOJE });
    const i = store.lerIntegracao(raiz, 'curto-1');
    expect(i.erro).toBeNull();
    expect(i.diario[0].texto).toBe('oi');
  });

  it('exige texto e data válida', () => {
    expect(() => store.adicionarDiario(raiz, ID, { texto: '  ' })).toThrow();
    expect(() => store.adicionarDiario(raiz, ID, { texto: 'x', data: '01/12' })).toThrow(
      /data inválida/,
    );
  });
});

describe('criação', () => {
  it('cria pasta e ESTADO.md válido; não sobrescreve', () => {
    const i = store.criarIntegracao(
      raiz,
      { id: 'nova-1', redmine: '123', plataforma: 'Nova', tipo: 'marketplace' },
      { hoje: HOJE },
    );
    expect(i.erro).toBeNull();
    expect(i.fase).toBe('fila');
    expect(i.redmine).toBe(123);
    expect(() =>
      store.criarIntegracao(raiz, { id: 'nova-1', plataforma: 'Nova', tipo: 'food' }),
    ).toThrow(/Já existe/);
  });

  it('gera o BRIEFING-INICIO.md com os marcadores trocados e a pasta .local', () => {
    const i = store.criarIntegracao(
      raiz,
      { id: 'nova-2', redmine: '456', plataforma: 'Nova Food', tipo: 'food' },
      { hoje: HOJE },
    );
    expect(i.temBriefing).toBe(true);
    const txt = fs.readFileSync(path.join(raiz, 'nova-2', store.BRIEFING), 'utf8');
    expect(txt).toContain('b2click x Nova Food (#456)');
    expect(txt).toContain(`Gerado pelo Bluemine em ${HOJE}`);
    expect(txt).toContain('`nova-2/`');
    expect(txt).not.toMatch(/\{\{\w+\}\}/);
    expect(fs.existsSync(path.join(raiz, 'nova-2', '.local'))).toBe(true);
  });

  it('usa o modelo de <raiz>/_modelo-integracao quando existe', () => {
    fs.mkdirSync(path.join(raiz, '_modelo-integracao'));
    fs.writeFileSync(
      path.join(raiz, '_modelo-integracao', 'BRIEFING-MODELO.md'),
      'Modelo {{plataforma}} #{{redmine}} em {{pasta}} ({{tipo}}) {{x}}',
    );
    store.criarIntegracao(
      raiz,
      { id: 'nova-3', redmine: '7', plataforma: 'P', tipo: 'marketplace' },
      { hoje: HOJE },
    );
    expect(fs.readFileSync(path.join(raiz, 'nova-3', store.BRIEFING), 'utf8')).toBe(
      'Modelo P #7 em nova-3 (marketplace) {{x}}',
    );
    // A pasta do modelo não vira integração (o id não aceita "_").
    expect(store.listarIds(raiz)).not.toContain('_modelo-integracao');
  });

  it('gera o briefing de uma integração antiga e não sobrescreve', () => {
    escreve(ID, ESTADO);
    expect(store.lerIntegracao(raiz, ID).temBriefing).toBe(false);
    const i = store.gerarBriefing(raiz, ID, { hoje: HOJE });
    expect(i.temBriefing).toBe(true);
    expect(fs.readFileSync(path.join(raiz, ID, store.BRIEFING), 'utf8')).toContain(
      'b2click x Zé Delivery (#97477)',
    );
    expect(() => store.gerarBriefing(raiz, ID, { hoje: HOJE })).toThrow(/Já existe/);
    // O ESTADO.md não é tocado.
    expect(le()).toBe(ESTADO);
  });
});

describe('confinamento de caminho', () => {
  it.each(['..', '../x', 'a/b', 'a\\b', 'C:\\Windows', '/etc', 'UPPER', 'a', '-x', ''])(
    'recusa id %j com 400',
    (id) => {
      let err;
      try {
        store.lerIntegracao(raiz, id);
      } catch (e) {
        err = e;
      }
      expect(err?.statusCode).toBe(400);
    },
  );

  it('recusa raiz vazia, relativa ou inexistente', () => {
    expect(() => store.listarIntegracoes('')).toThrow();
    expect(() => store.listarIntegracoes('relativa')).toThrow();
    expect(() => store.listarIntegracoes(path.join(raiz, 'nao-existe'))).toThrow();
  });

  it('recusa link simbólico (quando o SO permite criar)', () => {
    const alvo = fs.mkdtempSync(path.join(os.tmpdir(), 'alvo-'));
    fs.writeFileSync(path.join(alvo, 'ESTADO.md'), ESTADO);
    try {
      fs.symlinkSync(alvo, path.join(raiz, 'link-1'), 'junction');
    } catch {
      fs.rmSync(alvo, { recursive: true, force: true });
      return;
    }
    expect(() => store.lerIntegracao(raiz, 'link-1')).toThrow(/Links simbólicos/);
    expect(store.listarIds(raiz)).not.toContain('link-1');
    fs.rmSync(alvo, { recursive: true, force: true });
  });
});

describe('decorar e resumo', () => {
  it('calcula faixa, dias e contagens', () => {
    escreve('b-2', ESTADO.replace(ID, 'b-2').replace('bola_com: parceiro', 'bola_com: eu'));
    const cfg = { limiteAtivas: 1 };
    const itens = store.listarIntegracoes(raiz).map((i) => store.decorar(i, cfg, HOJE));
    const ze = itens.find((i) => i.id === ID);
    expect(ze.calc).toMatchObject({ ativa: true, diasNaFase: 7, cobranca: 'hoje', score: null });
    expect(store.resumo(itens, cfg, HOJE)).toMatchObject({
      ativasComigo: 1,
      esperandoParceiro: 1,
      limiteAtivas: 1,
    });
  });
});
