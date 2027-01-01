'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { repasseDoSegundo } from '@/lib/segundo-motorista'
import { agoraNominal } from '@/lib/data-hora'
import { trajeto } from '@/lib/tipo-servico'
import { quemViaja } from '@/lib/quem-viaja'
import FotoPerfil from '@/components/FotoPerfil'
import { format, addDays, subDays } from 'date-fns'
import { ptBR } from 'date-fns/locale'

type CorridaRes = {
  id: string
  origem: string | null
  destino: string | null
  data_hora: string
  cliente_nome: string | null
  passageiro1_nome: string | null
  nome_servico: string | null
  carga_descricao: string | null
  veiculo_atribuido: string | null
  status: string
  tipo_servico: string | null
  data_hora_termino: string | null
  valor_repasse_motorista: number | null
  repasse_status: 'a_pagar' | 'pago' | null
}

const TIPO_LABEL: Record<string, string> = {
  transfer: 'Transfer',
  viagem: 'Viagem',
  disposicao: 'Disposição',
  turismo: 'Turismo',
  diaria: 'Diária',
  city_tour: 'City tour',
  fretamento: 'Fretamento',
  excursao: 'Excursão',
}

export default function MotoristaHome() {
  const router = useRouter()
  // Menu do circulo de perfil: o "Sair" so existia no fim da aba Config.
  const [menuPerfil, setMenuPerfil] = useState(false)
  const [emailConta, setEmailConta] = useState('')
  const [saindo, setSaindo] = useState(false)
  const [nome, setNome] = useState('')
  const [motEmpresaId, setMotEmpresaId] = useState<string | null>(null)
  const [hoje, setHoje] = useState<CorridaRes[]>([])
  const [amanha, setAmanha] = useState<CorridaRes[]>([])
  // Atendimentos de ontem — Julimar 2026-11-24: motorista reclamou que "nao
  // da pra ver as do dia anterior". A HOME so tinha hoje/amanha, e o filtro
  // padrao da agenda era "Proximas" (nao mostra passado). Agora aparecem
  // aqui quando existem.
  const [ontem, setOntem] = useState<CorridaRes[]>([])
  const [proxima, setProxima] = useState<CorridaRes | null>(null)
  const [emAndamento, setEmAndamento] = useState<CorridaRes | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => { carregar() }, [])

  async function carregar() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setEmailConta(user.email || '')

    const { data: motEmp } = await supabase
      .from('motoristas_empresa')
      .select('id, nome')
      .eq('user_id', user.id)
      .maybeSingle()
    if (!motEmp) { setLoading(false); return }

    setMotEmpresaId(motEmp.id)
    setNome(motEmp.nome || '')

    const agora = new Date()
    const hojeStr = format(agora, 'yyyy-MM-dd')
    const amanhaStr = format(addDays(agora, 1), 'yyyy-MM-dd')
    const ontemStr = format(subDays(agora, 1), 'yyyy-MM-dd')

    // Principal ou 2º motorista. O 2º vê o repasse dele, nunca o do colega.
    const meus = `motorista_id.eq.${motEmp.id},motorista2_id.eq.${motEmp.id}`
    const comMeuRepasse = <T extends { motorista_id: string | null } & Parameters<typeof repasseDoSegundo>[0]>(l: T[] | null) =>
      (l || []).map(c => c.motorista_id === motEmp.id ? c : { ...c, ...repasseDoSegundo(c) })
    const cols = 'id, origem, destino, data_hora, cliente_nome, passageiro1_nome, nome_servico, carga_descricao, veiculo_atribuido, status, tipo_servico, data_hora_termino, valor_repasse_motorista, repasse_status, motorista_id, motorista2_id, valor_repasse_motorista2, repasse2_status, repasse2_data_pago, repasse2_forma_pagamento'

    const [{ data: dOntem }, { data: dHoje }, { data: dAmanha }, { data: dProxima }, { data: dAndamento }] = await Promise.all([
      supabase.from('corridas_empresa').select(cols)
        .or(meus)
        .gte('data_hora', `${ontemStr}T00:00:00`)
        .lte('data_hora', `${ontemStr}T23:59:59`)
        .neq('status', 'cancelada')
        .order('data_hora', { ascending: true }),
      supabase.from('corridas_empresa').select(cols)
        .or(meus)
        .gte('data_hora', `${hojeStr}T00:00:00`)
        .lte('data_hora', `${hojeStr}T23:59:59`)
        .neq('status', 'cancelada')
        .order('data_hora', { ascending: true }),
      supabase.from('corridas_empresa').select(cols)
        .or(meus)
        .gte('data_hora', `${amanhaStr}T00:00:00`)
        .lte('data_hora', `${amanhaStr}T23:59:59`)
        .neq('status', 'cancelada')
        .order('data_hora', { ascending: true }),
      supabase.from('corridas_empresa').select(cols)
        .or(meus)
        .gte('data_hora', agoraNominal(agora))
        .in('status', ['confirmada', 'pendente'])
        .order('data_hora', { ascending: true })
        .limit(1)
        .maybeSingle(),
      supabase.from('corridas_empresa').select(cols)
        .or(meus)
        .eq('status', 'em_andamento')
        .order('data_hora', { ascending: true })
        .limit(1)
        .maybeSingle(),
    ])

    setOntem((dOntem || []) as CorridaRes[])
    setHoje((dHoje || []) as CorridaRes[])
    setAmanha((dAmanha || []) as CorridaRes[])
    setProxima((dProxima as CorridaRes | null) || null)
    setEmAndamento((dAndamento as CorridaRes | null) || null)
    setLoading(false)
  }

  async function sair() {
    setSaindo(true)
    await supabase.auth.signOut({ scope: 'local' })
    router.replace('/motorista')
  }

  const horaAgora = new Date().getHours()
  const saudacao = horaAgora < 12 ? 'Bom dia' : horaAgora < 18 ? 'Boa tarde' : 'Boa noite'

  return (
    <div className="pb-4">
      <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-6">
        <div className="flex justify-between items-start gap-3">
          <div className="min-w-0">
            <p style={{ color: '#9FE1CB' }} className="text-xs">{saudacao},</p>
            <p style={{ color: '#E1F5EE' }} className="text-xl font-bold leading-tight">
              {nome ? nome.split(' ')[0] : '...'}
            </p>
            <p style={{ color: '#9FE1CB' }} className="text-xs mt-0.5 capitalize">
              {format(new Date(), "EEEE, dd 'de' MMMM", { locale: ptBR })}
            </p>
          </div>
          <div className="relative flex-shrink-0">
            <button type="button" onClick={() => setMenuPerfil(v => !v)}
              aria-label="Abrir menu do perfil" aria-expanded={menuPerfil}
              className="rounded-full block" style={{ border: '2px solid #5DCAA5', padding: 1 }}>
              <FotoPerfil nome={nome} tamanho={36} />
            </button>
            {menuPerfil && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMenuPerfil(false)} />
                <div className="absolute right-0 mt-2 z-50 w-60 bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
                  <div className="px-4 py-3 flex items-center gap-3 border-b border-gray-100">
                    <FotoPerfil nome={nome} tamanho={40} />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-gray-800 truncate">{nome}</p>
                      {emailConta && <p className="text-xs text-gray-400 truncate">{emailConta}</p>}
                    </div>
                  </div>
                  <Link href="/motorista/configuracoes"
                    className="block px-4 py-3 text-sm text-gray-700 active:bg-gray-50">
                    👤 Meu perfil e configurações
                  </Link>
                  <button type="button" onClick={sair} disabled={saindo}
                    className="w-full text-left px-4 py-3 text-sm font-semibold border-t border-gray-100 disabled:opacity-50"
                    style={{ color: '#A32D2D' }}>
                    {saindo ? 'Saindo...' : '↪ Sair da conta'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="px-4 py-4 flex flex-col gap-3">

        {emAndamento && (
          <Link href={`/motorista/corrida/${emAndamento.id}`}
            className="rounded-2xl p-4 border-2 active:opacity-75"
            style={{ background: '#E1F5EE', borderColor: '#0F6E56' }}>
            <p className="text-xs font-semibold" style={{ color: '#0F6E56' }}>🟢 EM ANDAMENTO</p>
            {emAndamento.nome_servico && <p className="text-base font-bold break-words mt-1" style={{ color: '#0F6E56' }}>{emAndamento.nome_servico}</p>}
            <p className="text-base font-bold text-gray-800 mt-1">
              {trajeto(emAndamento.origem, emAndamento.destino)}
            </p>
            <p className="text-sm text-gray-600 mt-1">
              {quemViaja(emAndamento)}
            </p>
            <p className="text-xs mt-2 font-semibold" style={{ color: '#0F6E56' }}>
              Toque para abrir a ficha →
            </p>
          </Link>
        )}

        <div className="grid grid-cols-2 gap-3">
          <CardContador
            emoji="📅"
            label="Atendimentos hoje"
            valor={hoje.length}
          />
          <CardContador
            emoji="📆"
            label="Atendimentos amanhã"
            valor={amanha.length}
          />
        </div>

        {proxima && !emAndamento && (
          <Link href={`/motorista/corrida/${proxima.id}`}
            className="rounded-2xl p-4 bg-white border border-gray-100 active:opacity-75"
            style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.06)' }}>
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#0F6E56' }}>Próximo atendimento</p>
            {proxima.nome_servico && <p className="text-base font-bold break-words mt-1" style={{ color: '#0F6E56' }}>{proxima.nome_servico}</p>}
            <p className="text-base font-bold text-gray-800 mt-1">
              {trajeto(proxima.origem, proxima.destino)}
            </p>
            <p className="text-sm text-gray-600 mt-1">
              🕐 {formatarDataHora(proxima.data_hora)}
            </p>
            <p className="text-sm text-gray-600">
              {quemViaja(proxima)}
            </p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {proxima.tipo_servico && (
                <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full"
                  style={{ background: '#F0FDF4', color: '#166534' }}>
                  {TIPO_LABEL[proxima.tipo_servico] || proxima.tipo_servico}
                </span>
              )}
              {/* Selo do repasse — só quando ha valor configurado */}
              {proxima.valor_repasse_motorista != null && Number(proxima.valor_repasse_motorista) > 0 && (
                proxima.repasse_status === 'pago' ? (
                  <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full"
                    style={{ background: '#F0FDF4', color: '#166534' }}>
                    ✓ Repasse recebido
                  </span>
                ) : (
                  <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full"
                    style={{ background: '#FEF3C7', color: '#92400E' }}>
                    🕐 Repasse a receber
                  </span>
                )
              )}
            </div>
          </Link>
        )}

        <ListaResumo titulo="🕐 Hoje" items={hoje} />

        {amanha.length > 0 && <ListaResumo titulo="📆 Amanhã" items={amanha} />}

        {/* Bloco "Ontem" so aparece quando tem atendimento no dia anterior —
            atalho pro motorista revisar o que fez (Julimar 2026-11-24). Pra
            dias mais antigos, o link "Ver agenda completa" abaixo. */}
        {ontem.length > 0 && <ListaResumo titulo="🕐 Ontem" items={ontem} />}

        {!loading && hoje.length === 0 && amanha.length === 0 && ontem.length === 0 && !proxima && !emAndamento && (
          <div className="bg-white rounded-2xl p-6 border border-gray-100 text-center">
            <p className="text-3xl mb-2">😴</p>
            <p className="text-sm font-bold text-gray-800">Nenhum atendimento atribuído</p>
            <p className="text-xs text-gray-500 mt-1">
              Quando o gestor te atribuir um atendimento, ele aparece aqui e você recebe uma notificação.
            </p>
          </div>
        )}

        <Link href="/motorista/agenda"
          className="rounded-2xl p-3 bg-white border border-gray-100 text-center active:opacity-75">
          <p className="text-sm font-semibold" style={{ color: '#0F6E56' }}>Ver agenda completa →</p>
        </Link>
      </div>
    </div>
  )
}

