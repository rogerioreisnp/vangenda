'use client'
import CampoValor from '@/components/CampoValor'
import { reais } from '@/lib/pagamento-corrida'
import { ehVanCargo } from '@/lib/tipo-veiculo'
import { VEICULO_EXTRA_VAZIO, valoresDoExtra, type VeiculoExtra } from '@/lib/veiculos-servico'

type Motorista = { id: string; nome: string; percentual_repasse: number | null; modo_repasse: 'percentual' | 'valor_fixo' | null }

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0"><span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>{children}</label>
}

/** "+ Adicionar veículo": cada cartão vira um atendimento próprio, ligado aos outros. */
export default function VeiculosExtras({ itens, onChange, motoristas, veiculosPara, temVolta, valorUnico, porTempo, totalPrimeiro }: {
  itens: VeiculoExtra[]; onChange: (i: VeiculoExtra[]) => void
  motoristas: Motorista[]; veiculosPara: (motoristaId: string, atual: string) => string[]
  temVolta: boolean; valorUnico: boolean; porTempo: boolean; totalPrimeiro: number
}) {
  const mudar = (idx: number, p: Partial<VeiculoExtra>) => onChange(itens.map((e, i) => i === idx ? { ...e, ...p } : e))
  const total = totalPrimeiro + itens.reduce((s, e) => s + valoresDoExtra(e, temVolta, valorUnico).reduce((a, b) => a + b, 0), 0)

  return (
    <div className="bg-white rounded-2xl p-4 border flex flex-col gap-3" style={{ borderColor: '#9FE1CB' }}>
      <div>
        <p className="text-sm font-semibold text-gray-800">🚐 Mais veículos neste serviço</p>
        <p className="text-xs text-gray-600 mt-0.5">
          O que você preencheu acima é o veículo 1. Aqui entram os outros, cada um com seu motorista e preço.
        </p>
      </div>
      {itens.map((e, i) => {
        const carga = ehVanCargo(e.veiculo || (e.motorista_id ? veiculosPara(e.motorista_id, '')[0] : ''))
        const doMotorista = motoristas.find(m => m.id === e.motorista_id)
        const pct = doMotorista && doMotorista.modo_repasse !== 'valor_fixo' ? doMotorista.percentual_repasse : null
        const sugestao = pct ? valoresDoExtra(e, temVolta, valorUnico).map(v => reais(v * pct / 100)) : null
        return (
          <div key={i} className="rounded-xl border border-gray-200 p-3 flex flex-col gap-3" style={{ background: '#F9FAFB' }}>
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-gray-800">Veículo {i + 2}</p>
              <button type="button" onClick={() => onChange(itens.filter((_, x) => x !== i))}
                className="text-sm font-semibold px-2 py-1" style={{ color: '#A32D2D' }}>Tirar</button>
            </div>
            <Campo label="Motorista">
              <select value={e.motorista_id} onChange={ev => mudar(i, { motorista_id: ev.target.value })} className="campo-input">
                <option value="">A definir</option>
                {motoristas.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
              </select>
            </Campo>
            <Campo label="Veículo">
              <select value={e.veiculo} onChange={ev => mudar(i, { veiculo: ev.target.value })} className="campo-input">
                <option value="">{e.motorista_id ? 'Carro do motorista, se tiver' : 'A definir'}</option>
                {veiculosPara(e.motorista_id, e.veiculo).map(v => <option key={v} value={v}>{v}</option>)}
              </select>
            </Campo>
            <div className={temVolta && !valorUnico ? 'grid grid-cols-2 gap-2' : ''}>
              <Campo label={valorUnico ? 'Preço, ida e volta (R$) *' : temVolta ? 'Preço da ida (R$) *' : 'Preço (R$) *'}>
                <CampoValor value={e.preco} onChange={v => mudar(i, { preco: v })} />
              </Campo>
              {temVolta && !valorUnico && (
                <Campo label="Preço da volta (R$)">
                  <CampoValor value={e.preco_volta} placeholder="Igual à ida" onChange={v => mudar(i, { preco_volta: v })} />
                </Campo>
              )}
            </div>
            {e.motorista_id && (
              <div>
                <div className={temVolta ? 'grid grid-cols-2 gap-2' : ''}>
                  <Campo label={temVolta ? 'Repasse da ida (R$)' : 'Repasse ao motorista (R$)'}>
                    <CampoValor value={e.repasse} placeholder="Opcional" onChange={v => mudar(i, { repasse: v })} />
                  </Campo>
                  {temVolta && (
                    <Campo label="Repasse da volta (R$)">
                      <CampoValor value={e.repasse_volta} placeholder="Igual à ida" onChange={v => mudar(i, { repasse_volta: v })} />
                    </Campo>
                  )}
                </div>
                {sugestao && !e.repasse.trim() && (
                  <p className="text-xs text-gray-600 mt-1">Em branco, vale o combinado de {pct}%: {sugestao.filter((_, x) => !(valorUnico && x === 1)).join(' e ')}.</p>
                )}
              </div>
            )}
            {carga || e.carga ? (
              <Campo label="📦 O que vai ser levado">
                <textarea value={e.carga} rows={2} maxLength={500} placeholder="Ex: som, instrumentos e malas"
                  onChange={ev => mudar(i, { carga: ev.target.value })} className="campo-input" />
              </Campo>
            ) : null}
            {(!carga || e.passageiro_nome || e.passageiro_telefone) && (
              <>
                <Campo label="Passageiro principal (opcional)">
                  <input value={e.passageiro_nome} onChange={ev => mudar(i, { passageiro_nome: ev.target.value })}
                    placeholder="Nome" className="campo-input" />
                </Campo>
                <Campo label="Telefone do passageiro">
                  <input value={e.passageiro_telefone} type="tel" onChange={ev => mudar(i, { passageiro_telefone: ev.target.value })}
                    placeholder="(11) 99999-9999" className="campo-input" />
                </Campo>
              </>
            )}
            <details open={!!(e.horario || e.horario_volta || e.origem || e.destino)}>
              <summary className="text-sm font-semibold cursor-pointer py-1" style={{ color: '#0F6E56' }}>Horário ou local diferente</summary>
              <div className="flex flex-col gap-3 mt-2">
                <p className="text-xs text-gray-600">Em branco, fica igual ao veículo 1.</p>
                <div className={temVolta ? 'grid grid-cols-2 gap-2' : ''}>
                  <Campo label={temVolta ? 'Horário da ida' : 'Horário de saída'}>
                    <input type="time" value={e.horario} onChange={ev => mudar(i, { horario: ev.target.value })} className="campo-input" />
                  </Campo>
                  {temVolta && (
                    <Campo label="Horário da volta">
                      <input type="time" value={e.horario_volta} onChange={ev => mudar(i, { horario_volta: ev.target.value })} className="campo-input" />
                    </Campo>
                  )}
                </div>
                <Campo label="Local de saída">
                  <input value={e.origem} onChange={ev => mudar(i, { origem: ev.target.value })} placeholder="Ex: Hotel da equipe" className="campo-input" />
                </Campo>
                {!porTempo && (
                  <Campo label="Destino">
                    <input value={e.destino} onChange={ev => mudar(i, { destino: ev.target.value })} placeholder="Igual ao veículo 1" className="campo-input" />
                  </Campo>
                )}
              </div>
            </details>
          </div>
        )
      })}
      <button type="button" onClick={() => onChange([...itens, { ...VEICULO_EXTRA_VAZIO }])}
        className="w-full py-3 rounded-xl text-sm font-semibold border border-dashed" style={{ color: '#0F6E56', borderColor: '#9FE1CB' }}>
        + Adicionar veículo
      </button>
      {itens.length > 0 && (
        <div className="rounded-xl px-3 py-2 flex items-center justify-between gap-2" style={{ background: '#E1F5EE' }}>
          <span className="text-xs font-medium" style={{ color: '#085041' }}>Total dos {itens.length + 1} veículos</span>
          <span className="text-sm font-bold" style={{ color: '#0F6E56' }}>{reais(total)}</span>
        </div>
      )}
    </div>
  )
}
