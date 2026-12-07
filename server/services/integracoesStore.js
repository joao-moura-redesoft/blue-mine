// Estado das integrações: um ESTADO.md por pasta, em <raiz>/<id>/ESTADO.md.
// Front-matter YAML + corpo Markdown. O Claude (nas sessões) e o Bluemine leem e
// escrevem o MESMO arquivo, por isso aqui:
//   • campos desconhecidos do front-matter são preservados;
//   • o corpo fora da linha do Diário é preservado byte a byte;
//   • a gravação é atômica (tmp + rename) e detecta escrita concorrente (mtime);
//   • só se toca em <raiz>/<id>/ESTADO.md (id restrito, sem links simbólicos).
//
// Sem estado em memória: tudo é lido do disco a cada chamada (são ~16 arquivos
// pequenos). Quem muda o arquivo por fora aparece na próxima leitura.
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const AppError = require('../lib/AppError');
const calc = require('../lib/integracoesCalc');
const BRIEFING_PADRAO = require('./briefingPadrao');

const ID_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;
const ARQUIVO = 'ESTADO.md';
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const MAX_TEXT = 2000;

// JSON_SCHEMA: datas (2026-11-24) ficam como texto em vez de virarem Date, e o
// que é gravado volta idêntico.
const YAML_OPTS = { schema: yaml.JSON_SCHEMA };

const badRequest = (msg) => new AppError(400, msg);

// ── Caminhos ────────────────────────────────────────────────────────────────

function validateId(id) {
  if (typeof id !== 'string' || !ID_RE.test(id)) {
    throw badRequest('id inválido (use letras minúsculas, números e hífen)');
  }
  return id;
}

function assertRaiz(raiz) {
  if (typeof raiz !== 'string' || !raiz.trim()) {
    throw badRequest('Pasta raiz das integrações não configurada');
  }
  if (!path.isAbsolute(raiz)) throw badRequest('A pasta raiz deve ser um caminho absoluto');
  let st;
  try {
    st = fs.statSync(raiz);
  } catch {
    throw badRequest('Pasta raiz não encontrada');
  }
  if (!st.isDirectory()) throw badRequest('A raiz configurada não é uma pasta');
  return path.resolve(raiz);
}

