// Regras puras da Central de Integrações (sem I/O): fases, score, limite de
// ativas, dias na fase e faixas de cobrança. O servidor calcula e devolve o
// resultado pronto ao cliente, para a regra ter um único lugar (e testes).

const FASES = [
  'fila',
  'analise',
  'acesso',
  'sandbox',
  'desenvolvimento',
  'homologacao',
  'producao',
  'estacionada',
];
const FASES_ATIVAS = ['analise', 'acesso', 'sandbox', 'desenvolvimento', 'homologacao'];
const BOLAS = ['eu', 'parceiro', 'interno'];
const TIPOS = ['food', 'marketplace'];

const DEFAULT_CONFIG = { raiz: '', limiteAtivas: 4, diasAlerta: [7, 14] };

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

const isFaseAtiva = (fase) => FASES_ATIVAS.includes(fase);

// "Hoje" no fuso local, como AAAA-MM-DD (as datas do arquivo não têm hora).
function todayISO(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

function isValidISODate(s) {
  if (typeof s !== 'string' || !ISO_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// Diferença em dias inteiros entre duas datas ISO (b - a).
function diffDays(a, b) {
  const t = (s) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((t(b) - t(a)) / 86400000);
}

function addDaysISO(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

const inRange15 = (v) => Number.isInteger(v) && v >= 1 && v <= 5;

// score = 2·demanda + abertura_api + (6 − esforço), máx. 20. Sem os três
// números a integração ainda não tem score (null) e vai para o fim da fila.
function score(prioridade) {
  const p = prioridade || {};
  if (!inRange15(p.demanda) || !inRange15(p.abertura_api) || !inRange15(p.esforco)) return null;
  return 2 * p.demanda + p.abertura_api + (6 - p.esforco);
}

function diasNaFase(entrouEm, hoje) {
  if (!isValidISODate(entrouEm)) return null;
  return Math.max(0, diffDays(entrouEm, hoje));
}

// Faixa de cobrança. Só vale para quem não está comigo e está numa fase ativa.
// Ativa, fora de mim e sem data válida → 'sem_data' (erro que a tela mostra).
function faixaCobranca({ fase, bola_com: bola, cobrar_em: data }, hoje) {
  if (!isFaseAtiva(fase) || bola === 'eu' || !BOLAS.includes(bola)) return null;
  if (!isValidISODate(data)) return 'sem_data';
  const dias = diffDays(hoje, data);
  if (dias < 0) return 'vencida';
  if (dias === 0) return 'hoje';
  if (dias <= 7) return 'semana';
  return 'depois';
}

// Nível de alerta de "N dias na fase" (0 ok, 1 âmbar, 2 vermelho).
function nivelDiasNaFase(dias, [amarelo, vermelho] = DEFAULT_CONFIG.diasAlerta) {
  if (dias == null) return 0;
  if (dias > vermelho) return 2;
  if (dias > amarelo) return 1;
  return 0;
}

// Quantas contam no limite: fase ativa E bola comigo (esperar parceiro não
// consome a capacidade do João).
function contarAtivasComigo(itens) {
  return itens.filter((i) => isFaseAtiva(i.fase) && i.bola_com === 'eu').length;
}

// Puxar/mover para uma fase ativa com bola comigo estoura o limite?
function estouraLimite(itens, limite, { id, fase, bola_com: bola }) {
  if (!isFaseAtiva(fase) || bola !== 'eu') return false;
  const outras = itens.filter((i) => i.id !== id);
  return contarAtivasComigo(outras) + 1 > limite;
}

// Aviso (não sincroniza): o status do Redmine contradiz a fase? Heurística por
// nome do status, para não depender de IDs: "início" (nova/pendente análise),
// "fechado" (concluída/fechada/rejeitada/resolvida) e o resto é "andamento".
const norm = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

function divergenciaRedmine(fase, statusNome) {
  if (!statusNome || !FASES.includes(fase)) return null;
  const n = norm(statusNome);
  const fechado = /(conclu|fechad|resolvid|rejeitad|finaliz|cancelad|entregue)/.test(n);
  const inicio = /(^nov[ao]( |$)|pendente analise|aguardando analise|backlog)/.test(n);
  if (fase === 'producao') return fechado ? null : 'Redmine ainda aberto, fase = produção';
  if (fase === 'estacionada') return null;
  if (fechado) return 'Redmine fechado, fase ainda não é produção';
  if (inicio && !['fila', 'analise', 'acesso'].includes(fase)) {
    return `Redmine "${statusNome}" e fase ${fase}`;
  }
  return null;
}

function sanitizeConfig(cfg) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  const limite = Number(c.limiteAtivas);
  const dias = Array.isArray(c.diasAlerta) ? c.diasAlerta.map(Number) : [];
  const diasOk =
    dias.length === 2 && dias.every((n) => Number.isInteger(n) && n >= 0) && dias[0] < dias[1];
  return {
    raiz: typeof c.raiz === 'string' ? c.raiz.trim() : '',
    limiteAtivas:
      Number.isInteger(limite) && limite >= 1 && limite <= 50
        ? limite
        : DEFAULT_CONFIG.limiteAtivas,
    diasAlerta: diasOk ? dias : [...DEFAULT_CONFIG.diasAlerta],
  };
}

module.exports = {
  FASES,
  FASES_ATIVAS,
  BOLAS,
  TIPOS,
  DEFAULT_CONFIG,
  isFaseAtiva,
  todayISO,
  isValidISODate,
  diffDays,
  addDaysISO,
  score,
  diasNaFase,
  faixaCobranca,
  nivelDiasNaFase,
  contarAtivasComigo,
  estouraLimite,
  divergenciaRedmine,
  sanitizeConfig,
};
