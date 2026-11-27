#!/usr/bin/env node
// Seed dos ESTADO.md da Central de Integrações (docs/PLANO-INTEGRACOES.md §10).
//
// Cria <raiz>/<id>/ESTADO.md para as 16 integrações. Pastas que já existem só
// recebem o arquivo; as demais são criadas. NUNCA sobrescreve um ESTADO.md que
// já exista (use --force só se for isso mesmo que você quer).
//
//   node scripts/seed-integracoes.cjs --dry-run            # só lista o que faria
//   node scripts/seed-integracoes.cjs                      # grava na raiz padrão
//   node scripts/seed-integracoes.cjs --raiz D:\outra\pasta
//
// Sem credenciais nem CPF: o que for sigiloso (NDA, acessos) fica em `.local/`.
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const RAIZ_PADRAO = 'C:\\Users\\joao.moura\\Downloads\\mcp-server\\mcp-server';
const YAML_OPTS = { schema: yaml.JSON_SCHEMA, lineWidth: -1, noRefs: true };

const hojeISO = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const MARKETPLACES = [
  ['amazon-97489', 97489, 'Amazon'],
  ['shopee-97487', 97487, 'Shopee'],
  ['magalu-97485', 97485, 'Magalu'],
  ['mercadolivre-97484', 97484, 'Mercado Livre'],
  ['casasbahia-97494', 97494, 'Casas Bahia'],
  ['americanas-97493', 97493, 'Americanas'],
  ['temu-97492', 97492, 'Temu'],
  ['aliexpress-97491', 97491, 'AliExpress'],
  ['shein-97490', 97490, 'SHEIN'],
  ['tiktokshop-97488', 97488, 'TikTok Shop'],
  // Assunto confirmado no Redmine em 27/11/2026: "Integração b2click x marketplaces
  // Mirakl (KaBuM!, Carrefour, Leroy Merlin): collections e testes da API Seller".
  ['mirakl-97486', 97486, 'Mirakl (KaBuM!, Carrefour, Leroy Merlin)'],
];

/** As 16 integrações. `hoje` = data de entrada na fase das que não têm data própria. */
function buildSeed(hoje = hojeISO()) {
  const migrado = `${hoje} · Estado migrado para o ESTADO.md (seed inicial).`;
  const base = (id, redmine, plataforma, tipo, fase, bola, extra = {}) => ({
    id,
    data: {
      id,
      redmine,
      plataforma,
      tipo,
      fase,
      entrou_na_fase_em: extra.entrou ?? hoje,
      bola_com: bola,
      ...(extra.data || {}),
    },
    diario: extra.diario ?? [migrado],
    notas:
      extra.notas ?? 'Texto livre. Nada de credenciais (ficam em `.local/`). CPF sempre mascarado.',
  });

  const list = [
    base('zedelivery-97477', 97477, 'Zé Delivery', 'food', 'acesso', 'parceiro', {
      entrou: '2026-11-24',
      data: {
        api: 'Seller Public API',
        aguardando: 'Zé — aprovação comercial (chamado 6286587)',
        cobrar_em: '2026-12-01',
        proximo_passo: 'Com credencial: rodar ROTEIRO-V2.md (sonda -> build v2 -> newman)',
        contatos: [{ nome: 'Portal do Parceiro Zé', canal: 'chamado 6286587', papel: 'acesso' }],
        matriz: {
          auth: 'OAuth2 client_credentials',
          pedidos: 'polling (webhook depois)',
          catalogo: '?',
          nota_fiscal: '?',
          logistica: 'entrega do parceiro',
          sandbox: 'não (só com aprovação)',
        },
        entregas: [{ versao: 'v1', data: '2026-11-23', onde: 'nota na #97477' }],
      },
      diario: [
        '2026-11-24 · Pedido de acesso pelo Portal do Parceiro (chamado 6286586, e-mail errado; corrigido no 6286587).',
        '2026-11-23 · v1 (só documentação, validada em mock) postada como marco na #97477.',
      ],
    }),
    base('keeta-97476', 97476, 'Keeta (Open Delivery)', 'food', 'acesso', 'parceiro', {
      data: {
        aguardando: 'Keeta — NDA no jurídico (Matheus Leite)',
        cobrar_em: '2026-12-02',
        contatos: [{ nome: 'Matheus Leite', canal: 'jurídico', papel: 'NDA' }],
      },
      diario: [migrado, `${hoje} · Dados do NDA e CPF ficam só em .local/, nunca neste arquivo.`],
    }),
    base('rappi-97466', 97466, 'Rappi', 'food', 'acesso', 'parceiro', {
      data: {
        aguardando: 'Rappi — resposta de integraciones_rest',
        cobrar_em: '2026-12-01',
      },
    }),
    base('99food-97429', 97429, '99Food', 'food', 'sandbox', 'parceiro', {
      data: {
        aguardando: 'Suporte 99Food (carga travada) + Robson (webhook)',
        cobrar_em: '2026-12-01',
      },
      diario: [
        `${hoje} · Bloqueio 2: webhook depende da branch do Robson.`,
        `${hoje} · Bloqueio 1: suporte da 99Food (carga travada).`,
        migrado,
      ],
    }),
    // Assunto confirmado no Redmine em 27/11/2026: "Integração b2click x Open Delivery
    // (Abrasel): collections e testes do padrão" (relacionada à Keeta, #97476).
    base('opendelivery-97475', 97475, 'Open Delivery (Abrasel)', 'food', 'fila', 'eu', {
      data: { api: 'Open Delivery v1.7.1' },
      diario: [
        migrado,
        `${hoje} · Relacionada à Keeta (#97476): a Keeta usa uma variação do padrão.`,
      ],
    }),
    ...MARKETPLACES.map(([id, redmine, nome]) =>
      base(id, redmine, nome, 'marketplace', 'fila', 'eu'),
    ),
  ];
  return list;
}