const isLink = (p) => {
  try {
    return fs.lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
};

// Resolve <raiz>/<id> e <raiz>/<id>/ESTADO.md, recusando links simbólicos e
// qualquer coisa que escape da raiz.
function resolvePaths(raiz, id) {
  validateId(id);
  const base = assertRaiz(raiz);
  const dir = path.join(base, id);
  const file = path.join(dir, ARQUIVO);
  if (path.dirname(dir) !== base || path.dirname(file) !== dir) {
    throw badRequest('Caminho fora da raiz');
  }
  if (isLink(dir) || isLink(file)) throw badRequest('Links simbólicos não são permitidos');
  return { base, dir, file };
}

// ── Parse ───────────────────────────────────────────────────────────────────

const FM_RE = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

function detectEol(text) {
  return text.includes('\r\n') ? '\r\n' : '\n';
}

// Separa o arquivo em { head (yaml), body (resto, intacto) }.
function splitFile(text) {
  const bom = text.charCodeAt(0) === 0xfeff ? text.slice(0, 1) : '';
  const m = FM_RE.exec(text.slice(bom.length));
  if (!m) throw new Error('front-matter ausente (o arquivo deve começar com ---)');
  return { bom, head: m[1], prefix: bom + m[0], body: text.slice(bom.length + m[0].length) };
}

function parseHead(head) {
  let data;
  try {
    data = yaml.load(head, YAML_OPTS);
  } catch (e) {
    throw new Error(`YAML inválido: ${String(e.reason || e.message).split('\n')[0]}`);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('o front-matter deve ser um mapa chave: valor');
  }
  return data;
}

const DIARIO_HEAD_RE = /^##[ \t]+Di[aá]rio[ \t]*$/m;
const DIARIO_LINE_RE = /^-[ \t]+(\d{4}-\d{2}-\d{2})[ \t]*[·\-–:][ \t]*(.*?)[ \t]*$/;

// Posição da seção "## Diário" no corpo: onde começam e terminam as linhas.
function diarioSpan(body) {
  const m = DIARIO_HEAD_RE.exec(body);
  if (!m) return null;
  const start = m.index + m[0].length;
  const rest = body.slice(start);
  const next = /\r?\n##[ \t]/.exec(rest);
  return { start, end: next ? start + next.index : body.length };
}

function parseDiario(body) {
  const span = diarioSpan(body);
  if (!span) return [];
  const out = [];
  for (const raw of body.slice(span.start, span.end).split(/\r?\n/)) {
    const m = DIARIO_LINE_RE.exec(raw.trim());
    if (m) out.push({ data: m[1], texto: m[2] });
  }
  return out;
}

// Insere a linha logo abaixo do título do Diário (mais recente no topo). Sem a
// seção, cria uma no fim do corpo. Não toca em mais nenhum byte.
function insertDiario(body, linha, eol) {
  const span = diarioSpan(body);
  if (!span) {
    const sep = body === '' || /\n$/.test(body) ? '' : eol;
    return `${body}${sep}${body ? eol : ''}## Diário${eol}${linha}${eol}`;
  }
  // `start` está no fim do título; a quebra de linha dele fica antes da linha nova.
  const after = body.slice(span.start);
  const nl = /^\r?\n/.exec(after);
  if (!nl) return `${body.slice(0, span.start)}${eol}${linha}${after ? eol : ''}${after}`;
  const cut = span.start + nl[0].length;
  return `${body.slice(0, cut)}${linha}${eol}${body.slice(cut)}`;
}

// ── Validação ───────────────────────────────────────────────────────────────

function validate(data, id) {
  const erros = [];
  const avisos = [];
  if (data.id !== id) erros.push(`id "${data.id}" difere do nome da pasta "${id}"`);
  if (data.redmine != null && !Number.isInteger(data.redmine))
    erros.push('redmine deve ser inteiro');
  if (!data.plataforma || typeof data.plataforma !== 'string')
    erros.push('plataforma é obrigatória');
  if (!calc.TIPOS.includes(data.tipo)) erros.push(`tipo deve ser ${calc.TIPOS.join(' | ')}`);
  if (!calc.FASES.includes(data.fase)) erros.push(`fase deve ser ${calc.FASES.join(' | ')}`);
  if (!calc.BOLAS.includes(data.bola_com))
    erros.push(`bola_com deve ser ${calc.BOLAS.join(' | ')}`);
  if (!calc.isValidISODate(data.entrou_na_fase_em)) {
    erros.push('entrou_na_fase_em deve ser uma data AAAA-MM-DD');
  }
  if (data.cobrar_em != null && data.cobrar_em !== '' && !calc.isValidISODate(data.cobrar_em)) {
    erros.push('cobrar_em deve ser uma data AAAA-MM-DD');
  }
  const p = data.prioridade;
  if (p != null) {
    if (typeof p !== 'object' || Array.isArray(p)) erros.push('prioridade deve ser um mapa');
    else {
      for (const k of ['demanda', 'abertura_api', 'esforco']) {
        if (p[k] != null && !(Number.isInteger(p[k]) && p[k] >= 1 && p[k] <= 5)) {
          erros.push(`prioridade.${k} deve ser de 1 a 5`);
        }
      }
    }
  }
  if (
    erros.length === 0 &&
    calc.isFaseAtiva(data.fase) &&
    data.bola_com !== 'eu' &&
    !calc.isValidISODate(data.cobrar_em)
  ) {
    avisos.push('cobrar_em é obrigatório enquanto a bola não está comigo');
  }
  return { erros, avisos };
}

// ── Leitura ─────────────────────────────────────────────────────────────────

const statMtime = (file) => fs.statSync(file).mtimeMs;

function lerBruto(file) {
  // mtime lido ANTES do conteúdo: se alguém gravar entre as duas leituras, o
  // mtime guardado fica velho e a próxima gravação toma 409 (lado seguro).
  const mtime = statMtime(file);
  const text = fs.readFileSync(file, 'utf8');
  return { text, mtime };
}

// Lê e interpreta um arquivo. Nunca lança por conteúdo inválido: devolve o item
// com `erro` preenchido para a tela mostrar o cartão com o selo de erro.
function parseItem(id, text, mtime) {
  const base = { id, mtime, erro: null, avisos: [], diario: [] };
  let parts;
  let data;
  try {
    parts = splitFile(text);
    data = parseHead(parts.head);
  } catch (e) {
    return { ...base, erro: e.message, plataforma: id, fase: null, bola_com: null, tipo: null };
  }
  const { erros, avisos } = validate(data, id);
  return {
    ...data,
    id,
    mtime,
    erro: erros.length ? erros.join('; ') : null,
    avisos,
    diario: parseDiario(parts.body),
  };
}

function lerIntegracao(raiz, id, { corpo = false } = {}) {
  const { file } = resolvePaths(raiz, id);
  if (!fs.existsSync(file)) throw new AppError(404, 'Integração não encontrada');
  const { text, mtime } = lerBruto(file);
  const item = parseItem(id, text, mtime);
  item.temBriefing = fs.existsSync(path.join(path.dirname(file), BRIEFING));
  if (corpo) {
    try {
      item.corpo = splitFile(text).body;
    } catch {
      item.corpo = '';
    }
  }
  return item;
}

function listarIds(raiz) {
  const base = assertRaiz(raiz);
  const ids = [];
  for (const ent of fs.readdirSync(base, { withFileTypes: true })) {
    if (!ent.isDirectory() || !ID_RE.test(ent.name)) continue;
    const file = path.join(base, ent.name, ARQUIVO);
    if (fs.existsSync(file) && !isLink(file)) ids.push(ent.name);
  }
  return ids.sort();
}

function listarIntegracoes(raiz) {
  return listarIds(raiz).map((id) => {
    try {
      return lerIntegracao(raiz, id);
    } catch (e) {
      return { id, mtime: 0, erro: e.message, avisos: [], diario: [], plataforma: id };
    }
  });
}

// ── Cálculos derivados (devolvidos prontos ao cliente) ──────────────────────

function decorar(item, config, hoje = calc.todayISO()) {
  const cfg = calc.sanitizeConfig(config);
  const dias = calc.diasNaFase(item.entrou_na_fase_em, hoje);
  return {
    ...item,
    calc: {
      ativa: calc.isFaseAtiva(item.fase),
      score: calc.score(item.prioridade),
      diasNaFase: dias,
      alertaDias: calc.nivelDiasNaFase(dias, cfg.diasAlerta),
      cobranca: item.erro && !item.fase ? null : calc.faixaCobranca(item, hoje),
    },
  };
}

function resumo(itens, config, hoje = calc.todayISO()) {
  const cfg = calc.sanitizeConfig(config);
  const validos = itens.filter((i) => i.fase && calc.FASES.includes(i.fase));
  const count = (fn) => validos.filter(fn).length;
  return {
    hoje,
    limiteAtivas: cfg.limiteAtivas,
    ativasComigo: calc.contarAtivasComigo(validos),
    esperandoParceiro: count((i) => calc.isFaseAtiva(i.fase) && i.bola_com === 'parceiro'),
    interno: count((i) => calc.isFaseAtiva(i.fase) && i.bola_com === 'interno'),
    vencidas: count((i) => calc.faixaCobranca(i, hoje) === 'vencida'),
    comErro: itens.filter((i) => i.erro).length,
  };
}

// ── Escrita ─────────────────────────────────────────────────────────────────

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// tmp + rename. No Windows o rename falha (EPERM/EBUSY) se um editor ou o
// antivírus estiver com o arquivo aberto naquele instante: tenta de novo.
// `esperado` (mtime lido): conferido de novo logo antes do rename, o que estreita a
// janela em que uma escrita de outra sessão seria sobrescrita sem aviso.
function gravarAtomico(file, content, esperado) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, content, 'utf8');
  if (esperado != null && fs.existsSync(file) && statMtime(file) !== esperado) {
    fs.unlinkSync(tmp);
    throw conflito(
      lerIntegracao(path.dirname(path.dirname(file)), path.basename(path.dirname(file))),
    );
  }
  let ultimo;
  for (let i = 0; i < 6; i++) {
    try {
      fs.renameSync(tmp, file);
      return statMtime(file);
    } catch (e) {
      ultimo = e;
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) break;
      sleepSync(40 * (i + 1));
    }
  }
  try {
    fs.unlinkSync(tmp);
  } catch {
    /* já não existe */
  }
  throw ultimo;
}

