import React, { useState } from 'react';
import { X, Calculator, TrendingUp, DollarSign, Info } from 'lucide-react';

interface RpmCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RpmCalculatorModal: React.FC<RpmCalculatorModalProps> = ({ isOpen, onClose }) => {
  const [pageviews, setPageviews] = useState<number>(50000);
  const [customRpm, setCustomRpm] = useState<number>(3.5);

  if (!isOpen) return null;

  const calculateRevenue = (pv: number, rpm: number) => {
    return ((pv / 1000) * rpm).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    });
  };

  const currentRevenue = calculateRevenue(pageviews, customRpm);

  const scenarioTable = [
    { pv: 10000, rpm2: 20, rpm5: 50, rpm10: 100 },
    { pv: 50000, rpm2: 100, rpm5: 250, rpm10: 500 },
    { pv: 100000, rpm2: 200, rpm5: 500, rpm10: 1000 },
    { pv: 500000, rpm2: 1000, rpm5: 2500, rpm10: 5000 },
    { pv: 1000000, rpm2: 2000, rpm5: 5000, rpm10: 10000 },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl text-slate-100 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
              <Calculator className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                Simulador de Receita & RPM (Seção 8 do Documento)
              </h3>
              <p className="text-xs text-slate-400">
                Modelo matemático: Receita = (Pageviews / 1.000) × RPM
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Sliders and Live Result */}
        <div className="py-5 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Pageviews slider */}
            <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Visualizações Mensais</span>
                <span className="font-mono text-white font-bold tabular-nums">
                  {pageviews.toLocaleString('pt-BR')} PVs
                </span>
              </div>
              <input
                type="range"
                min="5000"
                max="1000000"
                step="5000"
                value={pageviews}
                onChange={(e) => setPageviews(parseInt(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>5k</span>
                <span>250k</span>
                <span>500k</span>
                <span>1M+</span>
              </div>
            </div>

            {/* RPM Slider */}
            <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">RPM Estimado</span>
                <span className="font-mono text-emerald-400 font-bold tabular-nums">
                  R$ {customRpm.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min="0.5"
                max="15"
                step="0.5"
                value={customRpm}
                onChange={(e) => setCustomRpm(parseFloat(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>R$ 0,50 (Geral)</span>
                <span>R$ 3,50 (Dev BR)</span>
                <span>R$ 15,00 (Nicho Pro)</span>
              </div>
            </div>
          </div>

          {/* Big Result Box */}
          <div className="p-5 rounded-xl bg-emerald-950/30 border border-emerald-500/30 flex items-center justify-between">
            <div>
              <span className="text-xs uppercase font-semibold tracking-wider text-emerald-400">
                Receita Estimada / Mês
              </span>
              <div className="text-3xl font-extrabold text-white font-mono mt-1 tabular-nums">
                {currentRevenue}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                Calculado com {pageviews.toLocaleString('pt-BR')} visualizações a um RPM de R$ {customRpm.toFixed(2)}
              </div>
            </div>
            <TrendingUp className="h-10 w-10 text-emerald-400/60" />
          </div>

          {/* Reference Table from Document */}
          <div>
            <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
              Cenários de Referência do Planejamento
            </h4>
            <div className="overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">Visualizações Mensais</th>
                    <th className="py-2.5 px-3 text-right">RPM R$ 2,00</th>
                    <th className="py-2.5 px-3 text-right">RPM R$ 5,00</th>
                    <th className="py-2.5 px-3 text-right">RPM R$ 10,00</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {scenarioTable.map((row) => (
                    <tr
                      key={row.pv}
                      className={
                        Math.abs(pageviews - row.pv) < 15000
                          ? 'bg-emerald-950/30 text-emerald-300 font-semibold'
                          : 'text-slate-300'
                      }
                    >
                      <td className="py-2 px-3">{row.pv.toLocaleString('pt-BR')}</td>
                      <td className="py-2 px-3 text-right">R$ {row.rpm2.toLocaleString('pt-BR')},00</td>
                      <td className="py-2 px-3 text-right">R$ {row.rpm5.toLocaleString('pt-BR')},00</td>
                      <td className="py-2 px-3 text-right">R$ {row.rpm10.toLocaleString('pt-BR')},00</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Strategic Note */}
          <div className="p-3.5 rounded-lg bg-slate-950/80 border border-slate-800/80 flex items-start gap-2.5 text-xs text-slate-400">
            <Info className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              O público de desenvolvedores utiliza bloqueadores de anúncios com mais frequência que o público geral. Por isso, a monetização do ToolDev combina ferramentas de atração orgânica (SEO) com opções futuras como links afiliados de infraestrutura e pacote de produtividade local.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-800 pt-4 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
          >
            Fechar Simulador
          </button>
        </div>
      </div>
    </div>
  );
};
