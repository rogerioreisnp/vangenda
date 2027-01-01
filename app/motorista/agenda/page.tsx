'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { repasseDoSegundo } from '@/lib/segundo-motorista'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { agoraNominal, dataHoraParaMostrar, diaLocal } from '@/lib/data-hora'
import { trajeto } from '@/lib/tipo-servico'
import { quemViaja } from '@/lib/quem-viaja'

type Corrida = {
  id: string
  origem: string | null
  destino: string | null
  data_hora: string
  data_hora_termino: string | null
  cliente_nome: string | null
  passageiro1_nome: string | null
  nome_servico: string | null
  carga_descricao: string | null
  veiculo_atribuido: string | null
  status: string
  tipo_servico: string | null
  // Repasse ao motorista (parceiro/agregado) — selo no card. Só aparece
  // quando ha repasse configurado (2026-09-24).
  valor_repasse_motorista: number | null
  repasse_status: 'a_pagar' | 'pago' | null
}

const STATUS_META: Record<string, { bg: string; text: string; label: string }> = {
  pendente:      { bg: '#FEF3C7', text: '#92400E', label: 'Pendente' },
  confirmada:    { bg: '#EFF6FF', text: '#1D4ED8', label: 'Confirmada' },
  em_andamento:  { bg: '#E1F5EE', text: '#0F6E56', label: 'Em andamento' },
  concluida:     { bg: '#F3F4F6', text: '#6B7280', label: 'Concluída' },
  cancelada:     { bg: '#FCEBEB', text: '#A32D2D', label: 'Cancelada' },
}

const TIPO_META: Record<string, { bg: string; text: string; label: string }> = {
  transfer:  { bg: '#FEE2E2', text: '#991B1B', label: 'Transfer' },
  viagem:    { bg: '#E0F2FE', text: '#075985', label: 'Viagem' },
  disposicao:{ bg: '#FEF3C7', text: '#854F0B', label: 'Disposição' },
  turismo:   { bg: '#DBEAFE', text: '#1E40AF', label: 'Turismo' },
  diaria:    { bg: '#FFEDD5', text: '#9A3412', label: 'Diária' },
  city_tour: { bg: '#F0FDF4', text: '#166534', label: 'City Tour' },
  fretamento:{ bg: '#F3E8FF', text: '#6B21A8', label: 'Fretamento' },
  excursao:  { bg: '#FFF7ED', text: '#7C2D12', label: 'Excursão' },
}

type Filtro = 'proximas' | 'hoje' | 'em_andamento' | 'concluidas' | 'data' | 'todas'