const dumpHead = (data, eol) =>
  yaml.dump(data, { ...YAML_OPTS, lineWidth: -1, noRefs: true }).replace(/\n/g, eol);

function montarArquivo({ bom = '' }, data, body, eol) {
  return `${bom}---${eol}${dumpHead(data, eol)}---${eol}${body}`;
}

function conflito(atual) {
  const err = new AppError(409, 'O arquivo mudou em outra sessão');
  err.conflito = true;
  err.atual = atual;
  return err;
}

const cleanText = (v) =>
  String(v ?? '')
    .replace(/\s*[\r\n]+\s*/g, ' ')
    .trim()
    .slice(0, MAX_TEXT);
const isPlain = (v) => v && typeof v === 'object' && !Array.isArray(v);

function normalizeValue(key, value) {
  if (value === undefined) return undefined;
  if (key === 'redmine') {
    if (value === null || value === '') return null;
    const n = Number(value);
    if (!Number.isInteger(n) || n <= 0) throw badRequest('redmine deve ser um inteiro');
    return n;
  }
  if (typeof value === 'string') return cleanText(value);
  return value;
}

// Aplica o PATCH: objetos (prioridade, matriz) mesclam chave a chave; null/''
// remove a chave interna; o resto substitui.
function aplicarCampos(data, fields) {
  const out = { ...data };
  for (const [key, raw] of Object.entries(fields)) {
    if (FORBIDDEN_KEYS.has(key) || !KEY_RE.test(key)) throw badRequest(`campo inválido: ${key}`);
    if (key === 'id') continue;
    const value = normalizeValue(key, raw);
    if (value === undefined) continue;
    if (isPlain(value) && isPlain(out[key])) {
      const merged = { ...out[key] };
      for (const [k, v] of Object.entries(value)) {
        if (FORBIDDEN_KEYS.has(k)) continue;
        if (v === null || v === '') delete merged[k];
        else merged[k] = typeof v === 'string' ? cleanText(v) : v;
      }
      out[key] = merged;
    } else if (value === '' && ['cobrar_em', 'aguardando', 'sessao_claude'].includes(key)) {
      out[key] = null;
    } else {
      out[key] = value;
    }
  }
  return out;
}

