// Configuração pessoal da Central de Integrações (pasta raiz, limite de ativas,
// dias de alerta). Por usuário do Redmine, cifrada em repouso como as frentes.
// Os ESTADO.md em si NÃO passam por aqui: ficam em texto aberto para o Claude.
const { dataFile, readJsonSecure, writeJsonSecure } = require('../lib/secureStore');
const { sanitizeConfig } = require('../lib/integracoesCalc');

const FILE = dataFile('integracoes.json');

let store = {};
try {
  const raw = readJsonSecure(FILE, {});
  store = raw && typeof raw === 'object' ? raw : {};
} catch {
  store = {};
}

// INTEGRACOES_RAIZ: raiz padrão para quem ainda não configurou (dev/testes).
function getConfig(userId) {
  const cfg = sanitizeConfig(store[userId]);
  if (!cfg.raiz && process.env.INTEGRACOES_RAIZ) cfg.raiz = process.env.INTEGRACOES_RAIZ;
  return cfg;
}

function saveConfig(userId, cfg) {
  store[userId] = sanitizeConfig(cfg);
  writeJsonSecure(FILE, store);
  return getConfig(userId);
}

module.exports = { getConfig, saveConfig };
