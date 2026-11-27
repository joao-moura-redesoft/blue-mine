import {
  FASES_ATIVAS,
  FASE_LABEL,
  type Fase,
  type Bola,
  type Integracao,
  type IntegracoesConfig,
} from '../api/integracoes';
import { fmtDM, somaDias } from '../components/integracoes/ui';

// Regras de tela da Central de Integrações. A regra "de verdade" (score, faixa de
// cobrança, dias na fase) vem calculada do servidor em `item.calc`; aqui só o que
// depende da ação em andamento (mover, puxar) e o texto do Resumo semanal.

export const isAtiva = (f: Fase | null): boolean => !!f && FASES_ATIVAS.includes(f);

/** Fase ativa com a bola comigo: é o que consome o limite. */
export const contaNoLimite = (i: Pick<Integracao, 'fase' | 'bola_com'>): boolean =>
  isAtiva(i.fase) && i.bola_com === 'eu';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export interface PlanoMovimento {
  /** Mover para esta fase estoura o limite de ativas comigo. */
  estoura: boolean;
  /** Na nova situação a cobrança exige uma data e o arquivo não tem. */
  precisaData: boolean;
  /** Está indo para "estacionada": vale registrar o motivo no Diário. */
  pedeMotivo: boolean;
}

export function planejarMovimento(
  itens: Integracao[],
  item: Integracao,
  novaFase: Fase,
  limite: number,
  // A situação depois da mudança, quando ela não é só de fase (painel do card).
  depois: { bola_com?: Bola | null; cobrar_em?: string | null } = {},
): PlanoMovimento {
  const bola = depois.bola_com ?? item.bola_com;
  const data = depois.cobrar_em !== undefined ? depois.cobrar_em : item.cobrar_em;
  const comigoAntes = contaNoLimite(item);
  const comigoDepois = isAtiva(novaFase) && bola === 'eu';
  const outras = itens.filter((i) => i.id !== item.id && contaNoLimite(i)).length;
  return {
    estoura: comigoDepois && !comigoAntes && outras + 1 > limite,
    precisaData: isAtiva(novaFase) && bola !== 'eu' && !ISO.test(data ?? ''),
    pedeMotivo: novaFase === 'estacionada' && item.fase !== 'estacionada',
  };
}

// ── Faixa "precisa de você" ─────────────────────────────────────────────────

export type NivelAtencao = 'critico' | 'aviso' | 'info';
export interface ItemAtencao {
  id: string;
  nivel: NivelAtencao;
  texto: string;
}

const diasEntre = (a: string, b: string) => Math.round((toUTC(b) - toUTC(a)) / 86_400_000);

/** Dias de atraso da cobrança (0 = hoje, negativo = ainda não venceu). */
export function diasDeAtraso(cobrarEm: string | null | undefined, hoje: string): number | null {
  return cobrarEm && ISO.test(cobrarEm) ? diasEntre(cobrarEm, hoje) : null;
}

const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;

/** O que precisa de ação, do mais grave ao menos: é a "gestão por exceção" do plano. */
export function calcularAtencao(itens: Integracao[], limite: number, hoje: string): ItemAtencao[] {
  const out: ItemAtencao[] = [];
  for (const i of itens) {
    if (i.erro) {
      out.push({ id: i.id, nivel: 'critico', texto: `${i.plataforma}: arquivo com erro` });
      continue;
    }
    const faixa = i.calc.cobranca;
    if (faixa === 'vencida') {
      const d = diasDeAtraso(i.cobrar_em, hoje) ?? 0;
      out.push({
        id: i.id,
        nivel: 'critico',
        texto: `${i.plataforma}: cobrança vencida há ${plural(d, 'dia', 'dias')}`,
      });
    } else if (faixa === 'sem_data') {
      out.push({ id: i.id, nivel: 'critico', texto: `${i.plataforma}: sem data de cobrança` });
    } else if (faixa === 'hoje') {
      out.push({ id: i.id, nivel: 'aviso', texto: `${i.plataforma}: cobrar hoje` });
    }
    if (i.calc.alertaDias > 0 && i.calc.ativa) {
      out.push({
        id: i.id,
        nivel: i.calc.alertaDias === 2 ? 'critico' : 'aviso',
        texto: `${i.plataforma}: ${i.calc.diasNaFase} dias na fase`,
      });
    }
    if (i.divergencia) {
      out.push({ id: i.id, nivel: 'aviso', texto: `${i.plataforma}: ${i.divergencia}` });
    }
    if (contaNoLimite(i)) {
      out.push({ id: i.id, nivel: 'info', texto: `${i.plataforma}: bola com você` });
    }
  }
  const comigo = itens.filter(contaNoLimite).length;
  if (comigo > limite) {
    out.unshift({
      id: '',
      nivel: 'critico',
      texto: `Limite de ativas estourado: ${comigo} de ${limite}`,
    });
  }
  const peso = { critico: 0, aviso: 1, info: 2 } as const;
  return out.sort((a, b) => peso[a.nivel] - peso[b.nivel]);
}