function CardContador({ emoji, label, valor }: { emoji: string; label: string; valor: number }) {
  return (
    <div className="bg-white rounded-2xl p-4 border border-gray-100"
      style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.06)' }}>
      <p className="text-2xl mb-1">{emoji}</p>
      <p className="text-2xl font-bold text-gray-800">{valor}</p>
      <p className="text-xs text-gray-500 mt-0.5 leading-snug">{label}</p>
    </div>
  )
}

function ListaResumo({ titulo, items }: { titulo: string; items: CorridaRes[] }) {
  if (items.length === 0) return null
  return (
    <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-2">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{titulo}</p>
      {items.map(c => (
        <Link key={c.id} href={`/motorista/corrida/${c.id}`}
          className="rounded-xl px-3 py-2 flex items-center justify-between gap-2 border border-gray-100 active:opacity-75"
          style={{ background: '#f9fafb' }}>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-gray-800 truncate">
              {formatarHora(c.data_hora)} · {trajeto(c.origem, c.destino)}
            </p>
            <p className="text-xs text-gray-500 truncate">{c.nome_servico ? `${c.nome_servico} · ` : ''}{quemViaja(c)}</p>
          </div>
          <span className="text-gray-300 text-xl flex-shrink-0">›</span>
        </Link>
      ))}
    </div>
  )
}

function formatarDataHora(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} às ${iso.slice(11, 16)}`
}

function formatarHora(iso: string): string {
  return iso.slice(11, 16)
}