function entradaDiario(data, texto) {
  return `- ${data} · ${cleanText(texto)}`;
}

function atualizarCampos(raiz, id, { fields, baseMtime } = {}, { hoje = calc.todayISO() } = {}) {
  if (!isPlain(fields)) throw badRequest('fields deve ser um objeto');
  const { file } = resolvePaths(raiz, id);
  if (!fs.existsSync(file)) throw new AppError(404, 'Integração não encontrada');
  const { text, mtime } = lerBruto(file);
  if (baseMtime != null && Number(baseMtime) !== mtime) {
    throw conflito(parseItem(id, text, mtime));
  }
  let parts;
  let data;
  try {
    parts = splitFile(text);
    data = parseHead(parts.head);
  } catch (e) {
    throw new AppError(422, `Arquivo com erro, corrija antes de editar: ${e.message}`);
  }
  const eol = detectEol(text);
  const faseAntes = data.fase;
  const novo = aplicarCampos(data, fields);
  let body = parts.body;
  if (novo.fase !== faseAntes) {
    novo.entrou_na_fase_em = hoje;
    body = insertDiario(body, entradaDiario(hoje, `fase: ${faseAntes} -> ${novo.fase}`), eol);
  }
  const { erros } = validate(novo, id);
  if (erros.length) throw badRequest(erros.join('; '));
  gravarAtomico(file, montarArquivo(parts, novo, body, eol), mtime);
  return lerIntegracao(raiz, id);
}

function adicionarDiario(
  raiz,
  id,
  { data, texto, baseMtime } = {},
  { hoje = calc.todayISO() } = {},
) {
  const t = cleanText(texto);
  if (!t) throw badRequest('texto é obrigatório');
  const dia = data || hoje;
  if (!calc.isValidISODate(dia)) throw badRequest('data inválida');
  const { file } = resolvePaths(raiz, id);
  if (!fs.existsSync(file)) throw new AppError(404, 'Integração não encontrada');
  const { text, mtime } = lerBruto(file);
  if (baseMtime != null && Number(baseMtime) !== mtime) throw conflito(parseItem(id, text, mtime));
  let parts;
  try {
    parts = splitFile(text);
    parseHead(parts.head);
  } catch (e) {
    throw new AppError(422, `Arquivo com erro, corrija antes de editar: ${e.message}`);
  }
  const eol = detectEol(text);
  const body = insertDiario(parts.body, entradaDiario(dia, t), eol);
  // O front-matter é reaproveitado como veio (sem reserializar): só o corpo muda.
  // Sem newline depois do `---` final, o título do Diário colaria nele.
  const prefix = parts.prefix.endsWith('\n') ? parts.prefix : parts.prefix + eol;
  gravarAtomico(file, prefix + body, mtime);
  return lerIntegracao(raiz, id);
}