/** Fila: maior score primeiro; sem score vai para o fim, por nome. */
export function ordenarFila(itens: Integracao[]): Integracao[] {
  return [...itens].sort(
    (a, b) =>
      (b.calc.score ?? -1) - (a.calc.score ?? -1) || a.plataforma.localeCompare(b.plataforma),
  );
}

// ── Resumo semanal (determinístico, sem IA) ─────────────────────────────────

const toUTC = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

/** Segunda-feira da semana que contém `iso`. */
export function inicioDaSemana(iso: string): string {
  const dow = new Date(toUTC(iso)).getUTCDay(); // 0 = domingo
  return somaDias(iso, -((dow + 6) % 7));
}

const noIntervalo = (d: string | undefined | null, ini: string, fim: string) =>
  !!d && ISO.test(d) && toUTC(d) >= toUTC(ini) && toUTC(d) <= toUTC(fim);

export function gerarResumo(
  itens: Integracao[],
  segunda: string,
  config: Pick<IntegracoesConfig, 'diasAlerta'>,
): string {
  const domingo = somaDias(segunda, 6);
  const proxIni = somaDias(segunda, 7);
  const proxFim = somaDias(segunda, 13);
  const ok = itens.filter((i) => !i.erro);
  const out: string[] = [`## Integrações — semana de ${fmtDM(segunda)} a ${fmtDM(domingo)}`, ''];

  const avancos: string[] = [];
  for (const i of ok) {
    for (const l of i.diario) {
      const m = /^fase:\s*(\w+)\s*->\s*(\w+)$/.exec(l.texto);
      if (m && noIntervalo(l.data, segunda, domingo)) {
        const nome = (f: string) => FASE_LABEL[f as Fase] ?? f;
        avancos.push(`- ${fmtDM(l.data)} · **${i.plataforma}**: ${nome(m[1])} → ${nome(m[2])}`);
      }
    }
  }
  out.push('### Avançaram de fase', ...(avancos.length ? avancos.sort() : ['- Nenhuma.']), '');

  const entregas: string[] = [];
  for (const i of ok) {
    for (const e of i.entregas ?? []) {
      if (noIntervalo(e.data, segunda, domingo)) {
        entregas.push(
          `- ${fmtDM(e.data)} · **${i.plataforma}** ${e.versao ?? ''}${e.onde ? ` (${e.onde})` : ''}`.replace(
            /\s+\)/,
            ')',
          ),
        );
      }
    }
  }
  out.push('### Entregas', ...(entregas.length ? entregas.sort() : ['- Nenhuma.']), '');

  const paradas = ok
    .filter(
      (i) => i.calc.ativa && (i.calc.diasNaFase ?? 0) > config.diasAlerta[0] && i.bola_com !== 'eu',
    )
    .sort((a, b) => (b.calc.diasNaFase ?? 0) - (a.calc.diasNaFase ?? 0))
    .map(
      (i) =>
        `- **${i.plataforma}** (${FASE_LABEL[i.fase as Fase]}, ${i.calc.diasNaFase} dias): com ${i.bola_com}${i.aguardando ? ` — ${i.aguardando}` : ''}`,
    );
  out.push('### Paradas e com quem', ...(paradas.length ? paradas : ['- Nenhuma.']), '');

  const cobrancas = ok
    .filter((i) => i.calc.cobranca && noIntervalo(i.cobrar_em, proxIni, proxFim))
    .sort((a, b) => (a.cobrar_em ?? '').localeCompare(b.cobrar_em ?? ''))
    .map((i) => `- ${fmtDM(i.cobrar_em)} · **${i.plataforma}** — ${i.aguardando ?? i.bola_com}`);
  const vencidas = ok
    .filter((i) => i.calc.cobranca === 'vencida' || i.calc.cobranca === 'sem_data')
    .map(
      (i) =>
        `- ⚠ **${i.plataforma}**: cobrança ${i.cobrar_em ? `vencida desde ${fmtDM(i.cobrar_em)}` : 'sem data'}`,
    );
  out.push(
    `### Cobranças da próxima semana (${fmtDM(proxIni)} a ${fmtDM(proxFim)})`,
    ...(cobrancas.length || vencidas.length ? [...vencidas, ...cobrancas] : ['- Nenhuma.']),
    '',
  );

  return out.join('\n').trimEnd() + '\n';
}
