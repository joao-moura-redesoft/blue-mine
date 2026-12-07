/**
 * Central de Integrações de ponta a ponta: rotas /integracoes sobre uma pasta
 * temporária, Redmine falso em HTTP, 409 em escrita concorrente, 400 em id fora
 * do padrão, Redmine fora do ar e o aviso de invalidação (fs.watch → SSE).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import express from 'express';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bluemine-integ-'));
const raiz = path.join(tmp, 'raiz');
fs.mkdirSync(raiz);
process.env.BLUEMINE_DATA_DIR = tmp;
process.env.BLUEMINE_VAULT_KEY = crypto.randomBytes(32).toString('base64');
process.env.INTEGRACOES_RAIZ = raiz;

const estado = (id, extra = '') => `---
id: ${id}
redmine: 97477
plataforma: Zé Delivery
tipo: food
fase: acesso
entrou_na_fase_em: 2026-11-24
bola_com: parceiro
cobrar_em: 2026-12-01
${extra}---

## Diário
- 2026-11-24 · Início.

## Notas
Livre.
`;

let redmine;
let redmineUp = true;
let srv;
let base;
let H;
let issueEvents;

beforeAll(async () => {
  redmine = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const json = (o) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(o));
    };
    if (u.pathname === '/users/current.json') return json({ user: { id: 7 } });
    if (u.pathname === '/issues.json') {
      if (!redmineUp) {
        res.statusCode = 503;
        return res.end('{}');
      }
      return json({
        issues: [
          { id: 97477, subject: 'Zé Delivery', status: { id: 1, name: 'Pendente Análise' } },
        ],
      });
    }
    res.statusCode = 404;
    res.end('{}');
  });
  await new Promise((r) => redmine.listen(0, '127.0.0.1', r));
  H = {
    'x-redmine-url': `http://127.0.0.1:${redmine.address().port}`,
    'x-redmine-key': 'k',
    'content-type': 'application/json',
  };
  fs.mkdirSync(path.join(raiz, 'zedelivery-97477'));
  fs.writeFileSync(path.join(raiz, 'zedelivery-97477', 'ESTADO.md'), estado('zedelivery-97477'));
  fs.mkdirSync(path.join(raiz, 'quebrado-1'));
  fs.writeFileSync(path.join(raiz, 'quebrado-1', 'ESTADO.md'), '---\nid: [oops\n---\n');

  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  issueEvents = require('../services/issueEvents.js');
  const errorMiddleware = require('../lib/errorMiddleware.js');
  const app = express();
  app.use(express.json());
  app.use('/api', require('./integracoes.js'));
  app.use(errorMiddleware);
  srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
});

afterAll(async () => {
  (await import('node:module'))
    .createRequire(import.meta.url)('../services/integracoesWatch.js')
    .stop();
  await new Promise((r) => srv.close(r));
  await new Promise((r) => redmine.close(r));
  fs.rmSync(tmp, { recursive: true, force: true });
});

const send = async (method, p, body) => {
  const r = await fetch(base + p, {
    method,
    headers: H,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await r.json() };
};

describe('integracoes ponta a ponta', () => {
  it('lista com status do Redmine, divergência e arquivo quebrado sem derrubar os demais', async () => {
    const { status, body } = await send('GET', '/integracoes');
    expect(status).toBe(200);
    expect(body.redmineOk).toBe(true);
    const ze = body.itens.find((i) => i.id === 'zedelivery-97477');
    expect(ze.redmineStatus).toBe('Pendente Análise');
    expect(ze.calc.cobranca).toBeTruthy();
    const q = body.itens.find((i) => i.id === 'quebrado-1');
    expect(q.erro).toMatch(/YAML/);
    expect(body.resumo.comErro).toBe(1);
  });

  it('PATCH grava; com baseMtime velho responde 409 com o estado atual', async () => {
    const { body: um } = await send('GET', '/integracoes/zedelivery-97477');
    const ok = await send('PATCH', '/integracoes/zedelivery-97477', {
      fields: { fase: 'sandbox' },
      baseMtime: um.mtime,
    });
    expect(ok.status).toBe(200);
    expect(ok.body.fase).toBe('sandbox');
    expect(ok.body.diario[0].texto).toBe('fase: acesso -> sandbox');
    // segunda gravação com o mtime antigo = outra sessão gravou no meio
    const velho = await send('PATCH', '/integracoes/zedelivery-97477', {
      fields: { aguardando: 'perdida' },
      baseMtime: um.mtime,
    });
    expect(velho.status).toBe(409);
    expect(velho.body.atual.fase).toBe('sandbox');
    const txt = fs.readFileSync(path.join(raiz, 'zedelivery-97477', 'ESTADO.md'), 'utf8');
    expect(txt).not.toContain('perdida');
  });

  it('diário e criação', async () => {
    const sem = await send('POST', '/integracoes/zedelivery-97477/diario', { texto: 'x' });
    expect(sem.status).toBe(400);
    const { body: atual } = await send('GET', '/integracoes/zedelivery-97477');
    const d = await send('POST', '/integracoes/zedelivery-97477/diario', {
      texto: 'Cobrei',
      baseMtime: atual.mtime,
    });
    expect(d.status).toBe(200);
    expect(d.body.diario[0].texto).toBe('Cobrei');
    const c = await send('POST', '/integracoes', {
      id: 'shopee-97487',
      redmine: 97487,
      plataforma: 'Shopee',
      tipo: 'marketplace',
    });
    expect(c.status).toBe(201);
    expect(fs.existsSync(path.join(raiz, 'shopee-97487', 'ESTADO.md'))).toBe(true);
    const dup = await send('POST', '/integracoes', {
      id: 'shopee-97487',
      plataforma: 'S',
      tipo: 'food',
    });
    expect(dup.status).toBe(409);
    expect(c.body.temBriefing).toBe(true);
    expect(fs.existsSync(path.join(raiz, 'shopee-97487', 'BRIEFING-INICIO.md'))).toBe(true);
  });

  it('briefing de integração antiga: 201 na primeira vez, 409 depois', async () => {
    const g = await send('POST', '/integracoes/zedelivery-97477/briefing');
    expect(g.status).toBe(201);
    expect(g.body.temBriefing).toBe(true);
    const de_novo = await send('POST', '/integracoes/zedelivery-97477/briefing');
    expect(de_novo.status).toBe(409);
  });

  it('id fora do padrão → 400', async () => {
    for (const id of ['Ab', 'a%2Fb', '..%5Cx', 'x']) {
      const r = await send('GET', `/integracoes/${id}`);
      expect(r.status, id).toBe(400);
    }
    const r = await send('POST', '/integracoes', { id: '../fora', plataforma: 'X', tipo: 'food' });
    expect(r.status).toBe(400);
    expect(fs.existsSync(path.join(tmp, 'fora'))).toBe(false);
  });

  it('Redmine fora do ar: a tela continua, sem divergência', async () => {
    redmineUp = false;
    // outro conjunto de ids para furar o cache de 60 s
    fs.writeFileSync(
      path.join(raiz, 'zedelivery-97477', 'ESTADO.md'),
      fs
        .readFileSync(path.join(raiz, 'zedelivery-97477', 'ESTADO.md'), 'utf8')
        .replace('redmine: 97477', 'redmine: 97478'),
    );
    const { status, body } = await send('GET', '/integracoes');
    expect(status).toBe(200);
    expect(body.redmineOk).toBe(false);
    const ze = body.itens.find((i) => i.id === 'zedelivery-97477');
    expect(ze.divergencia).toBeNull();
    expect(ze.fase).toBe('sandbox');
    redmineUp = true;
  });

  it('Redmine fora do ar (inclusive /users/current): ainda lista e grava', async () => {
    const { body: antes } = await send('GET', '/integracoes/zedelivery-97477');
    const saved = redmine;
    await new Promise((r) => saved.close(r));
    try {
      // userId vence o cache de 5 min? O cache existe; força falha com outra chave.
      const r = await fetch(base + '/integracoes', {
        headers: { ...H, 'x-redmine-key': 'outra-chave' },
      });
      expect(r.status).toBe(200);
      const p = await fetch(base + '/integracoes/zedelivery-97477', {
        method: 'PATCH',
        headers: { ...H, 'x-redmine-key': 'outra-chave' },
        body: JSON.stringify({ fields: { aguardando: 'offline' }, baseMtime: antes.mtime }),
      });
      expect(p.status).toBe(200);
    } finally {
      redmine = http.createServer(saved.listeners('request')[0]);
      await new Promise((r) =>
        redmine.listen(Number(new URL(H['x-redmine-url']).port), '127.0.0.1', r),
      );
    }
  });

  it('config: valida e persiste', async () => {
    const r = await send('PUT', '/integracoes/config', {
      raiz,
      limiteAtivas: 2,
      diasAlerta: [3, 6],
    });
    expect(r.body).toEqual({ raiz, limiteAtivas: 2, diasAlerta: [3, 6] });
    expect((await send('GET', '/integracoes/config')).body.limiteAtivas).toBe(2);
  });

  it('editar o arquivo por fora gera invalidação SSE em até 2 s', async () => {
    await send('GET', '/integracoes'); // arma o watcher
    const got = new Promise((resolve) => {
      const un = issueEvents.subscribe('k|1', (p) => {
        if (p.reason === 'integracoes') {
          un();
          resolve(true);
        }
      });
      setTimeout(() => resolve(false), 2000);
    });
    const f = path.join(raiz, 'shopee-97487', 'ESTADO.md');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8') + '\n');
    expect(await got).toBe(true);
  });
});