function criarIntegracao(
  raiz,
  { id, redmine, plataforma, tipo } = {},
  { hoje = calc.todayISO() } = {},
) {
  const { dir, file } = resolvePaths(raiz, id);
  if (fs.existsSync(file)) throw new AppError(409, 'Já existe um ESTADO.md para este id');
  const nome = cleanText(plataforma);
  if (!nome) throw badRequest('plataforma é obrigatória');
  if (!calc.TIPOS.includes(tipo)) throw badRequest(`tipo deve ser ${calc.TIPOS.join(' | ')}`);
  const rm = normalizeValue('redmine', redmine);
  const data = {
    id,
    ...(rm ? { redmine: rm } : {}),
    plataforma: nome,
    tipo,
    fase: 'fila',
    entrou_na_fase_em: hoje,
    bola_com: 'eu',
  };
  const body = `\n## Diário\n${entradaDiario(hoje, 'Criada no Bluemine (fila), com BRIEFING-INICIO.md.')}\n\n## Notas\nNada de credenciais aqui (ficam em .local/). CPF sempre mascarado.\n`;
  fs.mkdirSync(dir, { recursive: true });
  gravarAtomico(file, montarArquivo({}, data, body, '\n'));
  escreverBriefing(raiz, id, { plataforma: nome, redmine: rm, tipo }, { hoje });
  return lerIntegracao(raiz, id);
}

// ── Briefing da sessão do Claude ────────────────────────────────────────────
// BRIEFING-INICIO.md: o que a sessão nova lê para seguir o método das integrações iFood.

const BRIEFING = 'BRIEFING-INICIO.md';
const MODELO_DIR = '_modelo-integracao';
const MODELO_ARQ = 'BRIEFING-MODELO.md';

function modeloBriefing(base) {
  const arq = path.join(base, MODELO_DIR, MODELO_ARQ);
  if (fs.existsSync(arq) && !isLink(arq) && !isLink(path.dirname(arq))) {
    return fs.readFileSync(arq, 'utf8');
  }
  return BRIEFING_PADRAO;
}

function montarBriefing(modelo, { id, plataforma, redmine, tipo, hoje }) {
  const vals = {
    plataforma: plataforma || id,
    redmine: redmine != null ? String(redmine) : '?',
    pasta: id,
    tipo: tipo || '',
    hoje,
  };
  return modelo.replace(/\{\{(plataforma|redmine|pasta|tipo|hoje)\}\}/g, (_, k) => vals[k]);
}

function escreverBriefing(raiz, id, dados, { hoje = calc.todayISO() } = {}) {
  const { base, dir } = resolvePaths(raiz, id);
  const arq = path.join(dir, BRIEFING);
  if (isLink(arq)) throw badRequest('Links simbólicos não são permitidos');
  if (fs.existsSync(arq)) throw new AppError(409, 'Já existe um BRIEFING-INICIO.md nesta pasta');
  const texto = montarBriefing(modeloBriefing(base), { id, ...dados, hoje });
  fs.writeFileSync(arq, texto, { encoding: 'utf8', flag: 'wx' });
  fs.mkdirSync(path.join(dir, '.local'), { recursive: true });
  return arq;
}

function temBriefing(raiz, id) {
  const { dir } = resolvePaths(raiz, id);
  return fs.existsSync(path.join(dir, BRIEFING));
}

// Gera o briefing de uma integração que já existe (criada antes desta função).
function gerarBriefing(raiz, id, { hoje = calc.todayISO() } = {}) {
  const item = lerIntegracao(raiz, id);
  if (item.erro && !item.fase) {
    throw new AppError(422, `Arquivo com erro, corrija antes: ${item.erro}`);
  }
  escreverBriefing(raiz, id, item, { hoje });
  return lerIntegracao(raiz, id);
}

module.exports = {
  ID_RE,
  ARQUIVO,
  validateId,
  resolvePaths,
  splitFile,
  parseItem,
  parseDiario,
  insertDiario,
  validate,
  lerIntegracao,
  listarIds,
  listarIntegracoes,
  decorar,
  resumo,
  atualizarCampos,
  adicionarDiario,
  criarIntegracao,
  gerarBriefing,
  temBriefing,
  montarBriefing,
  BRIEFING,
  gravarAtomico,
};