export default function MotoristaAgenda() {
  const [corridas, setCorridas] = useState<Corrida[]>([])
  const [loading, setLoading] = useState(true)
  const [filtro, setFiltro] = useState<Filtro>('proximas')
  // Data específica quando filtro === 'data'. Motorista escolhe pra ver
  // corridas de um dia específico (hoje, amanhã, próxima semana...).
  const [dataSelecionada, setDataSelecionada] = useState<string>(
    diaLocal()
  )

  useEffect(() => { carregar() }, [])

  async function carregar() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data: motEmp } = await supabase
      .from('motoristas_empresa')
      .select('id')
      .eq('user_id', user.id)
      .maybeSingle()
    if (!motEmp) { setLoading(false); return }

    // Principal ou 2º motorista. O 2º vê o repasse dele, nunca o do colega.
    const meus = `motorista_id.eq.${motEmp.id},motorista2_id.eq.${motEmp.id}`
    const comMeuRepasse = <T extends { motorista_id: string | null } & Parameters<typeof repasseDoSegundo>[0]>(l: T[] | null) =>
      (l || []).map(c => c.motorista_id === motEmp.id ? c : { ...c, ...repasseDoSegundo(c) })
    const cols = 'id, origem, destino, data_hora, data_hora_termino, cliente_nome, passageiro1_nome, nome_servico, carga_descricao, veiculo_atribuido, status, tipo_servico, valor_repasse_motorista, repasse_status, motorista_id, motorista2_id, valor_repasse_motorista2, repasse2_status, repasse2_data_pago, repasse2_forma_pagamento'
    const agoraISO = agoraNominal()

    // 3 blocos ordenados: em_andamento no topo, futuras asc, passadas desc
    const [{ data: emAnd }, { data: futuras }, { data: passadas }] = await Promise.all([
      supabase.from('corridas_empresa').select(cols)
        .or(meus)
        .eq('status', 'em_andamento')
        .order('data_hora', { ascending: true })
        .limit(50),
      supabase.from('corridas_empresa').select(cols)
        .or(meus)
        .neq('status', 'em_andamento')
        .gte('data_hora', agoraISO)
        .order('data_hora', { ascending: true })
        .limit(150),
      supabase.from('corridas_empresa').select(cols)
        .or(meus)
        .neq('status', 'em_andamento')
        .lt('data_hora', agoraISO)
        .order('data_hora', { ascending: false })
        .limit(100),
    ])

    setCorridas(comMeuRepasse([...(emAnd || []), ...(futuras || []), ...(passadas || [])]) as Corrida[])
    setLoading(false)
  }

  const hojeStr = format(new Date(), 'yyyy-MM-dd')
  const agoraISO = agoraNominal()

  const filtradas = corridas.filter(c => {
    if (filtro === 'todas') return true
    if (filtro === 'em_andamento') return c.status === 'em_andamento'
    if (filtro === 'concluidas') return c.status === 'concluida'
    if (filtro === 'hoje') return c.data_hora.slice(0, 10) === hojeStr
    if (filtro === 'data') return c.data_hora.slice(0, 10) === dataSelecionada
    if (filtro === 'proximas') return c.data_hora >= agoraISO && c.status !== 'concluida' && c.status !== 'cancelada'
    return true
  })

  const filtros: { id: Filtro; label: string }[] = [
    { id: 'proximas',     label: 'Próximas' },
    { id: 'hoje',         label: 'Hoje' },
    { id: 'data',         label: '📅 Por dia' },
    { id: 'em_andamento', label: 'Em andamento' },
    { id: 'concluidas',   label: 'Concluídas' },
    { id: 'todas',        label: 'Todas' },
  ]

  // Calendario compacto: 3 dias passados + hoje + 6 dias a frente. Antes so
  // ia pra frente, e o motorista nao achava a corrida de ontem (Julimar
  // 2026-11-24). Numero fixo pra caber na barra sem rolar muito.
  const proximosDias = Array.from({ length: 10 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() + (i - 3))
    const iso = diaLocal(d)
    const qtd = corridas.filter(c => c.data_hora.slice(0, 10) === iso && c.status !== 'cancelada').length
    return { iso, dia: d.getDate(), rotulo: format(d, 'EEE', { locale: ptBR }), qtd, offset: i - 3 }
  })

  return (
    <div>
      <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-4">
        <p style={{ color: '#9FE1CB' }} className="text-xs">Agenda</p>
        <p style={{ color: '#E1F5EE' }} className="text-lg font-bold">Seus atendimentos</p>
      </div>

      {/* Mini-calendário: 3 dias passados + hoje + 6 a frente */}
      <div className="px-4 pt-3">
        <div className="flex gap-1.5 overflow-x-auto pb-2">
          {proximosDias.map((d) => {
            const ativo = filtro === 'data' && dataSelecionada === d.iso
            const eHoje = d.offset === 0
            const passado = d.offset < 0
            const rotuloDia =
              d.offset === -1 ? 'Ontem'
              : d.offset === 0 ? 'Hoje'
              : d.offset === 1 ? 'Amanhã'
              : d.rotulo.slice(0, 3)
            return (
              <button key={d.iso} type="button"
                onClick={() => { setDataSelecionada(d.iso); setFiltro('data') }}
                className="flex-shrink-0 flex flex-col items-center justify-center rounded-xl transition-all"
                style={{
                  width: '52px',
                  padding: '6px 4px',
                  background: ativo ? '#0F6E56' : eHoje ? '#E1F5EE' : '#fff',
                  color: ativo ? '#fff' : eHoje ? '#0F6E56' : passado ? '#6B7280' : '#333',
                  border: `1px solid ${ativo ? '#0F6E56' : eHoje ? '#9FE1CB' : '#e5e7eb'}`,
                  opacity: ativo ? 1 : passado ? 0.75 : 1,
                }}>
                <span className="text-[9px] font-semibold uppercase leading-tight">{rotuloDia}</span>
                <span className="text-lg font-bold leading-tight">{d.dia}</span>
                {d.qtd > 0 && (
                  <span className="text-[9px] font-semibold leading-tight"
                    style={{ color: ativo ? '#E1F5EE' : '#0F6E56' }}>
                    {d.qtd} atendimento{d.qtd !== 1 ? 's' : ''}
                  </span>
                )}
                {d.qtd === 0 && (
                  <span className="text-[9px] leading-tight" style={{ color: ativo ? '#9FE1CB' : '#9ca3af' }}>livre</span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Filtros por status */}
      <div className="px-4 pt-1">
        <div className="flex gap-2 overflow-x-auto pb-2">
          {filtros.map(f => (
            <button key={f.id} type="button"
              onClick={() => setFiltro(f.id)}
              className="flex-shrink-0 text-xs font-semibold px-3 py-1.5 rounded-full transition-all"
              style={filtro === f.id
                ? { background: '#0F6E56', color: '#fff' }
                : { background: '#fff', color: '#666', border: '1px solid #e5e7eb' }}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Input de data específica — visível quando filtro 'data' está ativo,
          pra escolher dia arbitrário (não só os 7 próximos) */}
      {filtro === 'data' && (
        <div className="px-4 pt-1">
          <div className="bg-white rounded-xl p-3 border border-gray-100 flex items-center gap-2">
            <span className="text-xs text-gray-500">Ver dia:</span>
            <input type="date" value={dataSelecionada}
              onChange={e => setDataSelecionada(e.target.value)}
              className="flex-1 text-sm text-gray-700 outline-none border border-gray-200 rounded-lg px-2 py-1.5" />
          </div>
          <p className="text-xs text-gray-500 mt-1.5 capitalize">
            {format(new Date(dataSelecionada + 'T00:00:00'), "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
          </p>
        </div>
      )}

      <div className="px-4 py-3 flex flex-col gap-2">
        {loading && (
          <p className="text-xs text-gray-400 text-center py-6">Carregando atendimentos...</p>
        )}

        {!loading && filtradas.length === 0 && (
          <div className="bg-white rounded-2xl p-6 border border-gray-100 text-center">
            <p className="text-3xl mb-2">📋</p>
            <p className="text-sm font-bold text-gray-800">Nenhum atendimento neste filtro</p>
            <p className="text-xs text-gray-500 mt-1">
              {filtro === 'proximas' ? 'Você não tem atendimentos agendados pra frente.' : 'Sem resultados aqui.'}
            </p>
          </div>
        )}

        {filtradas.map(c => (
          <CorridaCard key={c.id} c={c} />
        ))}
      </div>
    </div>
  )
}

function CorridaCard({ c }: { c: Corrida }) {
  const st = STATUS_META[c.status] ?? { bg: '#F3F4F6', text: '#6B7280', label: c.status }
  const tp = c.tipo_servico ? TIPO_META[c.tipo_servico] : null
  const data = dataHoraParaMostrar(c.data_hora)
  const dataFmt = format(data, "dd 'de' MMM · HH:mm", { locale: ptBR })

  return (
    <Link href={`/motorista/corrida/${c.id}`}
      className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-1.5 active:opacity-75"
      style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.06)' }}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex gap-1.5 flex-wrap flex-1">
          {tp && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
              style={{ background: tp.bg, color: tp.text }}>
              {tp.label}
            </span>
          )}
          {/* Selo do repasse — só se o gestor configurou valor de repasse
              (motorista parceiro/agregado). Cor muda com o status. */}
          {c.valor_repasse_motorista != null && Number(c.valor_repasse_motorista) > 0 && (
            c.repasse_status === 'pago' ? (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                style={{ background: '#F0FDF4', color: '#166534' }}>
                ✓ Repasse recebido
              </span>
            ) : (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                style={{ background: '#FEF3C7', color: '#92400E' }}>
                🕐 Repasse a receber
              </span>
            )
          )}
        </div>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0"
          style={{ background: st.bg, color: st.text }}>
          {st.label}
        </span>
      </div>
      {c.nome_servico && <p className="text-sm font-bold break-words" style={{ color: '#0F6E56' }}>{c.nome_servico}</p>}
      <p className="text-sm font-bold text-gray-800 leading-snug">
        {trajeto(c.origem, c.destino)}
      </p>
      <p className="text-xs text-gray-500">🕐 {dataFmt}</p>
      <p className="text-xs text-gray-500">{quemViaja(c)}</p>
      {c.data_hora_termino && (
        <p className="text-[10px] text-gray-400">
          Término previsto: {format(dataHoraParaMostrar(c.data_hora_termino), 'HH:mm', { locale: ptBR })}
        </p>
      )}
    </Link>
  )
}
