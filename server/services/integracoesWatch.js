// Vigia a pasta raiz das integrações: quando um ESTADO.md muda (o Claude gravou,
// ou você editou num editor), avisa as janelas abertas pelo canal SSE existente
// para o React Query recarregar ['integracoes']. Só invalidação, sem dados.
const fs = require('fs');
const path = require('path');
const issueEvents = require('./issueEvents');

const DEBOUNCE_MS = 300;

let watcher = null;
let watched = null;
let timer = null;

// Só ESTADO.md importa (builds e npm dentro das pastas não devem recarregar a tela).
// O Windows às vezes reporta só o nome da pasta, sem o do arquivo: sem separador e
// sem ponto também conta. O .tmp da nossa gravação atômica é ignorado.
function relevante(filename) {
  const f = String(filename || '');
  if (!f) return true;
  if (path.basename(f).toLowerCase() === 'estado.md') return true;
  return path.basename(f) === f && !f.includes('.');
}

function notify() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    issueEvents.broadcast({ reason: 'integracoes' });
  }, DEBOUNCE_MS);
}

function stop() {
  clearTimeout(timer);
  if (watcher) {
    try {
      watcher.close();
    } catch {
      /* já fechado */
    }
  }
  watcher = null;
  watched = null;
}

// Idempotente: chamado a cada leitura da lista; só (re)arma se a raiz mudou.
function ensureWatching(raiz) {
  if (!raiz) return stop();
  const dir = path.resolve(raiz);
  if (watcher && watched === dir) return;
  stop();
  try {
    watcher = fs.watch(dir, { recursive: true, persistent: false }, (_ev, filename) => {
      // O Windows às vezes reporta só o nome da pasta, não o do arquivo: qualquer
      // evento serve, menos o .tmp da nossa gravação atômica (o rename gera outro).
      if (relevante(filename)) notify();
    });
    watcher.on('error', stop);
    watched = dir;
  } catch {
    stop(); // pasta inexistente/sem permissão: tenta de novo na próxima leitura
  }
}

module.exports = { ensureWatching, stop, DEBOUNCE_MS };
