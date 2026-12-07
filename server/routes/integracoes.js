// CENTRAL DE INTEGRAÇÕES — gestão do portfólio de integrações (delivery e
// marketplaces). A fonte da verdade são os ESTADO.md em <raiz>/<id>/ (ver
// services/integracoesStore.js); o Redmine só é LIDO, para apontar divergência
// entre o status oficial e a fase.
const express = require('express');
const router = express.Router();
const { getMyUserId, makeRedmine } = require('../lib/redmine');
const AppError = require('../lib/AppError');
const handle = require('../lib/handle');
const calc = require('../lib/integracoesCalc');
const store = require('../services/integracoesStore');
const configStore = require('../services/integracoesConfig');
const { ensureWatching } = require('../services/integracoesWatch');

// O Redmine fora do ar não pode impedir de editar os ESTADO.md: se não der para
// descobrir o usuário, vale o último que usou a tela.
async function uidOf(req) {
  try {
    const uid = await getMyUserId(req);
    configStore.rememberUser(uid);
    return uid;
  } catch (err) {
    const last = configStore.lastUser();
    if (last != null) return last;
    throw err;
  }
}

const exigeBaseMtime = (v) => {
  if (v == null || !Number.isFinite(Number(v))) throw new AppError(400, 'baseMtime é obrigatório');
};

// ── Redmine (só leitura) ────────────────────────────────────────────────────
// Uma chamada para todas as issues da lista, cache curto. Falha do Redmine não
// quebra a tela: devolve {} e a tela só fica sem o aviso de divergência.
const CACHE_MS = 60_000;
const FAIL_CACHE_MS = 30_000;
const statusCache = new Map(); // chave -> { at, map }

async function buscarStatusRedmine(req, ids) {
  if (!ids.length) return { map: {}, ok: true };
  const key = `${req.headers['x-redmine-url'] || ''}|${[...ids].sort((a, b) => a - b).join(',')}`;
  const hit = statusCache.get(key);
  // Falha também fica em cache (curto): sem isso cada aviso do SSE esperaria o timeout.
  if (hit && Date.now() - hit.at < (hit.ok ? CACHE_MS : FAIL_CACHE_MS)) {
    return { map: hit.map, ok: hit.ok };
  }
  try {
    const { data } = await makeRedmine(req).get('/issues.json', {
      params: { issue_id: ids.join(','), status_id: '*', limit: 100 },
      timeout: 5000,
    });
    const map = {};
    for (const i of data.issues || []) {
      map[i.id] = { status: i.status?.name || null, assunto: i.subject || null };
    }
    statusCache.set(key, { at: Date.now(), map, ok: true });
    return { map, ok: true };
  } catch {
    const map = hit?.map || {};
    statusCache.set(key, { at: Date.now(), map, ok: false });
    return { map, ok: false };
  }
}

function enriquecer(item, config, redmineMap) {
  const out = store.decorar(item, config);
  const rm = item.redmine != null ? redmineMap[item.redmine] : null;
  out.redmineStatus = rm?.status ?? null;
  out.redmineAssunto = rm?.assunto ?? null;
  out.divergencia = rm ? calc.divergenciaRedmine(item.fase, rm.status) : null;
  return out;
}

// Config sem pasta válida não é erro 500: a tela mostra o aviso e abre o ajuste.
function listarSeguro(raiz) {
  try {
    ensureWatching(raiz);
    return { itens: store.listarIntegracoes(raiz), erroRaiz: null };
  } catch (e) {
    return { itens: [], erroRaiz: e.statusCode ? e.message : 'Não foi possível ler a pasta raiz' };
  }
}

// Conflito (409) devolve o estado atual do arquivo para a tela recarregar.
const comConflito = (res, err) => {
  if (err && err.conflito) {
    return res.status(409).json({ error: err.message, conflito: true, atual: err.atual });
  }
  throw err;
};

router.get(
  '/integracoes',
  handle(async (req, res) => {
    const uid = await uidOf(req);
    const config = configStore.getConfig(uid);
    const { itens, erroRaiz } = listarSeguro(config.raiz);
    const ids = [...new Set(itens.map((i) => i.redmine).filter(Number.isInteger))];
    const { map, ok } = await buscarStatusRedmine(req, ids);
    const lista = itens.map((i) => enriquecer(i, config, map));
    res.json({
      config,
      erroRaiz,
      redmineOk: ok,
      resumo: store.resumo(lista, config),
      itens: lista,
    });
  }),
);

router.get(
  '/integracoes/config',
  handle(async (req, res) => {
    res.json(configStore.getConfig(await uidOf(req)));
  }),
);

router.put(
  '/integracoes/config',
  handle(async (req, res) => {
    const uid = await uidOf(req);
    const saved = configStore.saveConfig(uid, req.body || {});
    ensureWatching(saved.raiz);
    res.json(saved);
  }),
);

router.post(
  '/integracoes',
  handle(async (req, res) => {
    const uid = await uidOf(req);
    const config = configStore.getConfig(uid);
    const item = store.criarIntegracao(config.raiz, req.body || {});
    res.status(201).json(enriquecer(item, config, {}));
  }),
);

router.get(
  '/integracoes/:id',
  handle(async (req, res) => {
    const uid = await uidOf(req);
    const config = configStore.getConfig(uid);
    const item = store.lerIntegracao(config.raiz, req.params.id, { corpo: true });
    const { map } = await buscarStatusRedmine(
      req,
      Number.isInteger(item.redmine) ? [item.redmine] : [],
    );
    res.json(enriquecer(item, config, map));
  }),
);

router.patch(
  '/integracoes/:id',
  handle(async (req, res) => {
    const uid = await uidOf(req);
    const config = configStore.getConfig(uid);
    const { fields, baseMtime } = req.body || {};
    exigeBaseMtime(baseMtime);
    try {
      const item = store.atualizarCampos(config.raiz, req.params.id, { fields, baseMtime });
      res.json(enriquecer(item, config, {}));
    } catch (err) {
      if (err.conflito) err.atual = enriquecer(err.atual, config, {});
      comConflito(res, err);
    }
  }),
);

// Gera o BRIEFING-INICIO.md de uma integração criada antes do briefing existir (409 se já há).
router.post(
  '/integracoes/:id/briefing',
  handle(async (req, res) => {
    const uid = await uidOf(req);
    const config = configStore.getConfig(uid);
    const item = store.gerarBriefing(config.raiz, req.params.id);
    res.status(201).json(enriquecer(item, config, {}));
  }),
);

router.post(
  '/integracoes/:id/diario',
  handle(async (req, res) => {
    const uid = await uidOf(req);
    const config = configStore.getConfig(uid);
    const { data, texto, baseMtime } = req.body || {};
    exigeBaseMtime(baseMtime);
    try {
      const item = store.adicionarDiario(config.raiz, req.params.id, { data, texto, baseMtime });
      res.json(enriquecer(item, config, {}));
    } catch (err) {
      if (err.conflito) err.atual = enriquecer(err.atual, config, {});
      comConflito(res, err);
    }
  }),
);

module.exports = router;