/** Texto completo do arquivo: front-matter YAML + Diário + Notas. */
function renderEstado(entry) {
  const head = yaml.dump(entry.data, YAML_OPTS);
  const diario = entry.diario.map((l) => `- ${l}`).join('\n');
  return `---\n${head}---\n\n## Diário\n${diario}\n\n## Notas\n${entry.notas}\n`;
}

function parseArgs(argv) {
  const out = { raiz: RAIZ_PADRAO, dryRun: false, force: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dry-run') out.dryRun = true;
    else if (argv[i] === '--force') out.force = true;
    else if (argv[i] === '--raiz') out.raiz = argv[++i];
  }
  return out;
}

function main() {
  const { raiz, dryRun, force } = parseArgs(process.argv.slice(2));
  if (!raiz || !path.isAbsolute(raiz)) throw new Error('--raiz deve ser um caminho absoluto');
  if (!fs.existsSync(raiz)) throw new Error(`Raiz não existe: ${raiz}`);
  const entries = buildSeed();
  let criados = 0;
  let pulados = 0;
  for (const e of entries) {
    const dir = path.join(raiz, e.id);
    const file = path.join(dir, 'ESTADO.md');
    const existe = fs.existsSync(file);
    const pasta = fs.existsSync(dir) ? 'pasta existente' : 'pasta nova';
    if (existe && !force) {
      console.log(`= ${e.id}: ESTADO.md já existe, mantido`);
      pulados++;
      continue;
    }
    console.log(
      `${dryRun ? '[dry-run] ' : ''}+ ${e.id} (${pasta}) -> ${e.data.fase}/${e.data.bola_com}`,
    );
    if (!dryRun) {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(`${file}.tmp`, renderEstado(e), 'utf8');
      fs.renameSync(`${file}.tmp`, file);
    }
    criados++;
  }
  console.log(`\n${dryRun ? 'Faria' : 'Gravou'} ${criados}, manteve ${pulados} (raiz: ${raiz})`);
}

if (require.main === module) main();

module.exports = { buildSeed, renderEstado, RAIZ_PADRAO };
