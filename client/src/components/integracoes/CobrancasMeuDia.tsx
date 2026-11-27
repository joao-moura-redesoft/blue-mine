import { useNavigate } from 'react-router-dom';
import { Plug } from 'lucide-react';
import { useIntegracoes } from '../../api/integracoes';
import { CobrancasList } from './CobrancasList';

/** Bloco "Cobranças de integrações" do Meu Dia: só Vencidas + Hoje, com as mesmas ações da tela. */
export function CobrancasMeuDia() {
  const { data } = useIntegracoes();
  const navigate = useNavigate();
  const due = (data?.itens ?? []).filter(
    (i) => i.calc.cobranca === 'vencida' || i.calc.cobranca === 'hoje',
  );
  if (!due.length) return null;
  return (
    <section
      aria-label="Cobranças de integrações"
      className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-3"
    >
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100 mb-2">
        <Plug size={14} className="text-amber-500" /> Cobranças de integrações
      </h3>
      <CobrancasList
        itens={due}
        faixas={['vencida', 'hoje']}
        onOpen={(i) => navigate(`/integracoes?abrir=${i.id}`)}
      />
    </section>
  );
}
