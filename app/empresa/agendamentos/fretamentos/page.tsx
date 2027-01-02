'use client'
import { fotosDoVeiculo, nomeVeiculo, type VeiculoFrota } from '@/lib/fotos-veiculo'
import FotosVeiculo from '@/components/FotosVeiculo'
import { ehVanCargo, nomeComTipo } from '@/lib/tipo-veiculo'
import VeiculosExtras from '@/components/VeiculosExtras'
import { erroNoExtra, juntarPorGrupo, linhasDoExtra, valoresDoExtra, VEICULO_EXTRA_VAZIO, type VeiculoExtra } from '@/lib/veiculos-servico'
import { responsavelParaMotorista, ROTULO_RESPONSAVEL } from '@/lib/responsavel'
import { dividirPago, jaPago, pagamentoJunto, reais, seloPagamento, voltaSemPreco } from '@/lib/pagamento-corrida'
import { repasseTotal, visaoDoSegundo } from '@/lib/segundo-motorista'
import { lerNumero, lerValor, paraCampo } from '@/lib/valor'
import CustosCorrida, { type Gasto } from '@/components/CustosCorrida'
import { buscarPercentuais, estimativa, mostrarPct, percentuaisDe, rotuloGasto, type Percentuais, type PercentuaisDaFicha } from '@/lib/custos-corrida'
import CampoValor from '@/components/CampoValor'
import CalculoPorKm from '@/components/CalculoPorKm'
import { enderecoParaMapa } from '@/lib/valor-km'
import PagamentoParcial from '@/components/PagamentoParcial'
import MarcaRotagenda from '@/components/MarcaRotagenda'
import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { cabecalhoComLogin } from '@/lib/cabecalho-login'
import { agendarLembrete, apagarCorridaDoBanco } from '@/lib/lembrete-tela'
import { formatarTelefoneWhatsApp } from '@/lib/telefone'
import ModalListaPassageirosPDF from '@/components/ModalListaPassageirosPDF'
import AndamentoAtendimento from '@/components/AndamentoAtendimento'
import ListaPassageirosFretamento from '@/components/ListaPassageirosFretamento'
import { agoraNominal, dataHoraBrasilia, diaLocal } from '@/lib/data-hora'
import { agruparFavoritos } from '@/lib/favoritos'
import { listarAnexosMotorista } from '@/lib/anexos-motorista'
import { listarAnexosObservacoes } from '@/lib/anexos-observacoes'
import {
  type ParadaAtendimento,
  normalizarParadas, limparParadas,
} from '@/lib/paradas-atendimento'
import { ehPorTempo, ehServicoDispose, ehTransferOuViagem, aceitaParadasPlanejadas, trajeto, rotaEhServico, nomeDaRota } from '@/lib/tipo-servico'
import { saoParIdaVolta } from '@/lib/par-ida-volta'
import {
  type Excedentes, type CondicoesExcedente,
  temCondicoes, calcularExcedentes, aplicarNoAtendimento, formatarMinutos,
} from '@/lib/excedentes'

// Modal do voucher usa @react-pdf/renderer no client — SSR pode explodir por
// causa de font/canvas. Carregar dinamicamente sem SSR resolve.
const ModalGerarVoucher = dynamic(() => import('@/components/ModalGerarVoucher'), { ssr: false })
const ModalGerarRecibo  = dynamic(() => import('@/components/ModalGerarRecibo'),  { ssr: false })
const ModalGerarReciboRepasse = dynamic(() => import('@/components/ModalGerarReciboRepasse'), { ssr: false })

type RotaOpcao = {
  id: string
  nome: string | null
  origem: string | null
  destino: string | null
  preco: number
  motorista_id: string | null
  favorito?: boolean
}

type MotoristaOpcao = {
  id: string
  nome: string
  user_id: string | null
  telefone: string | null
  veiculo: string | null
  placa: string | null
  cor: string | null
  percentual_repasse: number | null
  modo_repasse: 'percentual' | 'valor_fixo' | null
  valor_fixo_repasse: number | null
  veiculos: { id: string; veiculo: string | null; tipo?: string | null; placa: string | null; cor: string | null }[]
  cnh_numero?: string | null
  cnh_vencimento?: string | null
  status?: string
  favorito?: boolean
}

type Corrida = {
  id: string
  nome_servico: string | null    // "Show da banda em Recife" (só transfer)
  carga_descricao: string | null // o que a van cargo leva
  rota_id: string | null
  origem: string
  destino: string
  data_hora: string
  created_at: string
  cliente_id: string | null
  cliente_nome: string
  cliente_telefone: string | null
  email_solicitante: string | null
  passageiro1_nome: string | null
  passageiro1_telefone: string | null
  valor: number
  status: string
  motorista_id: string | null
  tipo_servico: string | null
  forma_pagamento: string | null
  status_pagamento: string | null
  valor_recebido: number | null
  data_pagamento: string | null
  sinal_valor?: number | null
  sinal_data?: string | null
  data_prevista_pagamento: string | null
  valor_repasse_motorista: number | null
  // Quem paga esse repasse ao motorista: 'empresa' (default) ou 'cliente'
  // (cliente paga em dinheiro no fim do servico e o motorista retem a parte
  // dele). Alexandre 2026-12-08 via Julimar.
  pagador_repasse: 'empresa' | 'cliente' | null
  // Repasse ao motorista parceiro pago? Espelho do status_pagamento
  // (cliente -> gestor), agora do lado gestor -> motorista. So faz
  // sentido quando valor_repasse_motorista > 0.
  repasse_status: 'a_pagar' | 'pago' | null
  repasse_data_pago: string | null
  repasse_forma_pagamento: string | null
  // 2º motorista, opcional (ver lib/segundo-motorista.ts).
  motorista2_id: string | null
  valor_repasse_motorista2: number | null
  repasse2_status: 'a_pagar' | 'pago' | null
  repasse2_data_pago: string | null
  repasse2_forma_pagamento: string | null
  segundo?: true  // só na visão do 2º; não existe no banco
  observacoes: string | null
  anexo_observacoes_url: string | null
  // Pedido Julimar 2026-11-24: o gestor tambem acumula varios anexos; a lista
  // une a legacy com a nova (ver lib/anexos-observacoes.ts).
  anexos_observacoes_urls: string[] | null
  observacao_motorista: string | null
  anexo_motorista_url: string | null
  anexos_motorista_urls: string[] | null
  veiculo_atribuido: string | null
  // Tamanho do grupo no carro fechado. Reserva normal da rota não usa: lá
  // cada passageiro é uma linha própria (é assim que a lotação é contada).
  quantidade_passageiros: number | null
  // Prova de que a corrida chegou no motorista, sem depender de recibo de
  // entrega do push: visto = abriu a ficha, confirmado = assumiu.
  motorista_visto_em: string | null
  motorista_confirmado_em: string | null
  // Vínculo explícito do par ida-volta. As duas linhas criadas juntas
  // compartilham o mesmo par_id. Null em registros anteriores à migration.
  par_id: string | null
  // Vários veículos no mesmo serviço: uma linha por veículo (e por trecho), com
  // o mesmo grupo_id. Null = atendimento de um veículo só.
  grupo_id: string | null
  motoristas_empresa: { nome: string } | null
  numero_voo: string | null
  nome_passageiro2: string | null
  telefone_passageiro2: string | null
  rua: string | null; numero: string | null; bairro: string | null; municipio: string | null; cep: string | null; referencia: string | null; complemento: string | null
  rua_desembarque: string | null; numero_desembarque: string | null; bairro_desembarque: string | null
  municipio_desembarque: string | null; cep_desembarque: string | null; referencia_desembarque: string | null; complemento_desembarque: string | null
  rua_retorno_embarque: string | null; numero_retorno_embarque: string | null; bairro_retorno_embarque: string | null
  municipio_retorno_embarque: string | null; cep_retorno_embarque: string | null; referencia_retorno_embarque: string | null; complemento_retorno_embarque: string | null
  rua_retorno_desembarque: string | null; numero_retorno_desembarque: string | null; bairro_retorno_desembarque: string | null
  municipio_retorno_desembarque: string | null; cep_retorno_desembarque: string | null; referencia_retorno_desembarque: string | null; complemento_retorno_desembarque: string | null
  retorno_data: string | null
  retorno_horario: string | null
  retorno_origem: string | null
  retorno_destino: string | null
  data_hora_termino: string | null
  trajetos: string[] | null
  // Paradas planejadas pelo gestor no transfer (origem -> paradas -> destino).
  // Pedido do Alexandre 2026-12-08. Ver lib/paradas-atendimento.ts.
  paradas_atendimento: unknown | null
  km_inicial: number | null
  km_final: number | null
  iniciado_em: string | null
  embarcado_em: string | null
  finalizado_em: string | null
  // Excedentes (hora parada / hora extra / km excedente): condicoes da
  // contratacao + o que ja foi lancado no valor. Minutos informados pelo
  // motorista no app. Ver lib/excedentes.ts.
  excedentes: Excedentes | null
  minutos_parada: number | null
  minutos_hora_extra: number | null
  numero_reserva: number | null
  quantidade_bagagem: number | null
  passageiros_adicionais: Array<{
    nome: string; telefone: string
    rua: string | null; numero: string | null; bairro: string | null; municipio: string | null; cep: string | null; referencia: string | null
    rua_desembarque: string | null; numero_desembarque: string | null; bairro_desembarque: string | null
    municipio_desembarque: string | null; cep_desembarque: string | null; referencia_desembarque: string | null
    rua_retorno_embarque?: string | null; numero_retorno_embarque?: string | null; bairro_retorno_embarque?: string | null
    municipio_retorno_embarque?: string | null; cep_retorno_embarque?: string | null; referencia_retorno_embarque?: string | null
    rua_retorno_desembarque?: string | null; numero_retorno_desembarque?: string | null; bairro_retorno_desembarque?: string | null
    municipio_retorno_desembarque?: string | null; cep_retorno_desembarque?: string | null; referencia_retorno_desembarque?: string | null
  }> | null
}

type CorridaAgrupada =
  | { tipo: 'simples'; corrida: Corrida }
  | { tipo: 'par'; ida: Corrida; volta: Corrida }

type AgendamentoRF = {
  id: string
  rota_id: string | null
  motorista_id: string
  nome_passageiro: string
  telefone_passageiro: string | null
  parada_origem: string
  parada_destino: string
  turno: 'ida' | 'volta'
  valor: number
  status: 'agendado' | 'confirmado' | 'cancelado'
  data_viagem: string
  forma_pagamento: string | null
  observacoes: string | null
  rua: string | null
  numero: string | null
  bairro: string | null
  municipio: string | null
  cep: string | null
  referencia: string | null
}

type PassageiroExtraCorrida = {
  nome: string; telefone: string; numero_voo: string
  rua: string; numero: string; bairro: string; municipio: string; cep: string; referencia: string
  rua_desembarque: string; numero_desembarque: string; bairro_desembarque: string
  municipio_desembarque: string; cep_desembarque: string; referencia_desembarque: string
  rua_retorno_embarque: string; numero_retorno_embarque: string; bairro_retorno_embarque: string
  municipio_retorno_embarque: string; cep_retorno_embarque: string; referencia_retorno_embarque: string
  rua_retorno_desembarque: string; numero_retorno_desembarque: string; bairro_retorno_desembarque: string
  municipio_retorno_desembarque: string; cep_retorno_desembarque: string; referencia_retorno_desembarque: string
}
const PASSAGEIRO_EXTRA_CORRIDA_VAZIO: PassageiroExtraCorrida = {
  nome: '', telefone: '', numero_voo: '',
  rua: '', numero: '', bairro: '', municipio: '', cep: '', referencia: '',
  rua_desembarque: '', numero_desembarque: '', bairro_desembarque: '',
  municipio_desembarque: '', cep_desembarque: '', referencia_desembarque: '',
  rua_retorno_embarque: '', numero_retorno_embarque: '', bairro_retorno_embarque: '',
  municipio_retorno_embarque: '', cep_retorno_embarque: '', referencia_retorno_embarque: '',
  rua_retorno_desembarque: '', numero_retorno_desembarque: '', bairro_retorno_desembarque: '',
  municipio_retorno_desembarque: '', cep_retorno_desembarque: '', referencia_retorno_desembarque: '',
}

type FormCorrida = {
  tipo_servico: string
  rota_id: string
  origem: string
  destino: string
  data: string
  horario: string
  ida_volta: boolean
  origem_volta: string
  destino_volta: string
  data_retorno: string
  horario_retorno: string
  preco_volta: string
  observacoes_volta: string
  motorista_id: string
  cliente_id: string
  cliente_nome: string
  cliente_telefone: string
  email_solicitante: string
  passageiro1_nome: string
  passageiro1_telefone: string
  numero_voo: string
  rua: string; numero: string; bairro: string; municipio: string; cep: string; referencia: string; complemento: string
  rua_desembarque: string; numero_desembarque: string; bairro_desembarque: string
  municipio_desembarque: string; cep_desembarque: string; referencia_desembarque: string; complemento_desembarque: string
  rua_retorno_embarque: string; numero_retorno_embarque: string; bairro_retorno_embarque: string
  municipio_retorno_embarque: string; cep_retorno_embarque: string; referencia_retorno_embarque: string; complemento_retorno_embarque: string
  rua_retorno_desembarque: string; numero_retorno_desembarque: string; bairro_retorno_desembarque: string
  municipio_retorno_desembarque: string; cep_retorno_desembarque: string; referencia_retorno_desembarque: string; complemento_retorno_desembarque: string
  // Diária / City Tour: término estimado e trajetos percorridos
  data_termino: string
  horario_termino: string
  trajetos: string[]
  // Paradas planejadas (Transfer multi-parada: origem -> paradas -> destino).
  paradas_atendimento: ParadaAtendimento[]
  km_inicial: string
  km_final: string
  // KM da volta — separados dos da ida quando é par ida-volta. Cada linha
  // em corridas_empresa carrega seu próprio km_inicial/km_final; esses
  // campos alimentam o updateVolta pra que a volta receba seus valores
  // independentes da ida (comum quando ida é dia 10 e volta dia 11).
  km_inicial_volta: string
  km_final_volta: string
  passageiros_adicionais: PassageiroExtraCorrida[]
  forma_pagamento: string
  status_pagamento: string
  valor_recebido: string
  data_pagamento: string
  sinal_data: string
  data_prevista_pagamento: string
  preco: string
  valor_repasse_motorista: string
  // Quem paga o repasse (ver Corrida.pagador_repasse).
  pagador_repasse: 'empresa' | 'cliente'
  // Repasse da VOLTA de um par ida-volta. Em branco = mesmo valor da ida.
  valor_repasse_volta: string
  tem_motorista2: boolean
  motorista2_id: string
  valor_repasse2: string
  valor_repasse2_volta: string
  // Motorista da VOLTA de um par ida-volta. Em branco = mesmo motorista da ida.
  // Antes a edicao propagava o motorista_id da ida pra volta; quando o par
  // tinha motoristas diferentes, a volta era sobrescrita no save (relatado
  // por cliente do 19 98124-0699, 2026-11-21).
  motorista_id_volta: string
  veiculo: string // só no atendimento novo; vazio = carro do motorista
  nome_servico: string
  carga_descricao: string
  veiculos_extras: VeiculoExtra[] // só no atendimento novo
  com_passageiro: boolean // van cargo que também leva alguém: mostra os campos do passageiro
  observacoes: string
  // Lista dos anexos JA ENVIADOS pra storage (array de URLs). O form sobe o
  // arquivo na hora que o gestor seleciona e adiciona a URL a esta lista;
  // "Remover" so tira daqui (o arquivo fica no bucket, sem referencia).
  // Antes era uma URL so (`anexo_observacoes_url`). Pedido Julimar 2026-11-24.
  anexos_observacoes_urls: string[]
  anexos_observacoes_volta_urls: string[]
  // Condicoes de excedente desta contratacao (mudam a cada contratacao).
  // Tudo vazio = atendimento sem excedente; nada aparece pro motorista.
  exc_franquia_horas: string
  exc_franquia_km: string
  exc_valor_hora_extra: string
  exc_valor_km: string
  exc_tolerancia_min: string
  exc_valor_hora_parada: string
  exc_pct_repasse: string
}

const FORM_VAZIO: FormCorrida = {
  tipo_servico: 'transfer',
  rota_id: '',
  origem: '',
  destino: '',
  data: '',
  horario: '',
  ida_volta: false,
  origem_volta: '',
  destino_volta: '',
  data_retorno: '',
  horario_retorno: '',
  preco_volta: '',
  observacoes_volta: '',
  motorista_id: '',
  cliente_id: '',
  cliente_nome: '',
  cliente_telefone: '',
  email_solicitante: '',
  passageiro1_nome: '',
  passageiro1_telefone: '',
  numero_voo: '',
  rua: '', numero: '', bairro: '', municipio: '', cep: '', referencia: '', complemento: '',
  rua_desembarque: '', numero_desembarque: '', bairro_desembarque: '',
  municipio_desembarque: '', cep_desembarque: '', referencia_desembarque: '', complemento_desembarque: '',
  rua_retorno_embarque: '', numero_retorno_embarque: '', bairro_retorno_embarque: '',
  municipio_retorno_embarque: '', cep_retorno_embarque: '', referencia_retorno_embarque: '', complemento_retorno_embarque: '',
  rua_retorno_desembarque: '', numero_retorno_desembarque: '', bairro_retorno_desembarque: '',
  municipio_retorno_desembarque: '', cep_retorno_desembarque: '', referencia_retorno_desembarque: '', complemento_retorno_desembarque: '',
  data_termino: '', horario_termino: '', trajetos: [], paradas_atendimento: [],
  km_inicial: '', km_final: '', km_inicial_volta: '', km_final_volta: '',
  passageiros_adicionais: [],
  forma_pagamento: 'a_definir',
  status_pagamento: 'a_receber',
  valor_recebido: '',
  data_pagamento: '',
  sinal_data: '',
  data_prevista_pagamento: '',
  preco: '',
  valor_repasse_motorista: '',
  pagador_repasse: 'empresa',
  valor_repasse_volta: '',
  tem_motorista2: false, motorista2_id: '', valor_repasse2: '', valor_repasse2_volta: '',
  motorista_id_volta: '',
  veiculo: '',
  nome_servico: '',
  carga_descricao: '',
  veiculos_extras: [],
  com_passageiro: false,
  observacoes: '',
  anexos_observacoes_urls: [],
  anexos_observacoes_volta_urls: [],
  exc_franquia_horas: '', exc_franquia_km: '', exc_valor_hora_extra: '', exc_valor_km: '',
  exc_tolerancia_min: '', exc_valor_hora_parada: '', exc_pct_repasse: '',
}

type FormAgPassageiro = {
  rota_empresa_id: string
  embarque: string
  desembarque: string
  valor: string
  nome_passageiro: string
  telefone_passageiro: string
  data_viagem: string
  turno: 'ida' | 'volta'
  forma_pagamento: string
  observacoes: string
  motorista_empresa_id: string
  rua: string
  numero: string
  bairro: string
  municipio: string
  cep: string
  referencia: string
}

const FORM_AG_VAZIO: FormAgPassageiro = {
  rota_empresa_id: '',
  embarque: '',
  desembarque: '',
  valor: '',
  nome_passageiro: '',
  telefone_passageiro: '',
  data_viagem: '',
  turno: 'ida',
  forma_pagamento: 'dinheiro',
  observacoes: '',
  motorista_empresa_id: '',
  rua: '',
  numero: '',
  bairro: '',
  municipio: '',
  cep: '',
  referencia: '',
}

const STATUS_COR: Record<string, { bg: string; text: string; label: string }> = {
  pendente:               { bg: '#FEF3C7', text: '#92400E', label: 'Pendente' },
  confirmada:             { bg: '#EFF6FF', text: '#1D4ED8', label: 'Confirmada' },
  em_andamento:           { bg: '#E1F5EE', text: '#0F6E56', label: 'Em andamento' },
  concluida:              { bg: '#F3F4F6', text: '#6B7280', label: 'Concluída' },
  cancelada:              { bg: '#FCEBEB', text: '#A32D2D', label: 'Cancelada' },
  recusada:               { bg: '#FCEBEB', text: '#A32D2D', label: 'Recusada' },
  parcialmente_cancelada: { bg: '#FEF3C7', text: '#92400E', label: 'Parc. cancelada' },
}

// Selo de pagamento na lista — o campo status_pagamento já existia e já
// controlava o financeiro, mas não aparecia visível no card, só dentro da
// ficha. Pedido do cliente 2026-09-04: mostrar isso de cara na lista.
// Vermelho sem pagamento, amarelo com uma parte paga, verde quitado (Júnior, 2026-12-24).
function SeloPagamento({ trechos }: { trechos: Corrida[] }) {
  const selo = seloPagamento(...trechos)
  if (!selo) return null
  return (
    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
      style={selo.pago ? { background: '#DCFCE7', color: '#166534' } : selo.parcial ? { background: '#FEF3C7', color: '#92400E' } : { background: '#FCEBEB', color: '#A32D2D' }}>
      {selo.texto}
    </span>
  )
}

// Previsao de recebimento no card da lista (pedido Julimar 2026-11-05: ver de
// cara quando cada atendimento deve ser pago, sem abrir a ficha). So enquanto
// nao foi recebido; vencida aparece em vermelho.
function badgePrevisaoRecebimento(c: { status: string; status_pagamento: string | null; data_prevista_pagamento: string | null }): { texto: string; vencida: boolean } | null {
  if (c.status === 'cancelada' || c.status === 'recusada') return null
  if (c.status_pagamento === 'recebido' || !c.data_prevista_pagamento) return null
  const d = c.data_prevista_pagamento
  const vencida = d < HOJE
  return { texto: `${vencida ? '⚠️ Venceu' : '📅 Receber até'} ${d.slice(8, 10)}/${d.slice(5, 7)}`, vencida }
}

function SeloPrevisao({ previsao }: { previsao: { texto: string; vencida: boolean } | null }) {
  if (!previsao) return null
  return (
    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
      style={previsao.vencida ? { background: '#FCEBEB', color: '#A32D2D' } : { background: '#EFF6FF', color: '#1D4ED8' }}>
      {previsao.texto}
    </span>
  )
}

// Quadro de excedentes na ficha (ida ou volta). Mostra as condicoes da
// contratacao, o que o motorista informou e o calculo; o gestor confere,
// pode ajustar os minutos e o %, e lanca no atendimento. Relancar corrige
// sem somar duas vezes (aplicarNoAtendimento). Julimar 2026-11-19.
function QuadroExcedentes({ c, onPatch }: { c: Corrida; onPatch: (id: string, patch: Partial<Corrida>) => void }) {
  const cond = c.excedentes?.condicoes ?? null
  const aplicado = c.excedentes?.aplicado ?? null
  const [minParada, setMinParada] = useState(c.minutos_parada != null ? String(c.minutos_parada) : '')
  const [minExtra, setMinExtra] = useState(c.minutos_hora_extra != null ? String(c.minutos_hora_extra) : '')
  const [pct, setPct] = useState(cond?.pct_repasse != null ? String(cond.pct_repasse) : '')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  if (!temCondicoes(cond)) return null

  const lerNum = (s: string) => { const v = parseFloat(s.replace(',', '.')); return isNaN(v) || v < 0 ? null : v }
  const kmRodado = c.km_inicial != null && c.km_final != null && c.km_final >= c.km_inicial ? c.km_final - c.km_inicial : null
  const condCalc = { ...cond, pct_repasse: lerNum(pct) }
  const calc = calcularExcedentes(condCalc, { minutos_parada: lerNum(minParada), minutos_hora_extra: lerNum(minExtra), km_rodado: kmRodado })
  const brl = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`
  const usaParada = Number(cond?.valor_hora_parada) > 0
  const usaExtra = Number(cond?.valor_hora_extra) > 0
  const usaKm = Number(cond?.valor_km_excedente) > 0
  const repasseJaPago = c.repasse_status === 'pago'
  const repasseSobe = calc.repasse > (aplicado?.repasse || 0) + 0.001

  async function lancar() {
    setErro('')
    setSalvando(true)
    const novo = aplicarNoAtendimento(Number(c.valor) || 0, Number(c.valor_repasse_motorista) || 0, aplicado, calc)
    const aplicadoNovo = calc.total > 0
      ? { itens: calc.itens, total: calc.total, repasse: calc.repasse, em: new Date().toISOString() }
      : null
    const patch: Partial<Corrida> = {
      valor: novo.valor,
      valor_repasse_motorista: novo.repasse > 0 ? novo.repasse : null,
      excedentes: { condicoes: condCalc, aplicado: aplicadoNovo },
      minutos_parada: lerNum(minParada),
      minutos_hora_extra: lerNum(minExtra),
    }
    // Ja estava recebido e o total subiu: a diferenca volta pro "A receber".
    const recebido = Number(c.valor_recebido) || 0
    if (c.status_pagamento === 'recebido' && recebido > 0 && novo.valor > recebido + 0.001) {
      patch.status_pagamento = 'parcial'
      // O que ja tinha entrado continua na receita do mes em que entrou.
      patch.sinal_valor = recebido
      patch.sinal_data = c.data_pagamento
    }
    const { error } = await supabase.from('corridas_empresa').update(patch).eq('id', c.id)
    setSalvando(false)
    if (error) { setErro('Não foi possível lançar: ' + error.message); return }
    onPatch(c.id, patch)
  }

  const inputMin = (valor: string, set: (v: string) => void, rotulo: string) => {
    const n = lerNum(valor)
    return (
      <div>
        <p className="text-[11px] font-medium text-gray-600 mb-1">{rotulo}</p>
        <div className="flex items-center gap-2">
          <input type="number" min={0} step={1} inputMode="numeric" value={valor}
            onChange={e => set(e.target.value)} placeholder="minutos"
            className="w-24 px-2 py-1.5 rounded-lg border border-gray-200 text-base outline-none bg-white" />
          <span className="text-xs text-gray-500">{n != null ? `= ${formatarMinutos(n)}` : 'min'}</span>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-2xl p-4 border flex flex-col gap-3" style={{ background: '#FFFBEB', borderColor: '#FDE68A' }}>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#92400E' }}>⏱ Excedentes</p>
        <p className="text-[11px] mt-1" style={{ color: '#92400E' }}>
          {[
            usaParada && `Tolerância ${formatarMinutos(Number(cond?.tolerancia_min) || 0)} · hora parada ${brl(Number(cond?.valor_hora_parada))}/h`,
            cond?.franquia_horas != null && `Franquia ${cond.franquia_horas}h`,
            usaExtra && `hora extra ${brl(Number(cond?.valor_hora_extra))}/h`,
            cond?.franquia_km != null && `franquia ${cond.franquia_km} km`,
            usaKm && `km excedente ${brl(Number(cond?.valor_km_excedente))}/km`,
          ].filter(Boolean).join(' · ')}
        </p>
      </div>

      {(usaParada && c.minutos_parada == null) || (usaExtra && c.minutos_hora_extra == null) ? (
        <p className="text-[11px] text-gray-500">O motorista ainda não informou o tempo pelo app. Você pode preencher aqui.</p>
      ) : null}

      <div className="flex flex-wrap gap-4">
        {usaParada && inputMin(minParada, setMinParada, 'Tempo total de espera')}
        {usaExtra && inputMin(minExtra, setMinExtra, 'Horas extras')}
      </div>
      {usaKm && (
        <p className="text-xs text-gray-600">
          {kmRodado != null
            ? <>KM rodado: <b>{kmRodado.toFixed(1).replace('.', ',')} km</b>{cond?.franquia_km != null ? ` (franquia ${cond.franquia_km} km)` : ' — defina a franquia de km na edição'}</>
            : 'KM excedente: aguardando o KM inicial e final do atendimento.'}
        </p>
      )}

      {calc.itens.length > 0 ? (
        <div className="flex flex-col gap-1 rounded-xl bg-white p-3 border" style={{ borderColor: '#FDE68A' }}>
          {calc.itens.map(i => (
            <div key={i.tipo} className="flex justify-between gap-2 text-xs">
              <span className="text-gray-700">{i.descricao}</span>
              <span className="font-semibold text-gray-800 flex-shrink-0">{brl(i.total)}</span>
            </div>
          ))}
          <div className="flex justify-between text-sm font-bold pt-1 mt-1" style={{ borderTop: '1px dashed #FDE68A', color: '#92400E' }}>
            <span>Total excedentes</span><span>{brl(calc.total)}</span>
          </div>
        </div>
      ) : (
        <p className="text-xs text-gray-500">Nenhum excedente a cobrar com esses dados.</p>
      )}

      {c.motorista_id && (
        <div className="flex items-end gap-2">
          <div>
            <p className="text-[11px] font-medium text-gray-600 mb-1">% para o motorista</p>
            <input type="number" min={0} max={100} step="any" inputMode="decimal" value={pct}
              onChange={e => setPct(e.target.value)} placeholder="Ex: 50"
              className="w-20 px-2 py-1.5 rounded-lg border border-gray-200 text-base outline-none bg-white" />
          </div>
          <p className="text-xs text-gray-600 pb-2">Repasse dos excedentes: <b>{brl(calc.repasse)}</b></p>
        </div>
      )}

      {repasseJaPago && repasseSobe && (
        <p className="text-[11px] rounded-lg px-2 py-1.5" style={{ background: '#FEF3C7', color: '#92400E' }}>
          O repasse deste atendimento já está marcado como pago. Depois de lançar, pague a diferença ao motorista.
        </p>
      )}

      <button type="button" onClick={lancar} disabled={salvando || (calc.total === 0 && !aplicado)}
        className="w-full py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-40"
        style={{ background: '#B45309' }}>
        {salvando ? 'Salvando...' : aplicado ? 'Atualizar lançamento' : `Lançar no atendimento${calc.total > 0 ? ` (+ ${brl(calc.total)})` : ''}`}
      </button>
      {aplicado && (
        <p className="text-[11px] text-center" style={{ color: '#166534' }}>
          ✓ Lançado em {aplicado.em.slice(8, 10)}/{aplicado.em.slice(5, 7)}: + {brl(aplicado.total)} no valor
          {aplicado.repasse > 0 ? ` e + ${brl(aplicado.repasse)} no repasse` : ''}
        </p>
      )}
      {erro && <p className="text-xs text-red-600 bg-red-50 px-3 py-2 rounded-xl">{erro}</p>}
    </div>
  )
}

// Selo de repasse ao motorista pendente (Fase 3, 2026-09-22). So aparece
// quando ha valor de repasse configurado (motorista parceiro/agregado) e
// o gestor ainda nao marcou como pago. Nao aparece em cancelado/recusado.
function badgeRepasse(c: { valor_repasse_motorista: number | null; repasse_status: string | null; valor_repasse_motorista2: number | null; repasse2_status: string | null; status: string }): string | null {
  if (c.status === 'cancelada' || c.status === 'recusada') return null
  const deve = Number(c.valor_repasse_motorista) > 0 && c.repasse_status !== 'pago'
  const deve2 = Number(c.valor_repasse_motorista2) > 0 && c.repasse2_status !== 'pago'
  if (!deve && !deve2) return null
  return '🤝 Repasse pendente'
}

/** Nota fiscal e manutenção estimadas por porcentagem. */
function LinhasEstimativa({ e, p }: { e: { nota: number; manutencao: number }; p: Percentuais }) {
  return (
    <>
      {([['Nota fiscal', p.nota, e.nota], ['Manutenção', p.manutencao, e.manutencao]] as const).map(([nome, pct, valor]) => valor > 0 && (
        <div key={nome} className="flex justify-between text-xs mt-0.5">
          <span style={{ color: '#6B7280' }}>{nome} ({mostrarPct(pct)}%)</span>
          <span style={{ color: '#A32D2D' }}>− R$ {valor.toFixed(2).replace('.', ',')}</span>
        </div>
      ))}
    </>
  )
}

function LinhaRepasse2({ valor }: { valor: number }) {
  if (!(valor > 0)) return null
  return (
    <div className="flex justify-between text-xs mt-0.5">
      <span style={{ color: '#6B7280' }}>Repasse 2º motorista</span>
      <span style={{ color: '#A32D2D' }}>− R$ {valor.toFixed(2).replace('.', ',')}</span>
    </div>
  )
}

type TipoMeta = { badge: string; bg: string; text: string; clienteLabel: string }
const TIPO_META: Record<string, TipoMeta> = {
  rota_fixa:  { badge: '🛣️ Rota Fixa',  bg: '#E1F5EE', text: '#085041', clienteLabel: 'Passageiro' },
  fretamento: { badge: '🚌 Fretamento', bg: '#FEF3C7', text: '#92400E', clienteLabel: 'Responsável' },
  excursao:   { badge: '🗺️ Excursão',   bg: '#EDE9FE', text: '#5B21B6', clienteLabel: 'Responsável' },
  carro_fechado: { badge: '🚘 Carro fechado', bg: '#EEF2FF', text: '#3730A3', clienteLabel: 'Responsável' },
  pre_reserva:   { badge: '⏳ Pedido de horário', bg: '#FEF3C7', text: '#92400E', clienteLabel: 'Passageiro' },
  transfer:   { badge: '🚗 Transfer',   bg: '#EFF6FF', text: '#1D4ED8', clienteLabel: 'Responsável' },
  viagem:     { badge: '🧳 Viagem',     bg: '#E0F2FE', text: '#075985', clienteLabel: 'Responsável' },
  city_tour:  { badge: '🏙️ City Tour',  bg: '#F0FDF4', text: '#166534', clienteLabel: 'Cliente'     },
  diaria:     { badge: '📆 Diária',     bg: '#FFEDD5', text: '#9A3412', clienteLabel: 'Cliente'     },
  // Alexandre 2026-12-08: separou o que antes caia tudo em "Diária" com
  // subtitulo. Mesma mecanica (ehServicoDispose), rotulos diferentes.
  disposicao: { badge: '⏱️ Disposição', bg: '#FEF3C7', text: '#854F0B', clienteLabel: 'Cliente'     },
  turismo:    { badge: '🏖️ Turismo',    bg: '#DBEAFE', text: '#1E40AF', clienteLabel: 'Cliente'     },
}
function tipoMeta(tipo: string | null): TipoMeta {
  return TIPO_META[tipo ?? ''] ?? { badge: tipo ?? 'Serviço', bg: '#F3F4F6', text: '#6B7280', clienteLabel: 'Cliente' }
}

// Nome que vai no voucher/recibo: a EMPRESA/PESSOA cadastrada como cliente
// (quem paga), nunca o solicitante que ligou pedindo a corrida — são papéis
// diferentes e podem ser pessoas diferentes (ex: empresa "Thirteen
// Executive", solicitante "Maria do RH"). Cliente relatou 2026-08-11: o
// recibo saiu no nome de quem pediu a corrida, não no nome de quem pagou.
// Sem cliente cadastrado (atendimento avulso), cai no nome do solicitante
// mesmo — é a única informação que existe.
function nomeParaDocumento(cli: any, nomeSolicitante: string): { nome: string; solicitante: string | null } {
  const nomeCliente = cli ? (cli.tipo === 'pj' ? (cli.nome_fantasia || cli.razao_social) : cli.nome) : null
  if (!nomeCliente) return { nome: nomeSolicitante, solicitante: null }
  const mesmoNome = nomeCliente.trim().toLowerCase() === (nomeSolicitante || '').trim().toLowerCase()
  return { nome: nomeCliente, solicitante: mesmoNome ? null : nomeSolicitante }
}

// Nome da empresa contratante pra mostrar no CARD da lista e na ficha, quando
// a corrida tem cliente_id vinculado a PJ e o solicitante digitado e diferente
// do nome da empresa. Cliente de Alternativa 2026-11-26: "coloco Fitec e
// Solicitante mas na apresentacao so aparece Solicitante".
function empresaDoCard(
  clienteId: string | null | undefined,
  clienteNome: string,
  clientesOpcoes: { id: string; tipo: 'pj' | 'pf'; label: string }[],
): string | null {
  if (!clienteId) return null
  const cli = clientesOpcoes.find(x => x.id === clienteId)
  if (!cli || cli.tipo !== 'pj') return null
  const mesmoNome = cli.label.trim().toLowerCase() === (clienteNome || '').trim().toLowerCase()
  return mesmoNome ? null : cli.label
}

// Formata iniciado_em/finalizado_em (timestamptz gravado com new Date().
// toISOString(), UTC de verdade — nao tem o bug de fuso do data_hora
// agendado) no horario de Brasilia, sem precisar de date-fns nesse arquivo.
function horaLocal(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
}

function podeAbrirFichaTransfer(c: { tipo_servico: string | null; status: string }): boolean {
  // Transfer, diária e city tour usam a mesma ficha (todos abrem).
  // Fretamento e excursão tem outra estrutura.
  const ehTransferOuDispose = c.tipo_servico !== 'fretamento' && c.tipo_servico !== 'excursao'
  if (ehTransferOuDispose) return true
  return c.status === 'pendente' || c.status === 'confirmada' || c.status === 'em_andamento'
}

const STATUS_COR_AG: Record<string, { bg: string; text: string; label: string }> = {
  agendado:   { bg: '#EFF6FF', text: '#1D4ED8', label: 'Agendado' },
  confirmado: { bg: '#E1F5EE', text: '#0F6E56', label: 'Confirmado' },
  cancelado:  { bg: '#FCEBEB', text: '#A32D2D', label: 'Cancelado' },
}

const HOJE = (() => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
})()

function statusPar(ida: Corrida, volta: Corrida): string {
  if (ida.status === volta.status) return ida.status
  if (ida.status === 'cancelada' || volta.status === 'cancelada') return 'parcialmente_cancelada'
  return ida.status
}

// Id compartilhado pelas duas linhas de um par ida-volta. crypto.randomUUID
// existe em todo navegador atual, mas só em contexto seguro (https/localhost)
// — o fallback evita quebrar o agendamento num ambiente sem isso.
function novoParId(): string {
  const c: any = typeof crypto !== 'undefined' ? crypto : null
  if (c?.randomUUID) return c.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => {
    const r = (Math.random() * 16) | 0
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

// Tipos sem volta (diária, disposição...): o que limpar no formulário.
const SEM_VOLTA = {
  ida_volta: false,
  origem_volta: '', destino_volta: '',
  data_retorno: '', horario_retorno: '',
  preco_volta: '', observacoes_volta: '',
  anexos_observacoes_volta_urls: [],
  km_inicial_volta: '', km_final_volta: '',
  valor_repasse_volta: '', valor_repasse2_volta: '',
}

function agruparPares(corridas: Corrida[]): CorridaAgrupada[] {
  const usados = new Set<string>()
  const resultado: CorridaAgrupada[] = []

  for (let i = 0; i < corridas.length; i++) {
    if (usados.has(corridas[i].id)) continue
    const a = corridas[i]
    let parIdx = -1

    for (let j = i + 1; j < corridas.length; j++) {
      if (usados.has(corridas[j].id)) continue
      const b = corridas[j]
      if (saoParIdaVolta(a, b)) {
        parIdx = j
        break
      }
    }

    if (parIdx !== -1) {
      const b = corridas[parIdx]
      usados.add(a.id)
      usados.add(b.id)
      const ida = a.data_hora <= b.data_hora ? a : b
      const volta = a.data_hora <= b.data_hora ? b : a
      resultado.push({ tipo: 'par', ida, volta })
    } else {
      usados.add(a.id)
      resultado.push({ tipo: 'simples', corrida: a })
    }
  }

  return resultado
}

// Colunas que a tela precisa de cada corrida. Fora do componente porque
// a query inicial de carregarDados usa e o useEffect de "buscar passado
// sob demanda" tambem — e tem que ser o mesmo string em ambos pra os
// registros baterem.
const COLS_CORRIDAS = 'id, grupo_id, nome_servico, carga_descricao, rota_id, cliente_id, origem, destino, data_hora, created_at, cliente_nome, cliente_telefone, email_solicitante, passageiro1_nome, passageiro1_telefone, valor, status, motorista_id, tipo_servico, forma_pagamento, status_pagamento, valor_recebido, data_pagamento, sinal_valor, sinal_data, data_prevista_pagamento, valor_repasse_motorista, repasse_status, repasse_data_pago, repasse_forma_pagamento, observacoes, motoristas_empresa(nome), numero_voo, nome_passageiro2, telefone_passageiro2, retorno_data, retorno_horario, retorno_origem, retorno_destino, numero_reserva, quantidade_bagagem, passageiros_adicionais, rua, numero, bairro, municipio, cep, referencia, complemento, rua_desembarque, numero_desembarque, bairro_desembarque, municipio_desembarque, cep_desembarque, referencia_desembarque, complemento_desembarque, data_hora_termino, trajetos, km_inicial, km_final, iniciado_em, embarcado_em, finalizado_em, observacao_motorista, anexo_motorista_url, anexos_motorista_urls, veiculo_atribuido, anexo_observacoes_url, anexos_observacoes_urls, par_id, quantidade_passageiros, motorista_visto_em, motorista_confirmado_em, excedentes, minutos_parada, minutos_hora_extra, paradas_atendimento, pagador_repasse, motorista2_id, valor_repasse_motorista2, repasse2_status, repasse2_data_pago, repasse2_forma_pagamento'

export default function AgendamentosPage() {
  const searchParams = useSearchParams()
  const [empresaId, setEmpresaId] = useState<string | null>(null)
  // Carros da empresa (aba Veículos), que qualquer motorista pode dirigir.
  const [carrosEmpresa, setCarrosEmpresa] = useState<VeiculoFrota[]>([])
  const frota = carrosEmpresa.map(nomeVeiculo)
  // Menor data_hora de corrida ja no estado — enquanto o gestor ficar num
  // periodo coberto, nada de rede. Quando pedir um range anterior (ex:
  // "mes passado" numa empresa com muito volume), o useEffect abaixo busca
  // o pedaco faltante e mescla. Antes o front filtrava so o que ja estava
  // em memoria (150 passadas no load); o que caisse fora desaparecia.
  const [corridasInicioCarregado, setCorridasInicioCarregado] = useState<string | null>(null)
  const [carregandoMais, setCarregandoMais] = useState(false)
  const [empresaNome, setEmpresaNome] = useState<string>('')
  const [empresaDescricao, setEmpresaDescricao] = useState<string>('')
  const [empresaWhatsApp, setEmpresaWhatsApp] = useState<string>('')
  const [empresaInstagram, setEmpresaInstagram] = useState<string>('')
  const [empresaSlug, setEmpresaSlug] = useState<string>('')
  // Dados fiscais/bancarios completos da empresa (Fase 1) — usados no voucher PDF
  const [empresaFiscal, setEmpresaFiscal] = useState<any>(null)
  // Modal de voucher aberto na ficha da corrida. modo 'nota_servico' gera o
  // mesmo documento sem observacoes e com titulo "Nota de servico" (pedido
  // de cliente 2026-09-10) — reusa o mesmo modal e a mesma montagem de dados.
  // reembolsos: despesas reembolsaveis vinculadas (pendentes E pagas) —
  // diferente do recibo, que so inclui as ja pagas. O voucher e o documento
  // de COBRANCA, entao o "reembolso a cobrar" precisa aparecer nele (caso
  // Julimar 2026-09-16: estacionamento a cobrar nao saia no voucher).
  const [voucherAberto, setVoucherAberto] = useState<null | { corrida: Corrida; cliente: any; modo?: 'voucher' | 'nota_servico'; reembolsos?: any[] }>(null)

  // Busca as despesas reembolsaveis vinculadas e abre o modal do voucher /
  // nota de servico — mesma montagem pros dois documentos.
  async function abrirVoucher(c: Corrida, modo: 'voucher' | 'nota_servico') {
    const cli = clientesOpcoes.find(x => x.id === c.cliente_id)?.raw
    const { data: reembs } = await supabase
      .from('despesas_empresa')
      .select('id, data, categoria, descricao, valor, reembolsado_em')
      .eq('corrida_id', c.id)
      .eq('reembolsavel', true)
      .order('data', { ascending: true })
    setVoucherAberto({ corrida: c, cliente: cli || null, modo, reembolsos: reembs || [] })
  }
  const [reciboAberto, setReciboAberto] = useState<null | { corrida: Corrida; cliente: any; reembolsos: any[] }>(null)
  const [repasseAberto, setRepasseAberto] = useState<Corrida | null>(null)
  // Modal de baixa do repasse: marca 'pago' com data e forma. Reaberto
  // depois pra ver/alterar. Ver Fase 2 do repasse ao motorista (2026-09-22).
  const [baixaRepasseAberta, setBaixaRepasseAberta] = useState<Corrida | null>(null)
  const [baixaRepasseData, setBaixaRepasseData] = useState('')
  const [baixaRepasseForma, setBaixaRepasseForma] = useState<'pix' | 'dinheiro' | 'transferencia' | 'cartao'>('pix')
  const [baixaRepasseSalvando, setBaixaRepasseSalvando] = useState(false)
  const [baixaRepasseIncluirVolta, setBaixaRepasseIncluirVolta] = useState(true)
  // Reembolsos ao motorista pendentes do PAR (ida + volta), carregados quando
  // o modal abre. Julimar 2026-11-24: o motorista pagou estacionamento e esse
  // valor tem que entrar junto na baixa do repasse (empresa devolve pra ele).
  type ReembolsoMotorista = { id: string; data: string; categoria: string; descricao: string | null; valor: number; corrida_id: string | null }
  const [reembolsosMotoristaPend, setReembolsosMotoristaPend] = useState<ReembolsoMotorista[]>([])
  const [baixaRepasseIncluirReembolsos, setBaixaRepasseIncluirReembolsos] = useState(true)
  // Mapa corrida_id -> soma dos reembolsos ao motorista pendentes. Usado pra
  // mostrar na ficha "Reembolso motorista: + R$X" junto do repasse, pra o
  // gestor ver o total antes de abrir a baixa (Julimar 2026-11-25: viu o
  // botao mas o 36 real nao aparecia somando na ficha).
  const [reembolsosMotoristaPorCorrida, setReembolsosMotoristaPorCorrida] = useState<Record<string, number>>({})

  // Soma pendente de reembolso ao motorista de uma corrida.
  function somaReembolsoPendente(corridaId: string | null | undefined): number {
    if (!corridaId) return 0
    return reembolsosMotoristaPorCorrida[corridaId] || 0
  }

  async function abrirBaixaRepasse(c: Corrida) {
    // Se ja tem baixa, pre-preenche pra edicao. Senao, sugere hoje + pix.
    const hoje = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` })()
    setBaixaRepasseData(c.repasse_data_pago || hoje)
    setBaixaRepasseForma((c.repasse_forma_pagamento as any) || 'pix')
    setBaixaRepasseIncluirVolta(true)
    setBaixaRepasseIncluirReembolsos(true)
    setBaixaRepasseAberta(c)
    // Reembolso é sempre do motorista principal: só ele lança despesa no app.
    if (c.segundo) { setReembolsosMotoristaPend([]); return }
    // Busca despesas reembolsaveis pagas pelo motorista ainda nao reembolsadas
    // pra esta corrida e, se tiver volta, pra ela tambem. Se o par usuario
    // marca "incluir volta", o modal considera os reembolsos dos dois.
    const volta = voltaRepassePendente(c)
    const ids = [c.id, ...(volta ? [volta.id] : [])]
    const { data, error } = await supabase
      .from('despesas_empresa')
      .select('id, data, categoria, descricao, valor, corrida_id')
      .in('corrida_id', ids)
      .eq('reembolsavel', true)
      .eq('pago_por', 'motorista')
      .is('motorista_reembolsado_em', null)
      .order('data', { ascending: true })
    if (error) {
      console.error('[reembolso motorista] carregar:', error.message)
      setReembolsosMotoristaPend([])
    } else {
      setReembolsosMotoristaPend((data || []) as ReembolsoMotorista[])
    }
  }

  // Ida de um par com o repasse da volta ainda a pagar — o modal oferece dar
  // baixa nas duas juntas. Mesma ideia da baixa do pagamento do cliente:
  // cada ponta tem o proprio repasse_status (Julimar 2026-11-01).
  function voltaRepassePendente(c: Corrida): Corrida | null {
    const v = voltaDaFicha && c.segundo ? visaoDoSegundo(voltaDaFicha) : voltaDaFicha
    if (!v || v.id === c.id) return null
    if (!(Number(v.valor_repasse_motorista) > 0) || v.repasse_status === 'pago') return null
    if (v.status === 'cancelada' || v.status === 'recusada') return null
    return v
  }

  async function confirmarBaixaRepasse() {
    if (!baixaRepasseAberta) return
    setBaixaRepasseSalvando(true)
    const patch: Partial<Corrida> = baixaRepasseAberta.segundo ? {
      repasse2_status: 'pago',
      repasse2_data_pago: baixaRepasseData || null,
      repasse2_forma_pagamento: baixaRepasseForma,
    } : {
      repasse_status: 'pago',
      repasse_data_pago: baixaRepasseData || null,
      repasse_forma_pagamento: baixaRepasseForma,
    }
    const { error } = await supabase.from('corridas_empresa').update(patch).eq('id', baixaRepasseAberta.id)
    if (error) { setBaixaRepasseSalvando(false); alert('Erro ao marcar repasse: ' + error.message); return }

    const volta = baixaRepasseIncluirVolta ? voltaRepassePendente(baixaRepasseAberta) : null
    let voltaOk = false
    if (volta) {
      const { error: erroVolta } = await supabase.from('corridas_empresa').update(patch).eq('id', volta.id)
      if (erroVolta) alert('O repasse da ida foi marcado, mas deu erro na volta: ' + erroVolta.message)
      else voltaOk = true
    }

    // Marca os reembolsos ao motorista como pagos. Filtra pelo que esta
    // efetivamente sendo baixado agora — se a volta nao entrou, os reembolsos
    // dela nao sao marcados (vao continuar aparecendo na proxima baixa).
    const idsCorridasBaixadas = new Set<string>([baixaRepasseAberta.id, ...(voltaOk && volta ? [volta.id] : [])])
    if (baixaRepasseIncluirReembolsos && reembolsosMotoristaPend.length > 0) {
      const idsReemb = reembolsosMotoristaPend
        .filter(r => r.corrida_id && idsCorridasBaixadas.has(r.corrida_id))
        .map(r => r.id)
      if (idsReemb.length > 0) {
        // Timestamp ISO — a mesma data da baixa do repasse, pra o historico
        // ficar coerente (quando digitou uma data manual).
        const quando = baixaRepasseData
          ? new Date(`${baixaRepasseData}T12:00:00`).toISOString()
          : new Date().toISOString()
        const { error: erroReemb } = await supabase.from('despesas_empresa')
          .update({ motorista_reembolsado_em: quando })
          .in('id', idsReemb)
        if (erroReemb) alert('O repasse foi marcado, mas deu erro ao marcar os reembolsos do motorista como pagos: ' + erroReemb.message)
        else {
          // Tira as corridas baixadas do mapa — ficha atualiza sem refetch.
          setReembolsosMotoristaPorCorrida(prev => {
            const n = { ...prev }
            // Array.from pq o target es5 do projeto nao itera Set direto.
            Array.from(idsCorridasBaixadas).forEach(id => { delete n[id] })
            return n
          })
        }
      }
    }
    setBaixaRepasseSalvando(false)

    // Atualiza estado local sem re-fetch — mesma pattern das outras acoes.
    const aplicar = <T extends Corrida>(x: T): T =>
      x.id === baixaRepasseAberta.id || (voltaOk && volta && x.id === volta.id) ? { ...x, ...patch } : x
    setCorridas(prev => prev.map(aplicar))
    setCorridaFicha(prev => prev && aplicar(prev))
    setVoltaDaFicha(prev => prev && aplicar(prev))
    setReembolsosMotoristaPend([])
    setBaixaRepasseAberta(null)
  }

  async function desfazerBaixaRepasse(c: Corrida) {
    if (!confirm(`Desfazer a baixa do repasse deste atendimento? Ele voltará a aparecer como "a pagar".`)) return
    const patch: Partial<Corrida> = c.segundo
      ? { repasse2_status: 'a_pagar', repasse2_data_pago: null, repasse2_forma_pagamento: null }
      : { repasse_status: 'a_pagar', repasse_data_pago: null, repasse_forma_pagamento: null }
    const { error } = await supabase.from('corridas_empresa').update(patch).eq('id', c.id)
    if (error) { alert('Erro ao desfazer: ' + error.message); return }
    setCorridas(prev => prev.map(x => x.id === c.id ? { ...x, ...patch } : x))
    setCorridaFicha(prev => prev && prev.id === c.id ? { ...prev, ...patch } : prev)
    setVoltaDaFicha(prev => prev && prev.id === c.id ? { ...prev, ...patch } : prev)
  }

  // Baixa direta do PAGAMENTO DO CLIENTE — atalho de um clique na ficha.
  // Julimar 2026-09-23: reportou que marcava recebido pelo form grande e
  // continuava "Aguardando pagamento". Nao consegui reproduzir o bug no
  // caminho do form (a logica parece integra), mas o form e grande e tem
  // muita superficie de erro. Este atalho grava direto so os campos que
  // importam pra baixa, sem depender do form/re-render/validacao geral.
  const [baixaPagamentoAberta, setBaixaPagamentoAberta] = useState<Corrida | null>(null)
  const [baixaPagamentoData, setBaixaPagamentoData] = useState('')
  const [baixaPagamentoValor, setBaixaPagamentoValor] = useState('')
  const [baixaPagamentoForma, setBaixaPagamentoForma] = useState<string>('pix')
  const [baixaPagamentoSalvando, setBaixaPagamentoSalvando] = useState(false)
  const [baixaIncluirVolta, setBaixaIncluirVolta] = useState(true)
  // Reembolsos do CLIENTE pendentes do PAR (ida + volta), carregados quando o
  // modal de baixa do pagamento abre. Julimar 2026-11-28: emitiu recibo e o
  // reembolso de R$37 do estacionamento nao somou no total — o recibo so
  // conta reembolsos com `reembolsado_em` preenchido, e o Julimar nao marcou.
  // Agora a baixa do pagamento oferece marcar tudo junto.
  type ReembolsoCliente = { id: string; data: string; categoria: string; descricao: string | null; valor: number; corrida_id: string | null }
  const [reembolsosClientePend, setReembolsosClientePend] = useState<ReembolsoCliente[]>([])
  const [baixaIncluirReembolsosCliente, setBaixaIncluirReembolsosCliente] = useState(true)

  async function abrirBaixaPagamento(c: Corrida) {
    const hoje = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` })()
    setBaixaPagamentoData(c.data_pagamento || hoje)
    setBaixaPagamentoValor(paraCampo(Number(c.valor) || 0))
    // Ja tinha forma cadastrada? Reusa. Senao, sugere Pix (mais comum).
    setBaixaPagamentoForma(c.forma_pagamento && c.forma_pagamento !== 'a_definir' ? c.forma_pagamento : 'pix')
    setBaixaIncluirVolta(true)
    setBaixaIncluirReembolsosCliente(true)
    setBaixaPagamentoAberta(c)
    // Busca despesas reembolsaveis vinculadas ao par e ainda nao marcadas
    // como "cliente pagou". Qualquer pago_por: o cliente reembolsa tanto a
    // empresa quanto o motorista — a diferenca e so quem RECEBE o dinheiro
    // de volta.
    const volta = voltaPendenteDaBaixa(c)
    const ids = [c.id, ...(volta ? [volta.id] : [])]
    const { data, error } = await supabase
      .from('despesas_empresa')
      .select('id, data, categoria, descricao, valor, corrida_id')
      .in('corrida_id', ids)
      .eq('reembolsavel', true)
      .is('reembolsado_em', null)
      .order('data', { ascending: true })
    if (error) {
      console.error('[reembolso cliente] carregar:', error.message)
      setReembolsosClientePend([])
    } else {
      setReembolsosClientePend((data || []) as ReembolsoCliente[])
    }
  }

  // Ida de um par com a volta ainda a receber. Cada ponta tem o proprio
  // status_pagamento, e a baixa so gravava na ida — a volta ficava "a
  // receber" no financeiro pra sempre (Julimar 2026-10-29: "lancei como
  // recebido e continua pendente"). O modal oferece dar baixa nas duas
  // juntas, que e o caso comum (cliente paga o par inteiro).
  function voltaPendenteDaBaixa(c: Corrida): Corrida | null {
    const v = voltaDaFicha
    if (!v || v.id === c.id) return null
    if (v.status_pagamento === 'recebido' || v.status === 'cancelada' || v.status === 'recusada') return null
    if (!(Number(v.valor) > 0)) return null
    return v
  }

  // Volta de Viagem não tem preço, mas segue o pagamento da ida: é por ele que
  // o Financeiro desconta o repasse dela do lucro.
  async function acompanharPagamento(id: string, patch: Partial<Corrida>) {
    const { error } = await supabase.from('corridas_empresa').update(patch).eq('id', id)
    if (error) { alert('O pagamento foi salvo, mas deu erro ao atualizar a volta: ' + error.message); return }
    setCorridas(prev => prev.map(x => x.id === id ? { ...x, ...patch } : x))
    setVoltaDaFicha(prev => prev && prev.id === id ? { ...prev, ...patch } : prev)
  }

  async function confirmarBaixaPagamento() {
    if (!baixaPagamentoAberta) return
    const valor = lerValor(baixaPagamentoValor)
    if (baixaPagamentoValor.trim() && isNaN(valor)) { alert('Confira o valor recebido. Exemplo: 1.200,00'); return }
    // Digitou menos que o total: "recebido" encerraria a divida do cliente.
    const totalBaixa = Number(baixaPagamentoAberta.valor) || 0
    if (valor < totalBaixa - 0.001 && !confirm(
      `Você colocou ${reais(valor)}, mas o total é ${reais(totalBaixa)}.\n\n` +
      `Se confirmar, o atendimento fica como PAGO e os ${reais(totalBaixa - valor)} não serão mais cobrados.\n\n` +
      `Se o cliente ainda vai pagar o restante, cancele e use "Recebi só uma parte".`
    )) return
    setBaixaPagamentoSalvando(true)
    const patch = {
      status_pagamento: 'recebido' as const,
      data_pagamento: baixaPagamentoData || null,
      valor_recebido: isNaN(valor) ? Number(baixaPagamentoAberta.valor) || 0 : valor,
      forma_pagamento: baixaPagamentoForma,
    }
    const { error } = await supabase.from('corridas_empresa').update(patch).eq('id', baixaPagamentoAberta.id)
    if (error) { setBaixaPagamentoSalvando(false); alert('Erro ao marcar como recebido: ' + error.message); return }

    const volta = baixaIncluirVolta ? voltaPendenteDaBaixa(baixaPagamentoAberta) : null
    let patchVolta: typeof patch | null = null
    if (volta) {
      patchVolta = { ...patch, valor_recebido: Number(volta.valor) || 0 }
      const { error: erroVolta } = await supabase.from('corridas_empresa').update(patchVolta).eq('id', volta.id)
      if (erroVolta) {
        alert('A ida foi marcada como recebida, mas deu erro na volta: ' + erroVolta.message)
        patchVolta = null
      }
    }

    const semPreco = voltaDaFicha && voltaDaFicha.id !== baixaPagamentoAberta.id && voltaSemPreco(voltaDaFicha) ? voltaDaFicha : null
    if (semPreco) await acompanharPagamento(semPreco.id, { ...patch, valor_recebido: 0 })

    // Marca os reembolsos pendentes do cliente nos atendimentos que estao
    // sendo baixados agora. Reembolso com `reembolsado_em` preenchido entra
    // no recibo do cliente (Julimar 2026-11-28: o R$37 do estacionamento nao
    // somou no recibo porque ele nao marcou essa etapa).
    const idsCorridasBaixadas = new Set<string>([baixaPagamentoAberta.id, ...(patchVolta && volta ? [volta.id] : [])])
    if (baixaIncluirReembolsosCliente && reembolsosClientePend.length > 0) {
      const idsReemb = reembolsosClientePend
        .filter(r => r.corrida_id && idsCorridasBaixadas.has(r.corrida_id))
        .map(r => r.id)
      if (idsReemb.length > 0) {
        const quando = baixaPagamentoData
          ? new Date(`${baixaPagamentoData}T12:00:00`).toISOString()
          : new Date().toISOString()
        const { error: erroReemb } = await supabase.from('despesas_empresa')
          .update({ reembolsado_em: quando })
          .in('id', idsReemb)
        if (erroReemb) alert('O pagamento foi marcado, mas deu erro ao marcar os reembolsos do cliente como pagos: ' + erroReemb.message)
      }
    }
    setBaixaPagamentoSalvando(false)

    const aplicar = <T extends Corrida>(x: T): T =>
      x.id === baixaPagamentoAberta.id ? { ...x, ...patch }
      : patchVolta && volta && x.id === volta.id ? { ...x, ...patchVolta }
      : x
    setCorridas(prev => prev.map(aplicar))
    setCorridaFicha(prev => prev && aplicar(prev))
    setVoltaDaFicha(prev => prev && aplicar(prev))
    setReembolsosClientePend([])
    setBaixaPagamentoAberta(null)
  }

  async function desfazerBaixaPagamento(c: Corrida) {
    if (!confirm(`Desfazer a baixa do pagamento deste atendimento? Ele voltará a aparecer como "a receber".`)) return
    const patch = { status_pagamento: 'a_receber' as const, data_pagamento: null, valor_recebido: 0, sinal_valor: null, sinal_data: null }
    const { error } = await supabase.from('corridas_empresa').update(patch).eq('id', c.id)
    if (error) { alert('Erro ao desfazer: ' + error.message); return }
    setCorridas(prev => prev.map(x => x.id === c.id ? { ...x, ...patch } : x))
    setCorridaFicha(prev => prev && prev.id === c.id ? { ...prev, ...patch } : prev)
    setVoltaDaFicha(prev => prev && prev.id === c.id ? { ...prev, ...patch } : prev)
    if (voltaDaFicha && voltaDaFicha.id !== c.id && voltaSemPreco(voltaDaFicha)) await acompanharPagamento(voltaDaFicha.id, patch)
  }
  const [mensagemConfirmacaoTransfer, setMensagemConfirmacaoTransfer] = useState<string | null>(null)
  // Empresa como o Alexandre (ASF, Curitiba): 90%+ dos solicitantes SÃO o
  // passageiro, e ele não quer digitar o nome duas vezes. Empresa como o
  // Julimar (AAJP): solicitante costuma ser outra pessoa (agência), e o
  // nome dele não pode vazar pro motorista — por isso é opt-in por empresa,
  // default false. Configurável em /empresa/configuracoes. 2026-08-14.
  const [preencherPassageiroAuto, setPreencherPassageiroAuto] = useState(false)
  const [mostrarResponsavel, setMostrarResponsavel] = useState(false)
  // Personalizacao da ficha enviada ao motorista, por empresa (Configuracoes).
  // Vazio/true = mensagem padrao. Pedido Julimar 2026-11-04.
  const [msgMotoristaAvisos, setMsgMotoristaAvisos] = useState<string[]>([])
  const [msgMotoristaFinal, setMsgMotoristaFinal] = useState<string[]>([])
  const [msgMotoristaRodape, setMsgMotoristaRodape] = useState(true)
  const [rotasOpcoes, setRotasOpcoes] = useState<RotaOpcao[]>([])
  const [motoristasOpcoes, setMotoristasOpcoes] = useState<MotoristaOpcao[]>([])
  // Motoristas DESATIVADOS — nunca oferecidos pra atribuir atendimento novo,
  // mas usados pra mostrar quem fez os atendimentos antigos (nome, veiculo,
  // telefone). Antes a tela so carregava ativos e as fichas antigas pareciam
  // ter perdido o motorista (Julimar 2026-11-02).
  const [motoristasInativos, setMotoristasInativos] = useState<MotoristaOpcao[]>([])
  const [clientesOpcoes, setClientesOpcoes] = useState<Array<{ id: string; tipo: 'pj'|'pf'; label: string; telefone: string | null; email: string | null; favorito: boolean; raw: any }>>([])
  // Enderecos ja usados por esse telefone em atendimentos anteriores (ordenados
  // por frequencia) — evita redigitar embarque/desembarque de clientes
  // recorrentes (pedido Rogerio/Julimar 2026-08-01, "operacao escola": mesmo
  // passageiro, endereco de embarque e desembarque diferentes e as vezes
  // invertidos). Mesma tabela ja usada no link publico.
  const [enderecosClienteForm, setEnderecosClienteForm] = useState<string[]>([])
  const [tipoOperacao, setTipoOperacao] = useState<string>('transfer')
  const [corridas, setCorridas] = useState<Corrida[]>([])
  const [loading, setLoading] = useState(true)
  const [modalAberto, setModalAberto] = useState(false)
  const [form, setForm] = useState<FormCorrida>(FORM_VAZIO)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  // Anexo junto da Observação (ex: plaquinha de identificação em PDF pro
  // receptivo no aeroporto) — pedido do Julimar 2026-08-05. Separado do
  // anexo que o MOTORISTA sobe depois (observacao_anexo_motorista.sql).
  const [enviandoAnexoObs, setEnviandoAnexoObs] = useState(false)
  const [enviandoAnexoObsVolta, setEnviandoAnexoObsVolta] = useState(false)
  const [rotaManualParaSalvar, setRotaManualParaSalvar] = useState<{
    origem: string
    destino: string
    preco: number
  } | null>(null)
  const [corridaEditando, setCorridaEditando] = useState<Corrida | null>(null)
  const [voltaIdEditando, setVoltaIdEditando] = useState<string | null>(null)
  // Numero do atendimento de origem quando o form foi aberto pelo "Duplicar"
  // (so pra mostrar o aviso no topo do form). null = novo ou edicao.
  const [duplicandoDe, setDuplicandoDe] = useState<string | null>(null)
  // "+ Adicionar outro veículo" na ficha: o que for salvo entra no serviço deste atendimento.
  const [servicoAlvo, setServicoAlvo] = useState<{ ids: string[]; grupo_id: string | null; nome: string } | null>(null)
  // Cancelar um veículo de um serviço com vários pergunta se é só ele ou todos.
  const [cancelarVeiculo, setCancelarVeiculo] = useState<{ ids: string[]; todos: string[]; qtd: number; soIda?: string } | null>(null)
  const [modalAgAberto, setModalAgAberto] = useState(false)
  const [formAg, setFormAg] = useState<FormAgPassageiro>(FORM_AG_VAZIO)
  const [trechosRF, setTrechosRF] = useState<{ nome: string; preco: number }[]>([])
  const [paradasUnicasRF, setParadasUnicasRF] = useState<string[]>([])
  const [valorTrechoRF, setValorTrechoRF] = useState<number | null>(null)
  const [salvandoAg, setSalvandoAg] = useState(false)
  const [erroAg, setErroAg] = useState('')
  const [agendamentosRF, setAgendamentosRF] = useState<AgendamentoRF[]>([])
  const [agEditando, setAgEditando] = useState<AgendamentoRF | null>(null)
  const [filtroData, setFiltroData] = useState(HOJE)
  const [verTodos, setVerTodos] = useState(false)
  // Filtro por período (range) — presets estilo Google Ads/Meta Ads.
  //   'dia_unico': usa filtroData (comportamento antigo, default)
  //   'ultimos7' | 'este_mes' | 'mes_passado': range calculado automaticamente
  //   'personalizado': gestor escolhe filtroInicio + filtroFim
  type PeriodoPreset = 'dia_unico' | 'ultimos7' | 'este_mes' | 'mes_passado' | 'personalizado'
  const [periodoPreset, setPeriodoPreset] = useState<PeriodoPreset>('dia_unico')
  const [filtroInicio, setFiltroInicio] = useState(HOJE)
  const [filtroFim, setFiltroFim] = useState(HOJE)
  const [filtroRotaId, setFiltroRotaId] = useState('')
  const [filtroStatus, setFiltroStatus] = useState('')
  const [modalFichaAberto, setModalFichaAberto] = useState(false)
  const [corridaFicha, setCorridaFicha] = useState<Corrida | null>(null)
  const [voltaDaFicha, setVoltaDaFicha] = useState<Corrida | null>(null)
  // Gastos nao-reembolsaveis vinculados a corrida (lanche, combustivel,
  // estacionamento sem reembolso...). Carregados quando a ficha abre; usados
  // pra listar na ficha e descontar do Lucro real (Julimar 2026-11-28).
  // Reembolsaveis sao outro fluxo (voucher/recibo) e nao entram aqui.
  type GastoFicha = Gasto
  const [gastosFicha, setGastosFicha] = useState<GastoFicha[]>([])
  const [pctFicha, setPctFicha] = useState<PercentuaisDaFicha | null>(null)
  const fichaPedida = useRef('')
  // Nota fiscal e manutenção estimadas deste trecho (ver lib/custos-corrida).
  const estimar = (c: Corrida) => estimativa(c.valor, percentuaisDe(pctFicha, c.id))
  // Reembolsos ao motorista JA PAGOS da ficha — entram como linhas extras
  // no recibo de repasse (Julimar 2026-12-01). Separa dos pendentes (que ja
  // existem em outra variavel pro modal de baixa).
  const [reembolsosMotoristaPagosFicha, setReembolsosMotoristaPagosFicha] = useState<GastoFicha[]>([])
  const [modalPDFAberto, setModalPDFAberto] = useState(false)
  // Lista nominal de UM fretamento/excursão (rota fixa) — separada dos
  // passageiros da rota do dia. No par ida-volta, a lista fica na ida.
  const [listaFretamento, setListaFretamento] = useState<{ ida: Corrida; volta: Corrida | null } | null>(null)
  const [confirmandoFicha, setConfirmandoFicha] = useState(false)
  // Adicionar trajeto inline direto na ficha aberta (fluxo do Julimar dirigindo:
  // adiciona uma parada, salva na hora, sem entrar em modo de edição do form)
  const [novoTrajetoFicha, setNovoTrajetoFicha] = useState('')
  const [salvandoTrajetoFicha, setSalvandoTrajetoFicha] = useState(false)
  // KM inicial/final inline na ficha — motorista preenche antes de iniciar
  // e antes de finalizar sem entrar no modo de edição do form completo.
  // Separado por ponta (ida/volta) pra permitir ações independentes:
  // motorista pode finalizar só a IDA e a VOLTA continuar em aberto até
  // ser feita (útil quando a volta é em outra data).
  const [kmInicialFicha, setKmInicialFicha] = useState('')
  const [kmFinalFicha, setKmFinalFicha] = useState('')
  const [kmInicialFichaVolta, setKmInicialFichaVolta] = useState('')
  const [kmFinalFichaVolta, setKmFinalFichaVolta] = useState('')
  const [enviandoEmail, setEnviandoEmail] = useState(false)
  const [motoristaFicha, setMotoristaFicha] = useState('')
  // Motorista da VOLTA — separado do motorista da ida. Corridas podem trocar
  // de motorista entre os dois trechos (dias diferentes, disponibilidade
  // diferente), então cada ponta precisa do próprio seletor.
  const [motoristaFichaVolta, setMotoristaFichaVolta] = useState('')
  // Veiculo atribuido pro atendimento — pedido do Julimar 2026-08-05: cliente
  // as vezes exige um veiculo especifico (ex: precisa ser numa van) e o
  // motorista pode ter varios cadastrados. Guarda o texto (veiculo · cor ·
  // placa), nao um id, pra virar snapshot historico da corrida.
  const [veiculoFicha, setVeiculoFicha] = useState('')
  const [veiculoFichaVolta, setVeiculoFichaVolta] = useState('')
  const [contactsApi, setContactsApi] = useState(false)
  const fichaAutoAberta = useRef(false)
  useEffect(() => { setContactsApi('contacts' in navigator) }, [])
  useEffect(() => {
    const fichaId = searchParams.get('ficha')
    if (!fichaId || corridas.length === 0 || fichaAutoAberta.current) return
    const corrida = corridas.find(c => c.id === fichaId)
    if (corrida) {
      fichaAutoAberta.current = true
      // abrirFicha (nao setCorridaFicha direto) pra parear com a volta se o
      // id linkado for uma volta — mesmo comportamento de clicar na lista.
      abrirFicha(corrida)
      setModalFichaAberto(true)
    }
  }, [corridas, searchParams])
  async function selecionarContatoAg() {
    try {
      const contacts = await (navigator as any).contacts.select(['name', 'tel'], { multiple: false })
      if (!contacts?.length) return
      const c = contacts[0]
      setFormAg(f => ({
        ...f,
        nome_passageiro: c.name?.[0] ?? f.nome_passageiro,
        telefone_passageiro: c.tel?.[0] ?? f.telefone_passageiro,
      }))
    } catch {}
  }

  useEffect(() => { carregarDados() }, [])

  useEffect(() => {
    if (!loading) {
      if (searchParams.get('nova') === '1') abrirNovaCorrida()
      if (searchParams.get('todos') === '1') setVerTodos(true)
      const rotaParam = searchParams.get('rota')
      if (rotaParam) setFiltroRotaId(rotaParam)
    }
  }, [loading, searchParams])

  // Carregar mais corridas passadas sob demanda.
  //
  // Load inicial traz so as 150 passadas mais recentes. Com o gestor pedindo
  // "mes passado" ou um range personalizado antigo, o front antes filtrava
  // vazio e parecia que nao tinha nada (Julimar 2026-11-24: "gestor tambem
  // tem que ver as corridas passadas"). Agora, quando o inicio do range
  // desejado for anterior ao ja carregado, busca o pedaco faltante.
  useEffect(() => {
    if (!empresaId || !corridasInicioCarregado || loading) return

    // Inicio do periodo que o gestor esta pedindo. Em "dia_unico" ele
    // pode estar vendo "hoje" (nao precisa buscar passado) ou um dia
    // especifico. "verTodos" quer tudo — carrega o maximo (1 ano por vez).
    let inicioDesejadoISO: string | null = null
    if (verTodos) {
      // Puxa tudo que ainda nao esta carregado. Data base do sistema e
      // 2020-01-01 — antes do Vangenda existir. Com o limit de 1000 isso
      // cobre anos de uma empresa com volume. Se o gestor tiver MUITO
      // volume antigo, uma segunda chamada nao vai ajudar porque a query
      // ja pega as mais recentes; nesse caso ele usa filtro por periodo.
      inicioDesejadoISO = '2020-01-01T00:00:00.000Z'
    } else if (periodoPreset === 'dia_unico') {
      // Dia unico anterior ao carregado? Vale buscar aquele dia.
      inicioDesejadoISO = `${filtroData}T00:00:00.000Z`
    } else if (filtroInicio) {
      inicioDesejadoISO = `${filtroInicio}T00:00:00.000Z`
    }
    if (!inicioDesejadoISO) return
    // Ja coberto. Se o gestor so navega entre dias ja carregados, nao
    // consome rede.
    if (inicioDesejadoISO >= corridasInicioCarregado) return

    let ativo = true
    setCarregandoMais(true)
    ;(async () => {
      const { data, error } = await supabase
        .from('corridas_empresa')
        .select(COLS_CORRIDAS)
        .eq('empresa_id', empresaId)
        .gte('data_hora', inicioDesejadoISO)
        .lt('data_hora', corridasInicioCarregado)
        .order('data_hora', { ascending: false })
        .limit(1000)
      if (!ativo) return
      if (error) {
        console.error('[corridas passadas] falha:', error.message)
      } else if (data && data.length > 0) {
        setCorridas(prev => {
          const ids = new Set(prev.map(c => c.id))
          const novas = (data as any[]).filter(c => !ids.has(c.id))
          return [...prev, ...novas]
        })
      }
      setCorridasInicioCarregado(inicioDesejadoISO)
      setCarregandoMais(false)
    })()
    return () => { ativo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId, periodoPreset, filtroInicio, filtroFim, filtroData, verTodos, corridasInicioCarregado, loading])

  // Traz sozinho o que o motorista marcou (iniciou, embarcou, finalizou...)
  // a cada 30s e ao voltar para a tela. Só campos que ele muda: nada do que
  // o gestor está digitando é tocado.
  const corridasRef = useRef<Corrida[]>([])
  corridasRef.current = corridas
  const gravandoFicha = useRef(false)
  gravandoFicha.current = confirmandoFicha
  useEffect(() => {
    if (!empresaId || loading || tipoOperacao === 'rota_fixa') return
    let ativo = true
    let buscando = false
    async function atualizarAndamento() {
      if (document.hidden || buscando || gravandoFicha.current) return
      const agora = Date.now()
      const distancia = (c: Corrida) => Math.abs(dataHoraBrasilia(c.data_hora).getTime() - agora)
      const ids = corridasRef.current
        .filter(c => c.status === 'em_andamento'
          || ((c.status === 'confirmada' || c.status === 'pendente') && distancia(c) < 2 * 24 * 60 * 60 * 1000))
        .sort((a, b) => distancia(a) - distancia(b))
        .slice(0, 80)
        .map(c => c.id)
      if (ids.length === 0) return
      buscando = true
      const { data, error } = await supabase
        .from('corridas_empresa')
        .select('id, status, km_inicial, km_final, iniciado_em, embarcado_em, finalizado_em, motorista_visto_em, motorista_confirmado_em')
        .in('id', ids)
      buscando = false
      if (!ativo || error || !data || gravandoFicha.current) return
      const novos = new Map((data as any[]).map(d => [d.id as string, d]))
      const juntar = (c: Corrida): Corrida => {
        const n = novos.get(c.id)
        return n && Object.keys(n).some(k => n[k] !== (c as any)[k]) ? { ...c, ...n } : c
      }
      setCorridas(prev => {
        const lista = prev.map(juntar)
        return lista.some((c, i) => c !== prev[i]) ? lista : prev
      })
      setCorridaFicha(prev => prev && juntar(prev))
      setVoltaDaFicha(prev => prev && juntar(prev))
    }
    const relogio = setInterval(atualizarAndamento, 30000)
    document.addEventListener('visibilitychange', atualizarAndamento)
    return () => {
      ativo = false
      clearInterval(relogio)
      document.removeEventListener('visibilitychange', atualizarAndamento)
    }
  }, [empresaId, loading, tipoOperacao])

  useEffect(() => {
    if (!empresaId || tipoOperacao === 'rota_fixa') return
    supabase.from('veiculos_empresa').select('veiculo, tipo, cor, placa, capacidade, foto_externa_url, foto_interna_url').eq('empresa_id', empresaId).order('veiculo')
      .then(({ data, error }) => {
        if (error) { console.error('[frota]', error.message); return }
        setCarrosEmpresa(data || [])
      })
  }, [empresaId, tipoOperacao])

  async function carregarDados() {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return

    const { data: gestor } = await supabase
      .from('gestores')
      .select('empresa_id')
      .eq('user_id', session.user.id)
      .single()

    if (!gestor) return
    setEmpresaId(gestor.empresa_id)

    // MODELO 100% MANUAL (padrão Smart Car — decisão de negócio 2026-07-16).
    // Nenhuma auto-transição: corrida fica em 'confirmada' até alguém clicar
    // ▶️ Iniciar corrida com KM inicial, e em 'em_andamento' até alguém
    // clicar ⏹️ Finalizar com KM final. Motoristas que atrasam mantêm a
    // corrida em 'confirmada' até chegarem — sem surpresa de "meu status
    // mudou sozinho". Márcio e Julimar reportaram confusão com auto-transição.

    // Ordenação das corridas em 3 blocos, do mais urgente pro menos:
    //   1. EM ANDAMENTO (independente da data_hora — o gestor precisa dessas
    //      no topo pra editar, concluir, etc). Diária que começou às 8h e
    //      ainda tá rolando cairia como "passada" pela data_hora, mas
    //      precisa ficar em cima.
    //   2. FUTURAS (data_hora >= agora e status != em_andamento) — asc
    //   3. PASSADAS (data_hora < agora e status != em_andamento) — desc
    const agoraISO = agoraNominal()
    const colsCorridas = COLS_CORRIDAS

    const [{ data: empresa }, { data: rts }, { data: mots }, { data: clientesData }, { data: emAndamento }, { data: futuras }, { data: passadas }] = await Promise.all([
      supabase
        .from('empresas')
        .select('tipo_operacao, nome, mensagem_confirmacao_transfer, descricao, whatsapp_comercial, instagram, slug, cnpj, inscricao_estadual, logo_url, telefone, email_comercial, site, endereco_rua, endereco_numero, endereco_bairro, endereco_cep, cidade, estado, chave_pix, tipo_chave_pix, banco_nome, banco_agencia, banco_conta, banco_tipo_conta, banco_titular_nome, banco_titular_documento, formas_pagamento, valor_por_km, valor_minimo_corrida, preencher_passageiro_automatico, mostrar_responsavel_motorista, msg_motorista_avisos, msg_motorista_final, msg_motorista_rodape')
        .eq('id', gestor.empresa_id)
        .single(),
      supabase
        .from('rotas_empresa')
        .select('id, nome, origem, destino, preco, motorista_id, favorito')
        .eq('empresa_id', gestor.empresa_id)
        .order('created_at'),
      supabase
        .from('motoristas_empresa')
        .select('id, nome, user_id, telefone, veiculo, placa, cor, status, favorito, percentual_repasse, modo_repasse, valor_fixo_repasse, cnh_numero, cnh_vencimento, veiculos_motorista(id, veiculo, tipo, placa, cor, ordem)')
        .eq('empresa_id', gestor.empresa_id)
        .order('nome'),
      supabase
        .from('clientes_empresa')
        .select('id, tipo, razao_social, nome_fantasia, cnpj, nome, cpf, telefone, email, favorito, endereco_rua, endereco_numero, endereco_bairro, endereco_cidade, endereco_estado, endereco_cep, endereco_complemento')
        .eq('empresa_id', gestor.empresa_id)
        .eq('ativo', true)
        .order('atualizado_em', { ascending: false }),
      supabase
        .from('corridas_empresa')
        .select(colsCorridas)
        .eq('empresa_id', gestor.empresa_id)
        .eq('status', 'em_andamento')
        .order('data_hora', { ascending: true })
        .limit(100),
      supabase
        .from('corridas_empresa')
        .select(colsCorridas)
        .eq('empresa_id', gestor.empresa_id)
        .neq('status', 'em_andamento')
        .gte('data_hora', agoraISO)
        .order('data_hora', { ascending: true })
        .limit(250),
      supabase
        .from('corridas_empresa')
        .select(colsCorridas)
        .eq('empresa_id', gestor.empresa_id)
        .neq('status', 'em_andamento')
        .lt('data_hora', agoraISO)
        .order('data_hora', { ascending: false })
        .limit(150),
    ])
    const corrds = [...(emAndamento || []), ...(futuras || []), ...(passadas || [])]
    // Menor data_hora que o load inicial trouxe (so olhando passadas, ja
    // que futuras/em_andamento sao do presente). Define ate onde o front
    // tem informacao — abaixo disso, o useEffect dispara busca extra.
    const menorPassada = (passadas || []).reduce<string | null>(
      (m, c: any) => (!m || c.data_hora < m) ? c.data_hora : m,
      null,
    )

    // Reembolsos ao motorista pendentes em todas as corridas da empresa.
    // Agrupa por corrida_id pra que a ficha mostre o total somado junto do
    // repasse sem precisar query por ficha. Volume e baixo (so pendentes de
    // reembolso ao motorista), entao o custo e aceitavel (Julimar 2026-11-25).
    const { data: reembsPend } = await supabase
      .from('despesas_empresa')
      .select('corrida_id, valor')
      .eq('empresa_id', gestor.empresa_id)
      .eq('reembolsavel', true)
      .eq('pago_por', 'motorista')
      .is('motorista_reembolsado_em', null)
      .not('corrida_id', 'is', null)
    const mapa: Record<string, number> = {}
    for (const r of (reembsPend || []) as { corrida_id: string; valor: number }[]) {
      mapa[r.corrida_id] = (mapa[r.corrida_id] || 0) + Number(r.valor)
    }
    setReembolsosMotoristaPorCorrida(mapa)

    if (empresa) {
      setTipoOperacao(empresa.tipo_operacao || 'transfer')
      setEmpresaNome((empresa as any).nome || '')
      setEmpresaDescricao((empresa as any).descricao || '')
      setEmpresaWhatsApp((empresa as any).whatsapp_comercial || '')
      setEmpresaInstagram((empresa as any).instagram || '')
      setEmpresaSlug((empresa as any).slug || '')
      setEmpresaFiscal(empresa)
      setMensagemConfirmacaoTransfer((empresa as any).mensagem_confirmacao_transfer || null)
      setPreencherPassageiroAuto((empresa as any).preencher_passageiro_automatico ?? false)
      setMostrarResponsavel((empresa as any).tipo_operacao !== 'rota_fixa' && (empresa as any).mostrar_responsavel_motorista === true)
      setMsgMotoristaAvisos(Array.isArray((empresa as any).msg_motorista_avisos) ? (empresa as any).msg_motorista_avisos : [])
      setMsgMotoristaFinal(Array.isArray((empresa as any).msg_motorista_final) ? (empresa as any).msg_motorista_final : [])
      setMsgMotoristaRodape((empresa as any).msg_motorista_rodape !== false)
    }
    if (rts) setRotasOpcoes(rts)
    if (mots) {
      const todos: MotoristaOpcao[] = (mots as any[]).map(m => ({
        ...m,
        veiculos: (m.veiculos_motorista || []).slice().sort((a: any, b: any) => a.ordem - b.ordem),
      }))
      setMotoristasOpcoes(todos.filter(m => m.status === 'ativo'))
      setMotoristasInativos(todos.filter(m => m.status !== 'ativo'))
    }
    if (clientesData) {
      setClientesOpcoes((clientesData as any[]).map(c => ({
        id: c.id,
        tipo: c.tipo,
        label: c.tipo === 'pj' ? (c.nome_fantasia || c.razao_social || 'Sem nome') : (c.nome || 'Sem nome'),
        telefone: c.telefone,
        email: c.email,
        favorito: !!c.favorito,
        raw: c,
      })))
    }
    // Lista e marcador "carregado ate" mudam JUNTOS, no mesmo bloco sincrono.
    // Antes o marcador era gravado antes do await dos reembolsos: o efeito de
    // "buscar passado" rodava no meio, trazia o mes passado, e logo depois
    // este setCorridas substituia a lista so pelas recentes — com o marcador
    // ja dizendo que o passado estava carregado, ele nao voltava mais
    // (Julimar 2026-12-10: fichas do mes passado sumiam apos editar).
    if (corrds) setCorridas(corrds as any)
    setCorridasInicioCarregado(menorPassada ?? agoraISO)

    if (empresa?.tipo_operacao === 'rota_fixa' && mots) {
      const userIds = (mots as any[]).filter(m => m.user_id).map(m => m.user_id as string)
      if (userIds.length > 0) {
        const { data: ags } = await supabase
          .from('agendamentos')
          .select('id, rota_id, motorista_id, nome_passageiro, telefone_passageiro, parada_origem, parada_destino, turno, valor, status, data_viagem, forma_pagamento, observacoes, rua, numero, bairro, municipio, cep, referencia')
          .in('motorista_id', userIds)
          .order('data_viagem', { ascending: false })
          .limit(300)
        if (ags) setAgendamentosRF(ags as AgendamentoRF[])
      }
    }

    setLoading(false)
  }

  function abrirNovaCorrida() {
    setCorridaEditando(null)
    setVoltaIdEditando(null)
    setDuplicandoDe(null)
    setServicoAlvo(null)
    setForm(FORM_VAZIO)
    setEnderecosClienteForm([])
    setErro('')
    setModalAberto(true)
  }

  async function uploadAnexoObservacao(file: File, volta: boolean) {
    const setEnviando = volta ? setEnviandoAnexoObsVolta : setEnviandoAnexoObs
    setEnviando(true)
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'pdf'
      const path = `observacoes/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
      const { error: errUp } = await supabase.storage
        .from('anexos-motorista')
        .upload(path, file, { contentType: file.type, upsert: false })
      if (errUp) throw errUp
      const { data } = supabase.storage.from('anexos-motorista').getPublicUrl(path)
      // Adiciona a url na lista do form; "Trocar" antigo virou "Adicionar
      // outro" (Julimar 2026-11-24).
      setForm(f => volta
        ? { ...f, anexos_observacoes_volta_urls: [...f.anexos_observacoes_volta_urls, data.publicUrl] }
        : { ...f, anexos_observacoes_urls: [...f.anexos_observacoes_urls, data.publicUrl] })
    } catch (err: any) {
      console.error('[anexo observacao]', err)
      setErro('Erro ao enviar o anexo: ' + (err.message || 'tente novamente'))
    } finally {
      setEnviando(false)
    }
  }

  // Diária e Disposição: o destino fica recolhido até o gestor pedir.
  const [destinoAberto, setDestinoAberto] = useState(false)
  useEffect(() => { if (!modalAberto) setDestinoAberto(false) }, [modalAberto])
  // Quem escrevia o serviço nos dois campos (era o jeito) não o vê repetido.
  const destinoDoForm = () => {
    const destino = form.destino.trim()
    return ehPorTempo(form.tipo_servico) && destino.toLowerCase() === form.origem.trim().toLowerCase() ? '' : destino
  }

  // Viagem de ida e volta: um valor só, da viagem inteira. O link público
  // (uma linha com retorno_*) já tinha um campo só e não entra aqui.
  const parNoForm = form.ida_volta && (!corridaEditando || !!voltaIdEditando)
  const valorUnico = parNoForm && form.tipo_servico === 'viagem'
  const precoVoltaForm = valorUnico ? '0' : form.preco_volta
  // Base do % do motorista por trecho: metade do valor da viagem para cada um.
  const precoDoTrecho = () => (lerValor(form.preco) || 0) / (valorUnico ? 2 : 1)

  // O que o cliente já pagou, somando ida e volta quando o pagamento vale para
  // as duas (é assim que o campo aparece no formulário).
  function recebidoNoForm(ida: Corrida, volta: Corrida | null | undefined): string {
    return paraCampo((jaPago(ida) + (volta && pagamentoJunto(ida, volta) ? jaPago(volta) : 0)) || null)
  }

  // Totais do atendimento aberto no formulário, já com os excedentes lançados.
  // `volta` só vem quando o valor recebido vale para os dois trechos.
  function totaisDoForm(): { ida: number; volta: number | null } {
    const soma = (preco: number, extra: number | undefined) => Math.round((preco + (extra || 0)) * 100) / 100
    const ida = lerValor(form.preco), precoVolta = lerValor(precoVoltaForm)
    if (!corridaEditando) return { ida, volta: form.ida_volta ? (precoVoltaForm.trim() ? precoVolta : ida) : null }
    const v = voltaIdEditando ? corridas.find(x => x.id === voltaIdEditando) : null
    return {
      ida: soma(ida, corridaEditando.excedentes?.aplicado?.total),
      volta: !v || !pagamentoJunto(corridaEditando, v) ? null
        : precoVoltaForm.trim() ? soma(precoVolta, v.excedentes?.aplicado?.total) : Number(v.valor) || 0,
    }
  }

  function abrirEditar(c: Corrida, voltaId?: string): void {
    // Quem chama com uma ponta só (filtro da lista escondeu a outra) também
    // precisa abrir ida e volta juntas, senão o total vai parar numa delas.
    if (!voltaId) {
      const outra = corridas.find(x => x.id !== c.id && saoParIdaVolta(c, x))
      if (outra) return outra.data_hora < c.data_hora ? abrirEditar(outra, c.id) : abrirEditar(c, outra.id)
    }
    const rotaExiste = c.rota_id != null && rotasOpcoes.some(r => r.id === c.rota_id)
    // Duas formas de ida-e-volta existirem:
    // 1. PAR — duas linhas separadas em corridas_empresa (agrupadas por
    //    cliente_nome + created_at proximo). voltaId aponta pra outra linha.
    // 2. LINK PUBLICO — uma unica linha com retorno_data/retorno_horario/
    //    retorno_origem/retorno_destino preenchidos.
    // Em ambos os casos, o gestor precisa poder editar os dados da volta.
    const volta = voltaId ? corridas.find(x => x.id === voltaId) : null
    const temRetornoLinkPublico = !volta && !!c.retorno_data
    // Diaria/city tour nao tem volta cobrada a parte. Cinto de seguranca
    // pros registros que ficaram com retorno preenchido (link publico) por
    // causa do bug do toggle (ver o onChange do "Tipo de serviço"). So vale
    // pra esse caso: se existe a LINHA da volta (par de verdade), o form tem
    // que tratar como ida e volta, senao somem o repasse, o motorista, o
    // valor e as observacoes da volta (Julimar 2026-12-10: diaria 6-7/11).
    const tipoSemVolta = ehServicoDispose(c.tipo_servico)
    // Endereco da VOLTA: o form usa os campos *_retorno_*, gravados na linha da
    // IDA. Par antigo (ou criado sem preencher a volta) so tem o endereco na
    // linha da propria volta — sem isto o editar/duplicar mostrava a volta sem
    // endereco (Julimar 2026-11-05). Bloco a bloco: se a ida tem algo no
    // bloco, ele vale; senao vem da linha da volta (o que o motorista ve).
    const idaTemEmbarqueVolta = [c.rua_retorno_embarque, c.numero_retorno_embarque, c.bairro_retorno_embarque,
      c.municipio_retorno_embarque, c.cep_retorno_embarque, c.referencia_retorno_embarque, c.complemento_retorno_embarque].some(Boolean)
    const idaTemDesembarqueVolta = [c.rua_retorno_desembarque, c.numero_retorno_desembarque, c.bairro_retorno_desembarque,
      c.municipio_retorno_desembarque, c.cep_retorno_desembarque, c.referencia_retorno_desembarque, c.complemento_retorno_desembarque].some(Boolean)
    const embVolta = volta && !idaTemEmbarqueVolta
      ? { rua: volta.rua, numero: volta.numero, bairro: volta.bairro, municipio: volta.municipio, cep: volta.cep, referencia: volta.referencia, complemento: volta.complemento }
      : { rua: c.rua_retorno_embarque, numero: c.numero_retorno_embarque, bairro: c.bairro_retorno_embarque, municipio: c.municipio_retorno_embarque, cep: c.cep_retorno_embarque, referencia: c.referencia_retorno_embarque, complemento: c.complemento_retorno_embarque }
    const desVolta = volta && !idaTemDesembarqueVolta
      ? { rua: volta.rua_desembarque, numero: volta.numero_desembarque, bairro: volta.bairro_desembarque, municipio: volta.municipio_desembarque, cep: volta.cep_desembarque, referencia: volta.referencia_desembarque, complemento: volta.complemento_desembarque }
      : { rua: c.rua_retorno_desembarque, numero: c.numero_retorno_desembarque, bairro: c.bairro_retorno_desembarque, municipio: c.municipio_retorno_desembarque, cep: c.cep_retorno_desembarque, referencia: c.referencia_retorno_desembarque, complemento: c.complemento_retorno_desembarque }
    // Valor e repasse gravados ja incluem os excedentes lancados. O form mostra
    // a BASE (o contratado) e o salvar soma de volta o que estava lancado, pra
    // editar outro campo nao apagar nem duplicar os excedentes.
    const r2 = (n: number) => Math.round(n * 100) / 100
    const excIda = c.excedentes?.aplicado
    const excVolta = volta?.excedentes?.aplicado
    const baseValor = r2((Number(c.valor) || 0) - (excIda?.total || 0))
    const baseRepasse = c.valor_repasse_motorista != null ? r2(Number(c.valor_repasse_motorista) - (excIda?.repasse || 0)) : null
    const baseValorVolta = volta ? r2((Number(volta.valor) || 0) - (excVolta?.total || 0)) : null
    const baseRepasseVolta = volta && volta.valor_repasse_motorista != null ? r2(Number(volta.valor_repasse_motorista) - (excVolta?.repasse || 0)) : null
    const cond = c.excedentes?.condicoes
    const num = (n: number | null | undefined) => (n != null ? String(n) : '')
    // Viagem gravada com o valor dividido entre ida e volta: junta tudo.
    const juntar = c.tipo_servico === 'viagem' && volta && Number(volta.valor) > 0
      && volta.status !== 'cancelada' && volta.status !== 'recusada' ? volta : null
    const pagoJunto = juntar ? r2(jaPago(c) + jaPago(juntar)) : 0
    const statusJunto = !juntar ? null : pagoJunto <= 0 ? 'a_receber'
      : pagoJunto >= r2(Number(c.valor) + Number(juntar.valor)) ? 'recebido' : 'parcial'
    setCorridaEditando(c)
    setVoltaIdEditando(voltaId ?? null)
    setDuplicandoDe(null)
    setServicoAlvo(null)
    setForm({
      tipo_servico: c.tipo_servico || 'transfer',
      nome_servico: c.nome_servico || '',
      carga_descricao: c.carga_descricao || '',
      veiculos_extras: [],
      com_passageiro: !!c.passageiro1_nome,
      rota_id: rotaExiste ? c.rota_id! : 'manual',
      origem: c.origem,
      destino: c.destino,
      data: c.data_hora.slice(0, 10),
      horario: c.data_hora.slice(11, 16),
      ida_volta: !!volta || (!tipoSemVolta && temRetornoLinkPublico),
      origem_volta: volta?.origem || c.retorno_origem || '',
      destino_volta: volta?.destino || c.retorno_destino || '',
      data_retorno: volta?.data_hora.slice(0, 10) || c.retorno_data || '',
      horario_retorno: volta?.data_hora.slice(11, 16) || (c.retorno_horario ? c.retorno_horario.slice(0, 5) : ''),
      preco_volta: paraCampo(baseValorVolta),
      observacoes_volta: volta?.observacoes || '',
      motorista_id: c.motorista_id || '',
      cliente_id: c.cliente_id || '',
      cliente_nome: c.cliente_nome,
      cliente_telefone: c.cliente_telefone || '',
      email_solicitante: c.email_solicitante || '',
      passageiro1_nome: c.passageiro1_nome || '',
      passageiro1_telefone: c.passageiro1_telefone || '',
      numero_voo: c.numero_voo || '',
      rua: c.rua || '', numero: c.numero || '', bairro: c.bairro || '', municipio: c.municipio || '', cep: c.cep || '', referencia: c.referencia || '', complemento: c.complemento || '',
      rua_desembarque: c.rua_desembarque || '', numero_desembarque: c.numero_desembarque || '', bairro_desembarque: c.bairro_desembarque || '',
      municipio_desembarque: c.municipio_desembarque || '', cep_desembarque: c.cep_desembarque || '', referencia_desembarque: c.referencia_desembarque || '', complemento_desembarque: c.complemento_desembarque || '',
      rua_retorno_embarque: embVolta.rua || '', numero_retorno_embarque: embVolta.numero || '', bairro_retorno_embarque: embVolta.bairro || '',
      municipio_retorno_embarque: embVolta.municipio || '', cep_retorno_embarque: embVolta.cep || '', referencia_retorno_embarque: embVolta.referencia || '', complemento_retorno_embarque: embVolta.complemento || '',
      rua_retorno_desembarque: desVolta.rua || '', numero_retorno_desembarque: desVolta.numero || '', bairro_retorno_desembarque: desVolta.bairro || '',
      municipio_retorno_desembarque: desVolta.municipio || '', cep_retorno_desembarque: desVolta.cep || '', referencia_retorno_desembarque: desVolta.referencia || '', complemento_retorno_desembarque: desVolta.complemento || '',
      data_termino: c.data_hora_termino ? c.data_hora_termino.slice(0, 10) : '',
      horario_termino: c.data_hora_termino ? c.data_hora_termino.slice(11, 16) : '',
      trajetos: Array.isArray(c.trajetos) ? c.trajetos : [],
      paradas_atendimento: normalizarParadas(c.paradas_atendimento),
      km_inicial: c.km_inicial != null ? String(c.km_inicial) : '',
      km_final: c.km_final != null ? String(c.km_final) : '',
      // KM da volta vem da OUTRA linha do par (voltaId). Se link público
      // ida-e-volta (uma só linha), a volta compartilha os KMs da ida —
      // nesse caso mantém em branco pra não confundir.
      km_inicial_volta: volta && volta.km_inicial != null ? String(volta.km_inicial) : '',
      km_final_volta: volta && volta.km_final != null ? String(volta.km_final) : '',
      passageiros_adicionais: (c.passageiros_adicionais || []).map(p => ({
        nome: p.nome || '', telefone: p.telefone || '', numero_voo: '',
        rua: p.rua || '', numero: p.numero || '', bairro: p.bairro || '', municipio: p.municipio || '', cep: p.cep || '', referencia: p.referencia || '',
        rua_desembarque: p.rua_desembarque || '', numero_desembarque: p.numero_desembarque || '', bairro_desembarque: p.bairro_desembarque || '',
        municipio_desembarque: p.municipio_desembarque || '', cep_desembarque: p.cep_desembarque || '', referencia_desembarque: p.referencia_desembarque || '',
        rua_retorno_embarque: p.rua_retorno_embarque || '', numero_retorno_embarque: p.numero_retorno_embarque || '', bairro_retorno_embarque: p.bairro_retorno_embarque || '',
        municipio_retorno_embarque: p.municipio_retorno_embarque || '', cep_retorno_embarque: p.cep_retorno_embarque || '', referencia_retorno_embarque: p.referencia_retorno_embarque || '',
        rua_retorno_desembarque: p.rua_retorno_desembarque || '', numero_retorno_desembarque: p.numero_retorno_desembarque || '', bairro_retorno_desembarque: p.bairro_retorno_desembarque || '',
        municipio_retorno_desembarque: p.municipio_retorno_desembarque || '', cep_retorno_desembarque: p.cep_retorno_desembarque || '', referencia_retorno_desembarque: p.referencia_retorno_desembarque || '',
      })),
      forma_pagamento: c.forma_pagamento || 'a_definir',
      status_pagamento: statusJunto ?? (c.status_pagamento || (c.status === 'concluida' ? 'recebido' : 'a_receber')),
      valor_recebido: juntar ? paraCampo(pagoJunto || null) : recebidoNoForm(c, volta),
      data_pagamento: c.data_pagamento || '',
      sinal_data: c.sinal_data || (juntar && juntar.sinal_data) || '',
      data_prevista_pagamento: c.data_prevista_pagamento || '',
      preco: paraCampo(juntar ? r2(baseValor + (baseValorVolta || 0)) : baseValor),
      valor_repasse_motorista: paraCampo(baseRepasse != null ? Math.max(0, baseRepasse) : null),
      pagador_repasse: (c.pagador_repasse === 'cliente' ? 'cliente' : 'empresa') as 'empresa' | 'cliente',
      // Repasse da volta sempre com o valor gravado nela. Antes ficava em
      // branco quando igual ao da ida e, no duplicar, parecia que nao tinha
      // copiado (Julimar 2026-11-05). Em branco so quando a volta nao tem.
      tem_motorista2: !!c.motorista2_id,
      motorista2_id: c.motorista2_id || '',
      valor_repasse2: paraCampo(c.valor_repasse_motorista2),
      valor_repasse2_volta: paraCampo(volta?.valor_repasse_motorista2),
      valor_repasse_volta: paraCampo(baseRepasseVolta != null ? Math.max(0, baseRepasseVolta) : null),
      // Motorista da volta: enche se a linha da volta tiver um proprio e for
      // diferente do da ida. Se for igual, fica em branco pra manter a logica
      // "em branco = mesmo da ida". Link publico e uma linha so, nao tem.
      veiculo: '',
      motorista_id_volta: volta && volta.motorista_id && volta.motorista_id !== c.motorista_id
        ? volta.motorista_id
        : '',
      observacoes: c.observacoes || '',
      anexos_observacoes_urls: listarAnexosObservacoes(c),
      anexos_observacoes_volta_urls: listarAnexosObservacoes(volta),
      exc_franquia_horas: num(cond?.franquia_horas),
      exc_franquia_km: num(cond?.franquia_km),
      exc_valor_hora_extra: paraCampo(cond?.valor_hora_extra),
      exc_valor_km: paraCampo(cond?.valor_km_excedente),
      exc_tolerancia_min: num(cond?.tolerancia_min),
      exc_valor_hora_parada: paraCampo(cond?.valor_hora_parada),
      exc_pct_repasse: num(cond?.pct_repasse),
    })
    setEnderecosClienteForm([])
    const cliCad = c.cliente_id ? clientesOpcoes.find(x => x.id === c.cliente_id) : null
    if (c.cliente_telefone || cliCad) carregarEnderecosCliente(c.cliente_telefone || '', cliCad?.raw)
    setErro('')
    setModalAberto(true)
  }

  // Duplicar: abre o form de NOVO atendimento ja preenchido com os dados de
  // um existente (enderecos, solicitante, passageiros, valores, motorista).
  // Pedido Julimar 2026-10-30: refazer o mesmo servico semanas depois, pra
  // outra pessoa, sem redigitar tudo — o "Reativar" reaproveitava a propria
  // ficha e o servico antigo sumia do historico. Reusa o abrirEditar pra
  // preencher e so troca pra modo criacao, limpando o que e de CADA viagem.
  // O original nao e tocado.
  function abrirDuplicar(c: Corrida, voltaId?: string) {
    abrirEditar(c, voltaId)
    setCorridaEditando(null)
    setVoltaIdEditando(null)
    setDuplicandoDe(c.numero_reserva ? String(c.numero_reserva) : `#${c.id.slice(-5).toUpperCase()}`)
    setForm(f => ({
      ...f,
      // Data/horario em branco: o salvar exige preencher, entao a copia
      // nunca sai sem querer na mesma data do original.
      data: '', horario: '', data_retorno: '', horario_retorno: '',
      data_termino: '', horario_termino: '',
      numero_voo: '',
      km_inicial: '', km_final: '', km_inicial_volta: '', km_final_volta: '',
      status_pagamento: 'a_receber', valor_recebido: '', data_pagamento: '', sinal_data: '', data_prevista_pagamento: '',
    }))
  }

  // Mais um veículo para um serviço já criado. A tela mostra só o cartão do
  // veículo novo; o resto do formulário segue preenchido por baixo e serve de base.
  function abrirNovoVeiculo(c: Corrida, volta: Corrida | null) {
    abrirEditar(c, volta?.id)
    setCorridaEditando(null)
    setVoltaIdEditando(null)
    setServicoAlvo({ ids: [c.id, ...(volta ? [volta.id] : [])], grupo_id: c.grupo_id, nome: c.nome_servico || `#${c.numero_reserva || c.id.slice(-5).toUpperCase()}` })
    setForm(f => ({
      ...f,
      motorista_id: '', motorista_id_volta: '', veiculo: '', tem_motorista2: false, motorista2_id: '',
      valor_repasse_motorista: '', valor_repasse_volta: '', valor_repasse2: '', valor_repasse2_volta: '', pagador_repasse: 'empresa',
      preco: '0', preco_volta: '0', carga_descricao: '', com_passageiro: false, veiculos_extras: [{ ...VEICULO_EXTRA_VAZIO }],
      passageiro1_nome: '', passageiro1_telefone: '', numero_voo: '', passageiros_adicionais: [], paradas_atendimento: [],
      km_inicial: '', km_final: '', km_inicial_volta: '', km_final_volta: '',
      status_pagamento: 'a_receber', valor_recebido: '', data_pagamento: '', sinal_data: '',
    }))
  }

  const extrasDoForm = corridaEditando || tipoOperacao === 'rota_fixa' ? [] : form.veiculos_extras
  const motoristasEmOrdem = (() => { const g = agruparFavoritos(motoristasOpcoes, m => m.nome); return [...g.favoritos, ...g.demais] })()
  const valoresExtras = () => extrasDoForm.flatMap(e => valoresDoExtra(e, form.ida_volta, valorUnico))

  function selecionarRota(rotaId: string) {
    if (rotaId === 'manual') {
      setForm(f => ({ ...f, rota_id: 'manual', origem: '', destino: '', preco: '' }))
      return
    }
    if (rotaId === '') {
      setForm(f => ({ ...f, rota_id: '', origem: '', destino: '', preco: '' }))
      return
    }
    const rota = rotasOpcoes.find(r => r.id === rotaId)
    if (rota) {
      const servico = rotaEhServico(rota)
      const eraServico = rotaEhServico(rotasOpcoes.find(r => r.id === form.rota_id))
      setForm(f => {
        // Serviço salvo (diária) já traz o tipo certo; quem está em Disposição,
        // City tour ou Turismo continua no seu. Trocar o serviço por um trajeto
        // desfaz. Par que já existe não muda de tipo: a volta é uma linha real.
        const base = voltaIdEditando ? f
          : servico && !ehServicoDispose(f.tipo_servico) ? { ...f, ...SEM_VOLTA, tipo_servico: 'diaria' }
          : !servico && eraServico && f.tipo_servico === 'diaria' ? { ...f, tipo_servico: 'transfer' }
          : f
        return {
          ...base,
          rota_id: rotaId,
          origem: rota.origem || '',
          destino: servico ? '' : rota.destino || '',
          preco: paraCampo(rota.preco),
        }
      })
    }
  }

  // Busca enderecos ja usados por esse telefone (mesma tabela enderecos_clientes
  // do link publico), ordenados por frequencia — pra sugerir no form interno.
  // Monta o endereco do CADASTRO do cliente numa linha so, no mesmo formato
  // dos enderecos aprendidos — assim os dois aparecem juntos como sugestao.
  function enderecoDoCadastro(raw: any): string {
    if (!raw) return ''
    const ruaNum = [raw.endereco_rua, raw.endereco_numero].filter(Boolean).join(', ')
    const cidade = [raw.endereco_bairro, raw.endereco_cidade].filter(Boolean).join(' — ')
    return [ruaNum, cidade].filter(Boolean).join(' · ')
  }

  // Sugestoes de endereco do cliente. Junta DUAS fontes:
  //   1. O endereco do cadastro dele (Clientes) — disponivel ja no PRIMEIRO
  //      atendimento, sem precisar "ensinar" nada ao sistema
  //   2. Os enderecos aprendidos de atendimentos anteriores (enderecos_clientes)
  // Antes so a fonte 2 existia aqui, entao cliente recem-cadastrado nao tinha
  // sugestao nenhuma e o gestor digitava tudo na mao — reclamacao do Alexandre
  // (AAJP, Curitiba, 2026-08-05): "eu faco o cadastro certinho e ainda tenho
  // que colocar manual os enderecos".
  async function carregarEnderecosCliente(telefone: string, clienteRaw?: any) {
    const tel = telefone.trim()
    const doCadastro = enderecoDoCadastro(clienteRaw)
    if (!tel || !empresaId) {
      setEnderecosClienteForm(doCadastro ? [doCadastro] : [])
      return
    }
    const { data, error } = await supabase
      .from('enderecos_clientes')
      .select('endereco')
      .eq('empresa_id', empresaId)
      .eq('telefone', tel)
      .order('contador', { ascending: false })
      .limit(6)
    if (error) console.error('[enderecos-cliente] falha ao carregar:', error.message)
    const aprendidos = (data || []).map(r => r.endereco)
    // Cadastro primeiro, sem repetir o que ja foi aprendido.
    const lista = doCadastro
      ? [doCadastro, ...aprendidos.filter(e => e !== doCadastro)]
      : aprendidos
    setEnderecosClienteForm(lista)
  }

  // Grava/atualiza o contador de uso de um endereco pra esse telefone —
  // mesma logica do salvarEndereco() do link publico (AgendamentoPublico.tsx).
  async function salvarEnderecoCliente(telefone: string, endereco: string) {
    const tel = telefone.trim()
    const end = endereco.trim()
    if (!tel || !end || !empresaId) return
    try {
      const { data: existing, error: errSel } = await supabase
        .from('enderecos_clientes')
        .select('id, contador')
        .eq('empresa_id', empresaId)
        .eq('telefone', tel)
        .eq('endereco', end)
        .maybeSingle()
      if (errSel) { console.error('[enderecos-cliente] falha ao consultar:', errSel.message); return }
      if (existing) {
        const { error: errUpd } = await supabase.from('enderecos_clientes')
          .update({ contador: (existing.contador || 1) + 1 })
          .eq('id', existing.id)
        if (errUpd) console.error('[enderecos-cliente] falha ao atualizar:', errUpd.message)
      } else {
        const { error: errIns } = await supabase.from('enderecos_clientes').insert({
          empresa_id: empresaId, telefone: tel, endereco: end, contador: 1,
        })
        if (errIns) console.error('[enderecos-cliente] falha ao gravar:', errIns.message)
      }
    } catch (e) {
      console.error('[enderecos-cliente] erro inesperado:', e)
    }
  }

  async function salvar() {
    if (!form.cliente_nome.trim()) { setErro('Nome do solicitante é obrigatório'); return }
    const ehDispose = ehServicoDispose(form.tipo_servico)
    if (ehDispose) {
      if (!form.origem.trim()) { setErro(ehPorTempo(form.tipo_servico) ? 'Escreva o serviço. Exemplo: Diária de 12 horas' : 'Local de início é obrigatório'); return }
      // Se preencheu um dos campos de término, exige o outro
      if ((form.data_termino && !form.horario_termino) || (!form.data_termino && form.horario_termino)) {
        setErro('Preencha data e hora de término, ou deixe os dois em branco'); return
      }
    } else {
      if (!form.origem.trim() || !form.destino.trim()) { setErro('Origem e destino são obrigatórios'); return }
    }
    if (!form.data) { setErro('Data é obrigatória'); return }
    if (!form.horario) { setErro('Horário de saída é obrigatório'); return }
    const preco = lerValor(form.preco)
    if (isNaN(preco) || preco < 0) { setErro('Preço inválido. Exemplo: 1.200,00'); return }
    const usa2 = tipoOperacao !== 'rota_fixa' && !!form.motorista_id && form.tem_motorista2
    if (usa2 && !form.motorista2_id) { setErro('Escolha o 2º motorista ou toque em "Tirar"'); return }
    if (usa2 && (form.motorista2_id === form.motorista_id || (form.ida_volta && form.motorista2_id === form.motorista_id_volta))) {
      setErro('O 2º motorista precisa ser diferente do primeiro'); return
    }
    for (const [nome, texto] of [
      ['Valor da volta', form.ida_volta ? precoVoltaForm : ''],
      ['Valor de repasse', form.valor_repasse_motorista], ['Valor de repasse da volta', form.valor_repasse_volta],
      ...(usa2 ? [['Valor do 2º motorista', form.valor_repasse2], ['Valor do 2º motorista na volta', form.valor_repasse2_volta]] : []),
      ['Valor da hora extra', form.exc_valor_hora_extra], ['Valor do km excedente', form.exc_valor_km], ['Valor da hora parada', form.exc_valor_hora_parada],
    ]) {
      if (texto.trim() && isNaN(lerValor(texto))) { setErro(`${nome} inválido. Exemplo: 1.200,00`); return }
    }
    for (let i = 0; i < extrasDoForm.length; i++) {
      const erroExtra = erroNoExtra(extrasDoForm[i], servicoAlvo ? null : i + 2, form.ida_volta, valorUnico)
      if (erroExtra) { setErro(erroExtra); return }
    }
    // Ninguém dirige dois veículos na mesma hora.
    const naHora = new Map<string, number>()
    const escala: [string, string, number][] = [
      [form.motorista_id, form.horario, 1], [usa2 ? form.motorista2_id : '', form.horario, 1],
      ...extrasDoForm.map((e, i): [string, string, number] => [e.motorista_id, e.horario || form.horario, i + 2]),
    ]
    if (extrasDoForm.length > 0) for (const [mot, hora, n] of escala) {
      if (!mot) continue
      const outro = naHora.get(`${mot} ${hora}`)
      if (outro) { setErro(`O mesmo motorista está nos veículos ${outro} e ${n}, no mesmo horário.`); return }
      naHora.set(`${mot} ${hora}`, n)
    }
    // Sinal: o campo é o total que o cliente pagou. Divide entre ida e volta na
    // proporção de cada uma — copiar o valor cheio para as duas contava em dobro
    // e mostrava "Pago" (Júnior, 2026-12-24). Se nada mudou, `partes` fica null
    // e o que está gravado em cada trecho continua igual.
    let partes: number[] | null = null
    if (form.status_pagamento === 'parcial') {
      const recebido = lerValor(form.valor_recebido)
      if (!(recebido > 0)) { setErro('Escreva quanto o cliente já pagou, ou mude o status para "A receber".'); return }
      const totais = totaisDoForm()
      const extras = valoresExtras()
      const totalPar = totais.ida + (totais.volta ?? 0) + extras.reduce((s, v) => s + v, 0)
      if (recebido >= totalPar) { setErro(`O cliente pagou ${reais(recebido)} e o total é ${reais(totalPar)}. Se já pagou tudo, mude o status para "Recebido".`); return }
      const v = voltaIdEditando ? corridas.find(x => x.id === voltaIdEditando) : null
      const nadaMudou = corridaEditando?.status_pagamento === 'parcial'
        && form.valor_recebido === recebidoNoForm(corridaEditando, v)
        && totais.ida === Number(corridaEditando.valor)
        && (totais.volta == null || totais.volta === Number(v?.valor))
      if (!nadaMudou) partes = dividirPago([totais.ida, ...(totais.volta != null ? [totais.volta] : []), ...extras], recebido)
    }
    if (!corridaEditando && form.ida_volta) {
      if (!form.horario_retorno) { setErro('Horário de retorno é obrigatório'); return }
      if (!(form.origem_volta || form.destino).trim() || !(form.destino_volta || form.origem).trim()) {
        setErro('Origem e destino do retorno são obrigatórios'); return
      }
      const dataRetorno = form.data_retorno || form.data
      if (dataRetorno < form.data) { setErro('A data de retorno não pode ser antes da data de ida'); return }
    }
    if (!empresaId) return

    setSalvando(true)
    setErro('')

    // Recebido = o total do atendimento, incluindo excedentes ja lancados
    // (o campo Preco do form mostra so a base contratada).
    const valorRecebido = form.status_pagamento === 'recebido'
      ? preco + (corridaEditando?.excedentes?.aplicado?.total || 0)
      : form.status_pagamento === 'parcial'
      ? (partes ? partes[0] : Number(corridaEditando?.valor_recebido) || 0)
      : 0

    const hojeStr = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` })()
    const dataPagamento = form.status_pagamento === 'recebido'
      ? (form.data_pagamento || hojeStr)
      : null
    // Sinal: guarda quanto e quando entrou. Quitado não mexe (o sinal continua no
    // mês dele); "a receber" apaga.
    const camposSinal = (valor: number) => form.status_pagamento === 'recebido' ? {}
      : form.status_pagamento === 'parcial' && valor > 0 ? { sinal_valor: valor, sinal_data: form.sinal_data || hojeStr }
      : { sinal_valor: null, sinal_data: null }

    const camposComuns = {
      motorista_id: form.motorista_id || null,
      rota_id: form.rota_id && form.rota_id !== 'manual' ? form.rota_id : null,
      origem: form.origem.trim(),
      destino: destinoDoForm(),
      cliente_nome: form.cliente_nome.trim(),
      cliente_id: form.cliente_id || null,
      cliente_telefone: form.cliente_telefone.trim() || null,
      email_solicitante: form.email_solicitante.trim() || null,
      // Sem passageiro digitado + empresa optou por usar o solicitante como
      // passageiro padrão (toggle em Configurações): copia nome/telefone do
      // solicitante pro passageiro, exatamente como se o gestor tivesse
      // digitado — reaproveita toda a lógica existente (mensagens, ficha,
      // app do motorista) sem precisar duplicar condicional em cada tela.
      nome_servico: form.nome_servico.trim() || null,
      carga_descricao: form.carga_descricao.trim() || null,
      passageiro1_nome: form.passageiro1_nome.trim()
        || (!formDeCarga && preencherPassageiroAuto ? form.cliente_nome.trim() || null : null),
      passageiro1_telefone: form.passageiro1_telefone.trim()
        || (!formDeCarga && preencherPassageiroAuto ? form.cliente_telefone.trim() || null : null),
      numero_voo: form.numero_voo.trim() || null,
      rua: form.rua.trim() || null,
      numero: form.numero.trim() || null,
      bairro: form.bairro.trim() || null,
      municipio: form.municipio.trim() || null,
      cep: form.cep.trim() || null,
      referencia: form.referencia.trim() || null,
      complemento: form.complemento.trim() || null,
      rua_desembarque: form.rua_desembarque.trim() || null,
      numero_desembarque: form.numero_desembarque.trim() || null,
      bairro_desembarque: form.bairro_desembarque.trim() || null,
      municipio_desembarque: form.municipio_desembarque.trim() || null,
      cep_desembarque: form.cep_desembarque.trim() || null,
      referencia_desembarque: form.referencia_desembarque.trim() || null,
      complemento_desembarque: form.complemento_desembarque.trim() || null,
      // Volta estruturada do Passageiro 1 — só grava se ida_volta ativo
      rua_retorno_embarque:         form.ida_volta ? (form.rua_retorno_embarque.trim()         || null) : null,
      numero_retorno_embarque:      form.ida_volta ? (form.numero_retorno_embarque.trim()      || null) : null,
      bairro_retorno_embarque:      form.ida_volta ? (form.bairro_retorno_embarque.trim()      || null) : null,
      municipio_retorno_embarque:   form.ida_volta ? (form.municipio_retorno_embarque.trim()   || null) : null,
      cep_retorno_embarque:         form.ida_volta ? (form.cep_retorno_embarque.trim()         || null) : null,
      referencia_retorno_embarque:  form.ida_volta ? (form.referencia_retorno_embarque.trim()  || null) : null,
      complemento_retorno_embarque: form.ida_volta ? (form.complemento_retorno_embarque.trim() || null) : null,
      rua_retorno_desembarque:         form.ida_volta ? (form.rua_retorno_desembarque.trim()         || null) : null,
      numero_retorno_desembarque:      form.ida_volta ? (form.numero_retorno_desembarque.trim()      || null) : null,
      bairro_retorno_desembarque:      form.ida_volta ? (form.bairro_retorno_desembarque.trim()      || null) : null,
      municipio_retorno_desembarque:   form.ida_volta ? (form.municipio_retorno_desembarque.trim()   || null) : null,
      cep_retorno_desembarque:         form.ida_volta ? (form.cep_retorno_desembarque.trim()         || null) : null,
      referencia_retorno_desembarque:  form.ida_volta ? (form.referencia_retorno_desembarque.trim()  || null) : null,
      complemento_retorno_desembarque: form.ida_volta ? (form.complemento_retorno_desembarque.trim() || null) : null,
      passageiros_adicionais: form.passageiros_adicionais.length > 0
        ? form.passageiros_adicionais.map(p => ({
            nome: p.nome.trim(), telefone: p.telefone.trim(), numero_voo: p.numero_voo.trim() || null,
            rua: p.rua.trim() || null, numero: p.numero.trim() || null, bairro: p.bairro.trim() || null,
            municipio: p.municipio.trim() || null, cep: p.cep.trim() || null, referencia: p.referencia.trim() || null,
            rua_desembarque: p.rua_desembarque.trim() || null, numero_desembarque: p.numero_desembarque.trim() || null,
            bairro_desembarque: p.bairro_desembarque.trim() || null, municipio_desembarque: p.municipio_desembarque.trim() || null,
            cep_desembarque: p.cep_desembarque.trim() || null, referencia_desembarque: p.referencia_desembarque.trim() || null,
            rua_retorno_embarque:         form.ida_volta ? (p.rua_retorno_embarque.trim()         || null) : null,
            numero_retorno_embarque:      form.ida_volta ? (p.numero_retorno_embarque.trim()      || null) : null,
            bairro_retorno_embarque:      form.ida_volta ? (p.bairro_retorno_embarque.trim()      || null) : null,
            municipio_retorno_embarque:   form.ida_volta ? (p.municipio_retorno_embarque.trim()   || null) : null,
            cep_retorno_embarque:         form.ida_volta ? (p.cep_retorno_embarque.trim()         || null) : null,
            referencia_retorno_embarque:  form.ida_volta ? (p.referencia_retorno_embarque.trim()  || null) : null,
            rua_retorno_desembarque:         form.ida_volta ? (p.rua_retorno_desembarque.trim()         || null) : null,
            numero_retorno_desembarque:      form.ida_volta ? (p.numero_retorno_desembarque.trim()      || null) : null,
            bairro_retorno_desembarque:      form.ida_volta ? (p.bairro_retorno_desembarque.trim()      || null) : null,
            municipio_retorno_desembarque:   form.ida_volta ? (p.municipio_retorno_desembarque.trim()   || null) : null,
            cep_retorno_desembarque:         form.ida_volta ? (p.cep_retorno_desembarque.trim()         || null) : null,
            referencia_retorno_desembarque:  form.ida_volta ? (p.referencia_retorno_desembarque.trim()  || null) : null,
          }))
        : null,
      valor: preco,
      tipo_servico: form.tipo_servico,
      // Diária/City Tour: término estimado + trajetos. Outros tipos gravam null.
      data_hora_termino: ehServicoDispose(form.tipo_servico) && form.data_termino && form.horario_termino
        ? `${form.data_termino}T${form.horario_termino}:00`
        : null,
      trajetos: ehServicoDispose(form.tipo_servico) && form.trajetos.some(t => t.trim())
        ? form.trajetos.map(t => t.trim()).filter(Boolean)
        : null,
      // Paradas intermediarias (Transfer / Disposicao multi-parada, Alexandre
      // 2026-12-08). Diaria/city tour/turismo usam `trajetos` livres; o
      // fretamento/excursao e ponto-a-ponto.
      paradas_atendimento: aceitaParadasPlanejadas(form.tipo_servico) && form.paradas_atendimento.length > 0
        ? limparParadas(form.paradas_atendimento)
        : null,
      // KM inicial/final — só faz sentido pra corridas rodadas pelo motorista
      // da empresa (transfer, diária, city tour). Fretamento e excursão usam
      // outra estrutura de quilometragem em cobrancas_empresa.
      km_inicial: (ehTransferOuViagem(form.tipo_servico) || ehServicoDispose(form.tipo_servico)) && form.km_inicial.trim() !== ''
        ? lerNumero(form.km_inicial)
        : null,
      km_final: (ehTransferOuViagem(form.tipo_servico) || ehServicoDispose(form.tipo_servico)) && form.km_final.trim() !== ''
        ? lerNumero(form.km_final)
        : null,
      forma_pagamento: form.forma_pagamento,
      status_pagamento: form.status_pagamento,
      valor_recebido: valorRecebido,
      ...camposSinal(valorRecebido),
      data_pagamento: dataPagamento,
      data_prevista_pagamento: form.data_prevista_pagamento || null,
      valor_repasse_motorista: form.valor_repasse_motorista.trim()
        ? Math.max(0, lerValor(form.valor_repasse_motorista)) || null
        : null,
      pagador_repasse: form.pagador_repasse,
      motorista2_id: usa2 ? form.motorista2_id : null,
      valor_repasse_motorista2: usa2 && form.valor_repasse2.trim() ? lerValor(form.valor_repasse2) || null : null,
      observacoes: form.observacoes.trim() || null,
      // Lista nova de anexos (varios); legacy e zerada pra nao duplicar a
      // referencia — o form ja carregou o valor da legacy pro array na
      // edicao, entao nenhuma url se perde.
      anexos_observacoes_urls: form.anexos_observacoes_urls.length > 0 ? form.anexos_observacoes_urls : null,
      anexo_observacoes_url: null,
    }

    // Repasse da VOLTA do par: campo proprio no form; em branco = mesmo valor
    // da ida. Antes a edicao so gravava o repasse na ida e a volta ficava sem
    // (Julimar 2026-11-01: "repasses nao contemplados na ida e volta").
    const repasseVoltaTrim = form.valor_repasse_volta.trim()
    const repasseVolta = repasseVoltaTrim
      ? Math.max(0, lerValor(repasseVoltaTrim)) || null
      : camposComuns.valor_repasse_motorista
    const repasse2Volta = usa2 && form.valor_repasse2_volta.trim()
      ? lerValor(form.valor_repasse2_volta) || null
      : camposComuns.valor_repasse_motorista2

    // Condicoes de excedente desta contratacao (Julimar 2026-11-19). Tudo vazio
    // = atendimento sem excedente. O que ja foi lancado (aplicado) e preservado
    // e continua somado no valor/repasse — o form trabalha com a base.
    const r2 = (n: number) => Math.round(n * 100) / 100
    const numOuNull = (s: string) => {
      const v = lerNumero(s)
      return isNaN(v) || v < 0 ? null : v
    }
    const condicoesExc: CondicoesExcedente = {
      franquia_horas: numOuNull(form.exc_franquia_horas),
      franquia_km: numOuNull(form.exc_franquia_km),
      valor_hora_extra: numOuNull(form.exc_valor_hora_extra),
      valor_km_excedente: numOuNull(form.exc_valor_km),
      tolerancia_min: numOuNull(form.exc_tolerancia_min),
      valor_hora_parada: numOuNull(form.exc_valor_hora_parada),
      // Porcentagem não tem milhar: 33.333 é 33,3%.
      pct_repasse: (() => { const v = parseFloat(form.exc_pct_repasse.replace(',', '.')); return isNaN(v) || v < 0 ? null : v })(),
    }
    const usaExcedente = Object.values(condicoesExc).some(v => v != null)
    const montarExcedentes = (aplicado: Excedentes['aplicado']): Excedentes | null =>
      usaExcedente || aplicado ? { condicoes: usaExcedente ? condicoesExc : null, aplicado: aplicado ?? null } : null

    // Endereços da VOLTA, mapeados pra linha da volta do par. O form guarda
    // o embarque/desembarque da volta nos campos *_retorno_*, que gravam nas
    // colunas retorno_* da linha da IDA — mas a ficha da volta e o app do
    // motorista leem rua/rua_desembarque da PRÓPRIA linha da volta. Sem esse
    // mapeamento a volta ficava com o endereço da ida (copiado no insert) e
    // qualquer correção do gestor não chegava nela. Só sobrescreve um bloco
    // quando o gestor preencheu algo nele — form em branco não apaga o que
    // já está gravado.
    function enderecosDaVoltaDoPar(): Record<string, string | null> {
      const out: Record<string, string | null> = {}
      const emb = {
        rua: form.rua_retorno_embarque, numero: form.numero_retorno_embarque, bairro: form.bairro_retorno_embarque,
        municipio: form.municipio_retorno_embarque, cep: form.cep_retorno_embarque,
        referencia: form.referencia_retorno_embarque, complemento: form.complemento_retorno_embarque,
      }
      if (Object.values(emb).some(v => v.trim())) {
        for (const [k, v] of Object.entries(emb)) out[k] = v.trim() || null
      }
      const des = {
        rua_desembarque: form.rua_retorno_desembarque, numero_desembarque: form.numero_retorno_desembarque,
        bairro_desembarque: form.bairro_retorno_desembarque, municipio_desembarque: form.municipio_retorno_desembarque,
        cep_desembarque: form.cep_retorno_desembarque, referencia_desembarque: form.referencia_retorno_desembarque,
        complemento_desembarque: form.complemento_retorno_desembarque,
      }
      if (Object.values(des).some(v => v.trim())) {
        for (const [k, v] of Object.entries(des)) out[k] = v.trim() || null
      }
      return out
    }

    if (corridaEditando) {
      const novoDataHora = `${form.data}T${form.horario}:00`
      const updateFields: Record<string, unknown> = {
        ...camposComuns,
        data_hora: novoDataHora,
      }
      // Excedentes ja lancados continuam somados (o form mostrou a base).
      const aplicadoIda = corridaEditando.excedentes?.aplicado ?? null
      updateFields.excedentes = montarExcedentes(aplicadoIda)
      if (aplicadoIda) {
        updateFields.valor = r2(preco + aplicadoIda.total)
        updateFields.valor_repasse_motorista = r2((Number(camposComuns.valor_repasse_motorista) || 0) + aplicadoIda.repasse) || null
      }
      // Se o gestor moveu o horario pra FUTURO e a corrida estava 'em_andamento'
      // sem KM inicial preenchido (ou seja, so entrou em em_andamento pela
      // auto-transicao no /empresa/page.tsx quando dava a hora), volta pra
      // 'confirmada'. Se o motorista ja preencheu KM inicial, ele iniciou de
      // verdade — nao mexemos no status.
      if (corridaEditando.status === 'em_andamento' && corridaEditando.km_inicial == null) {
        const novoTs = new Date(novoDataHora).getTime()
        if (novoTs > Date.now()) {
          updateFields.status = 'confirmada'
        }
      }
      // O serviço e quem contratou são os mesmos em todos os veículos.
      if (corridaEditando.grupo_id) {
        const doServico = {
          nome_servico: camposComuns.nome_servico, cliente_nome: camposComuns.cliente_nome, cliente_id: camposComuns.cliente_id,
          cliente_telefone: camposComuns.cliente_telefone, email_solicitante: camposComuns.email_solicitante,
        }
        if (Object.entries(doServico).some(([k, v]) => (v || null) !== ((corridaEditando as any)[k] || null))) {
          const { error: erroGrupo } = await supabase.from('corridas_empresa').update(doServico).eq('grupo_id', corridaEditando.grupo_id)
          if (erroGrupo) { setErro('Erro ao salvar: ' + erroGrupo.message); setSalvando(false); return }
        }
      }
      // Se e edicao de corrida do link publico com ida-volta (uma so linha
      // com retorno_*), atualiza os campos retorno_* na mesma corrida.
      // Distinguimos do PAR pelo voltaIdEditando: se e null e ida_volta e true,
      // e link publico.
      if (!voltaIdEditando && form.ida_volta) {
        updateFields.retorno_data = form.data_retorno || null
        updateFields.retorno_horario = form.horario_retorno || null
        updateFields.retorno_origem = form.origem_volta.trim() || null
        updateFields.retorno_destino = form.destino_volta.trim() || null
      }
      // Se motorista mudou vs valor anterior, notifica o novo motorista.
      // Detecta antes do update pra saber se é atribuição inicial ou troca.
      const motoristaMudou = !!camposComuns.motorista_id &&
        camposComuns.motorista_id !== corridaEditando.motorista_id

      // Motorista novo começa sem confirmação — a do anterior não vale.
      if (camposComuns.motorista_id !== corridaEditando.motorista_id) {
        updateFields.motorista_visto_em = null
        updateFields.motorista_confirmado_em = null
      }
      // Trocou o 2º motorista: a baixa era do anterior.
      const motorista2Mudou = camposComuns.motorista2_id !== (corridaEditando.motorista2_id ?? null)
      const zeraBaixa2 = { repasse2_status: null, repasse2_data_pago: null, repasse2_forma_pagamento: null }
      if (motorista2Mudou) Object.assign(updateFields, zeraBaixa2)

      // Se motorista mudou (ou nunca teve veiculo definido pra esse
      // motorista — ex: atendimento criado por aqui, que nao tem campo de
      // veiculo), assume o primeiro veiculo cadastrado dele como padrao, sem
      // sobrescrever uma escolha explicita ja feita na ficha. Pedido Julimar
      // 2026-08-13: motorista ja aparecer com o carro dele.
      if (camposComuns.motorista_id) {
        if (motoristaMudou || !corridaEditando.veiculo_atribuido) {
          const padrao = veiculosDoMotorista(camposComuns.motorista_id as string)[0]
          if (padrao) updateFields.veiculo_atribuido = padrao
        }
      } else if (corridaEditando.motorista_id) {
        updateFields.veiculo_atribuido = null
      }

      const { error } = await supabase
        .from('corridas_empresa')
        .update(updateFields)
        .eq('id', corridaEditando.id)

      if (error) {
        setErro('Erro ao salvar: ' + error.message)
        setSalvando(false)
        return
      }

      if (motoristaMudou && camposComuns.motorista_id) {
        notificarMotoristaAtribuido(
          camposComuns.motorista_id as string,
          corridaEditando.id,
          camposComuns.origem as string,
          camposComuns.destino as string,
          updateFields.data_hora as string,
          camposComuns.tipo_servico as string | null,
        )
      }
      if (motorista2Mudou && camposComuns.motorista2_id) {
        notificarMotoristaAtribuido(
          camposComuns.motorista2_id, corridaEditando.id, camposComuns.origem as string,
          camposComuns.destino as string, updateFields.data_hora as string, camposComuns.tipo_servico as string | null,
        )
      }
      // Reagenda o lembrete sempre que editar — horario ou motorista podem
      // ter mudado, e o lembrete antigo apontaria pro dado errado.
      agendarLembrete(corridaEditando.id)

      // Se editando um par, atualiza os campos compartilhados na corrida de volta
      // + os campos especificos da volta (origem, destino, data, hora, valor,
      // observacoes) quando o usuario editar eles no formulario.
      if (voltaIdEditando) {
        const precoVoltaNum = lerValor(precoVoltaForm)
        // Motorista da volta: campo proprio no form; em branco = mesmo da ida.
        // Antes a edicao SEMPRE sobrescrevia com o motorista da ida — par com
        // motoristas diferentes ficava com um so apos o save (cliente do
        // 19 98124-0699, 2026-11-21).
        const motoristaVoltaId = (form.motorista_id_volta.trim() || (camposComuns.motorista_id as string | null) || null)
        const voltaOriginal = corridas.find(x => x.id === voltaIdEditando)
        const motoristaVoltaMudou = !!voltaOriginal && (motoristaVoltaId !== (voltaOriginal.motorista_id ?? null))
        // Dados de IDENTIDADE do atendimento — são os mesmos nas duas pontas
        // (é a mesma pessoa viajando) e a criação do par já copia todos eles
        // pra volta. A edição só propagava motorista/solicitante/forma de
        // pagamento: se o gestor corrigia o passageiro, o cliente vinculado,
        // o e-mail ou o voo, a volta ficava com o dado ERRADO antigo
        // (Julimar 2026-09-21: "editei e só aceitou a ida"). Financeiro
        // (status/valor recebido/repasse), KM e observações continuam por
        // ponta — cada linha tem os seus.
        const updateVolta: Record<string, unknown> = {
          motorista_id: motoristaVoltaId,
          cliente_nome: camposComuns.cliente_nome,
          cliente_telefone: camposComuns.cliente_telefone,
          forma_pagamento: camposComuns.forma_pagamento,
          rota_id: camposComuns.rota_id,
          cliente_id: camposComuns.cliente_id,
          email_solicitante: camposComuns.email_solicitante,
          nome_servico: camposComuns.nome_servico,
          carga_descricao: camposComuns.carga_descricao,
          passageiro1_nome: camposComuns.passageiro1_nome,
          passageiro1_telefone: camposComuns.passageiro1_telefone,
          numero_voo: camposComuns.numero_voo,
          passageiros_adicionais: camposComuns.passageiros_adicionais,
          tipo_servico: camposComuns.tipo_servico,
          valor_repasse_motorista: repasseVolta,
          motorista2_id: camposComuns.motorista2_id,
          valor_repasse_motorista2: repasse2Volta,
          ...(voltaOriginal && camposComuns.motorista2_id !== (voltaOriginal.motorista2_id ?? null) ? zeraBaixa2 : {}),
          // Mesma regra do repasse: pagador vale pro par inteiro (Alexandre
          // 2026-12-08). Se o cliente paga direto na ida, paga direto na volta.
          pagador_repasse: form.pagador_repasse,
          // Previsao de recebimento vale pro par inteiro (mesmo cliente pagando
          // pelos dois trechos). Julimar 2026-11-28: as voltas ficaram sem o
          // selo "Receber até ..." porque na criacao herdavam, mas na edicao
          // ninguem propagava este campo pra volta.
          data_prevista_pagamento: camposComuns.data_prevista_pagamento,
          ...enderecosDaVoltaDoPar(),
        }
        // Se trocou o motorista da volta: a confirmacao do motorista anterior
        // nao vale mais e o veiculo-padrao passa a ser o do motorista novo
        // (so sobrescreve veiculo quando o motorista mudou OU a volta ainda
        // nao tinha veiculo).
        if (motoristaVoltaMudou) {
          updateVolta.motorista_visto_em = null
          updateVolta.motorista_confirmado_em = null
          if (motoristaVoltaId) {
            const padrao = veiculosDoMotorista(motoristaVoltaId)[0]
            if (padrao) updateVolta.veiculo_atribuido = padrao
          } else {
            updateVolta.veiculo_atribuido = null
          }
        }
        // Se o usuario alterou os dados da volta no form, propaga na volta
        if (form.origem_volta.trim()) updateVolta.origem = form.origem_volta.trim()
        if (form.destino_volta.trim()) updateVolta.destino = form.destino_volta.trim()
        if (form.data_retorno && form.horario_retorno) {
          updateVolta.data_hora = `${form.data_retorno}T${form.horario_retorno}:00`
        }
        if (!isNaN(precoVoltaNum) && precoVoltaForm.trim() !== '') {
          updateVolta.valor = precoVoltaNum
        }
        updateVolta.observacoes = form.observacoes_volta.trim() || null
        // Mesmo padrao do bloco da ida: grava o array e zera a legacy.
        updateVolta.anexos_observacoes_urls = form.anexos_observacoes_volta_urls.length > 0 ? form.anexos_observacoes_volta_urls : null
        updateVolta.anexo_observacoes_url = null

        // Excedentes da volta: mesmas condicoes da contratacao; o que ja foi
        // lancado na volta continua somado no valor/repasse dela.
        const aplicadoVolta = corridas.find(x => x.id === voltaIdEditando)?.excedentes?.aplicado ?? null
        updateVolta.excedentes = montarExcedentes(aplicadoVolta)
        if (aplicadoVolta) {
          if (typeof updateVolta.valor === 'number') updateVolta.valor = r2(updateVolta.valor + aplicadoVolta.total)
          updateVolta.valor_repasse_motorista = r2((Number(updateVolta.valor_repasse_motorista) || 0) + aplicadoVolta.repasse) || null
        }

        // Pagamento: o "Status do pagamento" do form vale pro atendimento
        // inteiro, mas so gravava na ida — a volta ficava "a receber" no
        // financeiro pra sempre (Julimar 2026-10-29). So propaga quando o
        // gestor MUDOU o status nesta edicao: corrigir o endereco de um par
        // com so a ida paga nao pode marcar a volta como recebida sozinho.
        // 'parcial' divide o que o cliente pagou entre as duas (ver `partes`).
        const statusPagOriginal = corridaEditando.status_pagamento || (corridaEditando.status === 'concluida' ? 'recebido' : 'a_receber')
        if (partes && partes.length === 2) {
          updateVolta.status_pagamento = 'parcial'
          updateVolta.valor_recebido = partes[1]
          updateVolta.data_pagamento = null
          Object.assign(updateVolta, camposSinal(partes[1]))
        } else if (form.status_pagamento === 'parcial' && voltaOriginal?.status_pagamento === 'parcial') {
          // Mudou só a data do sinal: vale para os dois trechos.
          Object.assign(updateVolta, camposSinal(Number(voltaOriginal.valor_recebido) || 0))
        }
        if (form.status_pagamento !== statusPagOriginal) {
          if (form.status_pagamento === 'recebido') {
            const valorVolta = updateVolta.valor ?? corridas.find(x => x.id === voltaIdEditando)?.valor
            updateVolta.status_pagamento = 'recebido'
            updateVolta.valor_recebido = Number(valorVolta) || 0
            updateVolta.data_pagamento = dataPagamento
          } else if (form.status_pagamento === 'a_receber') {
            updateVolta.status_pagamento = 'a_receber'
            updateVolta.valor_recebido = 0
            updateVolta.data_pagamento = null
            Object.assign(updateVolta, camposSinal(0))
          }
        }

        // Valor único: a volta acompanha o pagamento da viagem inteira. O
        // status dela importa porque o lucro desconta o repasse das recebidas.
        if (valorUnico && !aplicadoVolta) {
          updateVolta.status_pagamento = form.status_pagamento
          updateVolta.valor_recebido = 0
          updateVolta.data_pagamento = dataPagamento
          Object.assign(updateVolta, { sinal_valor: null, sinal_data: null })
        }

        // KM da volta independentes da ida. Só grava se cliente digitou
        // valor válido; se em branco, grava null pra permitir limpar campo.
        const kmIVoltaTrim = form.km_inicial_volta.trim()
        const kmFVoltaTrim = form.km_final_volta.trim()
        const kmIVoltaNum = lerNumero(kmIVoltaTrim)
        const kmFVoltaNum = lerNumero(kmFVoltaTrim)
        updateVolta.km_inicial = kmIVoltaTrim && !isNaN(kmIVoltaNum) ? kmIVoltaNum : null
        updateVolta.km_final   = kmFVoltaTrim && !isNaN(kmFVoltaNum) ? kmFVoltaNum : null

        const { error: erroVolta } = await supabase
          .from('corridas_empresa')
          .update(updateVolta)
          .eq('id', voltaIdEditando)

        if (erroVolta) {
          setErro('Erro ao salvar corrida de volta: ' + erroVolta.message)
          setSalvando(false)
          return
        }
        agendarLembrete(voltaIdEditando)

        // Se o motorista da volta e DIFERENTE do da ida e mudou, notifica ele.
        // Mesmo motorista pras duas pontas ja foi notificado na parte da ida
        // (motoristaMudou), ou nao mudou e nao precisa de novo push.
        if (motoristaVoltaMudou && motoristaVoltaId && motoristaVoltaId !== camposComuns.motorista_id) {
          const dataHoraVolta = (updateVolta.data_hora as string) ?? voltaOriginal?.data_hora
          notificarMotoristaAtribuido(
            motoristaVoltaId,
            voltaIdEditando,
            (updateVolta.origem as string) ?? voltaOriginal?.origem ?? '',
            (updateVolta.destino as string) ?? voltaOriginal?.destino ?? '',
            dataHoraVolta ?? '',
            camposComuns.tipo_servico as string | null,
          )
        }
      }
    } else {
      // Nova corrida nasce como 'confirmada'. Não amarra status ao pagamento
      // (o cliente pode pagar antecipado sem que o serviço tenha rolado ainda).
      // O gestor promove pra concluida manualmente no botão "✓ Marcar como
      // Concluído" da ficha quando o serviço acabar.
      // Motorista ja atribuido na criacao? Assume o primeiro veiculo
      // cadastrado dele como padrao (o form grande nao tem campo de
      // veiculo). Pedido Julimar 2026-08-13.
      const veiculoPadraoNovo = form.veiculo || (camposComuns.motorista_id
        ? (veiculosDoMotorista(camposComuns.motorista_id as string)[0] ?? null)
        : null)
      // Atendimento novo (ou duplicado) leva so as condicoes de excedente —
      // nada lancado ainda. A volta herda as mesmas condicoes pelo spread.
      const base = { empresa_id: empresaId, status: 'confirmada', ...camposComuns, veiculo_atribuido: veiculoPadraoNovo, excedentes: montarExcedentes(null) }
      // Par ida-volta ganha um id compartilhado — é o que amarra as duas
      // linhas de verdade, em vez de deixar a tela adivinhar depois pelo
      // horário em que foram criadas (ver saoParIdaVolta).
      const criaPar = form.ida_volta && !!form.horario_retorno
      const parId = criaPar ? novoParId() : null
      const registros: typeof base[] = [
        { ...base, par_id: parId, data_hora: `${form.data}T${form.horario}:00` } as any,
      ]

      if (criaPar) {
        const precoVolta = lerValor(precoVoltaForm)
        // Motorista da volta na criacao: em branco = mesmo da ida; preenchido
        // = motorista proprio da volta. Veiculo-padrao segue o motorista de
        // cada ponta.
        const motoristaVoltaId = form.motorista_id_volta.trim() || camposComuns.motorista_id || null
        const veiculoPadraoVolta = motoristaVoltaId && motoristaVoltaId !== camposComuns.motorista_id
          ? (veiculosDoMotorista(motoristaVoltaId as string)[0] ?? null)
          : veiculoPadraoNovo
        registros.push({
          ...base,
          par_id: parId,
          data_hora: `${form.data_retorno || form.data}T${form.horario_retorno}:00`,
          origem: (form.origem_volta || form.destino).trim(),
          destino: (form.destino_volta || form.origem).trim(),
          valor: isNaN(precoVolta) ? preco : precoVolta,
          valor_recebido: form.status_pagamento === 'recebido' ? (isNaN(precoVolta) ? preco : precoVolta) : partes?.[1] ?? 0,
          ...camposSinal(partes?.[1] ?? 0),
          motorista_id: motoristaVoltaId,
          veiculo_atribuido: veiculoPadraoVolta,
          valor_repasse_motorista: repasseVolta,
          valor_repasse_motorista2: repasse2Volta,
          observacoes: form.observacoes_volta.trim() || null,
          anexos_observacoes_urls: form.anexos_observacoes_volta_urls.length > 0 ? form.anexos_observacoes_volta_urls : null,
          anexo_observacoes_url: null,
          // Endereço de embarque/desembarque da VOLTA na própria linha da
          // volta (antes ficava com o da ida, copiado do base).
          ...enderecosDaVoltaDoPar(),
        } as any)
      }

      // Cada veículo a mais vira a sua própria ida (e volta), ligada pelo grupo_id.
      const porVeiculo = registros.length
      const primeiros = [...registros]
      extrasDoForm.forEach((e, i) => {
        const mot = motoristasOpcoes.find(m => m.id === e.motorista_id)
        const linhas = linhasDoExtra(primeiros, e, {
          parId: criaPar ? novoParId() : null, valorUnico, porTempo: ehPorTempo(form.tipo_servico),
          veiculo: e.veiculo || veiculosDoMotorista(e.motorista_id)[0] || null,
          pctRepasse: mot && mot.modo_repasse !== 'valor_fixo' ? mot.percentual_repasse : null,
          passageiroPadrao: preencherPassageiroAuto
            ? { nome: form.cliente_nome.trim() || null, telefone: form.cliente_telefone.trim() || null }
            : { nome: null, telefone: null },
        }).map((l, trecho) => {
          const parte = partes?.[porVeiculo * (i + 1) + trecho] ?? 0
          return { ...l, valor_recebido: form.status_pagamento === 'recebido' ? l.valor : parte, ...camposSinal(parte) }
        })
        registros.push(...(linhas as any[]))
      })
      // Vindo da ficha, o primeiro veículo já existe: grava só o novo.
      if (servicoAlvo) registros.splice(0, porVeiculo)
      if (servicoAlvo || extrasDoForm.length > 0) {
        const grupoId = servicoAlvo?.grupo_id ?? novoParId()
        registros.forEach(r => { (r as any).grupo_id = grupoId })
        if (servicoAlvo && !servicoAlvo.grupo_id) {
          const { error: erroGrupo } = await supabase.from('corridas_empresa').update({ grupo_id: grupoId }).in('id', servicoAlvo.ids)
          if (erroGrupo) { setErro('Erro ao salvar: ' + erroGrupo.message); setSalvando(false); return }
          // Se o salvar abaixo falhar, a nova tentativa usa o mesmo grupo.
          setServicoAlvo({ ...servicoAlvo, grupo_id: grupoId })
        }
      }

      const { data: inseridos, error } = await supabase
        .from('corridas_empresa').insert(registros).select('id, motorista_id, origem, destino, data_hora, tipo_servico')

      if (error) {
        setErro('Erro ao salvar: ' + error.message)
        setSalvando(false)
        return
      }

      // Se criou já com motorista atribuído, notifica pra corrida da ida.
      // Volta (segundo registro) só notifica se o motorista dela é DIFERENTE —
      // par com o mesmo motorista evita 2 pushes consecutivos do mesmo cara.
      const idaInserida = inseridos?.[0]
      const voltaInserida = criaPar ? inseridos?.[1] : undefined
      if (idaInserida?.motorista_id) {
        notificarMotoristaAtribuido(
          idaInserida.motorista_id as string,
          idaInserida.id as string,
          idaInserida.origem as string,
          idaInserida.destino as string,
          idaInserida.data_hora as string,
          idaInserida.tipo_servico as string | null,
        )
      }
      if (idaInserida && camposComuns.motorista2_id) {
        notificarMotoristaAtribuido(
          camposComuns.motorista2_id, idaInserida.id as string, idaInserida.origem as string,
          idaInserida.destino as string, idaInserida.data_hora as string, idaInserida.tipo_servico as string | null,
        )
      }
      if (voltaInserida?.motorista_id && voltaInserida.motorista_id !== idaInserida?.motorista_id) {
        notificarMotoristaAtribuido(
          voltaInserida.motorista_id as string,
          voltaInserida.id as string,
          voltaInserida.origem as string,
          voltaInserida.destino as string,
          voltaInserida.data_hora as string,
          voltaInserida.tipo_servico as string | null,
        )
      }
      // Motoristas dos outros veículos: um aviso para cada um.
      const jaAvisados = new Set([idaInserida?.motorista_id, camposComuns.motorista2_id, voltaInserida?.motorista_id])
      for (const r of (inseridos || []).slice(porVeiculo)) {
        if (!r.motorista_id || jaAvisados.has(r.motorista_id)) continue
        jaAvisados.add(r.motorista_id)
        notificarMotoristaAtribuido(r.motorista_id, r.id, r.origem, r.destino, r.data_hora, r.tipo_servico)
      }
      // Agenda lembrete pra cada registro criado (ida e, se houver, volta —
      // sao atendimentos em horarios diferentes, cada um merece seu aviso).
      ;(inseridos || []).forEach((reg: any) => { if (reg?.id) agendarLembrete(reg.id) })

      if (!servicoAlvo && form.rota_id === 'manual' && !(ehServicoDispose(form.tipo_servico) && !destinoDoForm())) {
        setRotaManualParaSalvar({ origem: form.origem.trim(), destino: form.destino.trim(), preco })
      }
    }

    // Guarda os enderecos usados pra esse telefone — proxima vez que esse
    // cliente for selecionado, aparecem como sugestao rapida (embarque e
    // desembarque, inclusive invertidos, sem precisar duplicar cadastro).
    const telSalvar = form.cliente_telefone.trim()
    if (telSalvar) {
      // Em Diária e Disposição a origem é o nome do serviço, não um endereço.
      if (!ehPorTempo(form.tipo_servico)) await salvarEnderecoCliente(telSalvar, form.origem)
      if (destinoDoForm()) await salvarEnderecoCliente(telSalvar, form.destino)
      if (form.ida_volta) {
        if (form.origem_volta.trim()) await salvarEnderecoCliente(telSalvar, form.origem_volta)
        if (form.destino_volta.trim()) await salvarEnderecoCliente(telSalvar, form.destino_volta)
      }
    }

    setSalvando(false)
    setModalAberto(false)
    carregarDados()
  }

  async function salvarRotaManual() {
    if (!rotaManualParaSalvar || !empresaId) return
    await supabase.from('rotas_empresa').insert({
      empresa_id: empresaId,
      origem: rotaManualParaSalvar.origem,
      destino: rotaManualParaSalvar.destino,
      preco: rotaManualParaSalvar.preco,
    })
    setRotaManualParaSalvar(null)
    carregarDados()
  }

  // Dispara push notification pro motorista quando o gestor atribui uma
  // corrida a ele. Fire-and-forget — se falhar não trava o fluxo do salvar.
  async function notificarMotoristaAtribuido(motoristasEmpresaId: string, corridaId: string, origem: string, destino: string, dataHora: string, tipoServico: string | null) {
    if (motoristaSemApp(motoristasEmpresaId)) return
    const headers = await cabecalhoComLogin()
    fetch('/api/notificar-motorista', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        motoristas_empresa_id: motoristasEmpresaId,
        corrida_id: corridaId,
        origem, destino, data_hora: dataHora, tipo_servico: tipoServico,
      }),
    }).catch(e => console.error('notificar-motorista falhou:', e))
  }

  // Atribui/troca motorista na ficha aberta, salvando na hora + notificando
  // o novo motorista via push. Fluxo: gestor abre ficha, muda motorista no
  // seletor inline, clica em Salvar sem precisar entrar em ✏️ Editar nem
  // "Iniciar corrida".
  async function atribuirMotoristaInline(c: Corrida, novoMotoristaId: string, novoVeiculo: string = '') {
    if (novoMotoristaId === (c.motorista_id ?? '') && novoVeiculo === (c.veiculo_atribuido ?? '')) return
    if (novoMotoristaId && novoMotoristaId === c.motorista2_id) { alert('Este já é o 2º motorista deste atendimento. Para trocar os dois, toque em Editar.'); return }
    setConfirmandoFicha(true)
    const motoristaNovo = motoristasOpcoes.find(m => m.id === novoMotoristaId) ?? null
    const motoristaMudou = !!novoMotoristaId && novoMotoristaId !== c.motorista_id
    // Trocou de motorista? A confirmação do anterior não vale pro novo —
    // senão o gestor veria "confirmado" de alguém que nem sabe da corrida.
    const zeraConfirmacao = motoristaMudou || !novoMotoristaId
    await supabase.from('corridas_empresa')
      .update({
        motorista_id: novoMotoristaId || null,
        veiculo_atribuido: novoVeiculo || null,
        ...(zeraConfirmacao ? { motorista_visto_em: null, motorista_confirmado_em: null } : {}),
      })
      .eq('id', c.id)
    const limpezaLocal = zeraConfirmacao ? { motorista_visto_em: null, motorista_confirmado_em: null } : {}
    setCorridas(prev => prev.map(x => x.id === c.id ? {
      ...x,
      motorista_id: novoMotoristaId || null,
      veiculo_atribuido: novoVeiculo || null,
      ...limpezaLocal,
      motoristas_empresa: motoristaNovo ? { nome: motoristaNovo.nome } : null,
    } : x))
    // Atualiza corridaFicha OU voltaDaFicha, dependendo de qual ponta foi
    // acionada — permite motorista diferente na ida e na volta.
    setCorridaFicha(prev => prev && prev.id === c.id ? {
      ...prev,
      motorista_id: novoMotoristaId || null,
      veiculo_atribuido: novoVeiculo || null,
      motoristas_empresa: motoristaNovo ? { nome: motoristaNovo.nome } : null,
    } : prev)
    setVoltaDaFicha(prev => prev && prev.id === c.id ? {
      ...prev,
      motorista_id: novoMotoristaId || null,
      veiculo_atribuido: novoVeiculo || null,
      motoristas_empresa: motoristaNovo ? { nome: motoristaNovo.nome } : null,
    } : prev)
    if (motoristaMudou) {
      notificarMotoristaAtribuido(
        novoMotoristaId, c.id, c.origem, c.destino, c.data_hora, c.tipo_servico,
      )
    }
    // Trocou o motorista: reagenda o lembrete pro novo (e cancela o do antigo).
    agendarLembrete(c.id)
    setConfirmandoFicha(false)
  }

  async function cancelarCorrida(ids: string[]) {
    for (const id of ids) {
      await supabase.from('corridas_empresa').update({ status: 'cancelada' }).eq('id', id)
    }
    setCorridas(prev => prev.map(c => ids.includes(c.id) ? { ...c, status: 'cancelada' } : c))
    // Cancela os lembretes agendados — sem isso o motorista receberia aviso
    // de um atendimento que nao existe mais.
    ids.forEach(id => agendarLembrete(id))
  }

  const doMesmoServico = (c: Corrida) => c.grupo_id ? corridas.filter(x => x.grupo_id === c.grupo_id) : []

  // Devolve true se abriu a pergunta "só este ou todos".
  function perguntarQuaisCancelar(ids: string[], soIda?: string): boolean {
    const alvo = corridas.find(c => c.id === ids[0])
    const abertos = alvo ? doMesmoServico(alvo).filter(c => c.status === 'confirmada' || c.status === 'pendente') : []
    // O outro trecho do mesmo veículo não conta como outro veículo.
    if (!alvo || !abertos.some(c => !ids.includes(c.id) && !saoParIdaVolta(alvo, c))) return false
    setCancelarVeiculo({ ids, todos: Array.from(new Set([...ids, ...abertos.map(c => c.id)])), qtd: agruparPares(abertos).length, soIda })
    return true
  }

  // Adiciona um trajeto na corrida aberta na ficha, salvando na hora no
  // banco. Fluxo do Julimar dirigindo: uma parada nova a cada momento,
  // sem precisar entrar em modo de edição do form completo.
  async function adicionarTrajetoInline(c: Corrida, texto: string) {
    const trim = texto.trim()
    if (!trim) return
    setSalvandoTrajetoFicha(true)
    const atuais = Array.isArray(c.trajetos) ? c.trajetos : []
    const novos = [...atuais, trim]
    await supabase.from('corridas_empresa').update({ trajetos: novos }).eq('id', c.id)
    setCorridas(prev => prev.map(x => x.id === c.id ? { ...x, trajetos: novos } : x))
    setCorridaFicha(prev => prev && prev.id === c.id ? { ...prev, trajetos: novos } : prev)
    setNovoTrajetoFicha('')
    setSalvandoTrajetoFicha(false)
  }

  async function removerTrajetoInline(c: Corrida, idx: number) {
    const atuais = Array.isArray(c.trajetos) ? c.trajetos : []
    const novos = atuais.filter((_, i) => i !== idx)
    await supabase.from('corridas_empresa').update({ trajetos: novos.length > 0 ? novos : null }).eq('id', c.id)
    setCorridas(prev => prev.map(x => x.id === c.id ? { ...x, trajetos: novos } : x))
    setCorridaFicha(prev => prev && prev.id === c.id ? { ...prev, trajetos: novos } : prev)
  }

  // Reativa uma corrida — volta pro status alvo pra o gestor poder mexer
  // nela de novo. Preserva todos os dados (motorista, valor, endereços, etc).
  //  - Cancelada  → 'pendente' (precisa reprocessar do zero)
  //  - Concluida  → 'em_andamento' (serviço voltou a rolar, ex: bug que
  //    concluiu antes da hora — Julimar reativando a corrida das 11:40)
  async function reativarCorrida(ids: string[], alvo: 'pendente' | 'em_andamento' = 'pendente') {
    for (const id of ids) {
      await supabase.from('corridas_empresa').update({ status: alvo }).eq('id', id)
    }
    setCorridas(prev => prev.map(c => ids.includes(c.id) ? { ...c, status: alvo } : c))
    // Cancelar apagou o lembrete do motorista — reativar precisa refazer.
    ids.forEach(id => agendarLembrete(id))
  }

  async function apagarCorrida(ids: string[]) {
    if (!confirm('Tem certeza que deseja apagar este agendamento?')) return
    for (const id of ids) {
      const erroApagar = await apagarCorridaDoBanco(id)
      if (erroApagar) { alert('Erro ao apagar: ' + erroApagar); return }
    }
    setCorridas(prev => prev.filter(c => !ids.includes(c.id)))
  }

  function abrirFicha(c: Corrida) {
    // Reset dos inputs inline (novo trajeto + KM ida + KM volta) — evita
    // carregar valores de outra ficha
    setNovoTrajetoFicha('')
    setKmInicialFicha('')
    setKmFinalFicha('')
    setKmInicialFichaVolta('')
    setKmFinalFichaVolta('')
    // Detecta se essa corrida faz parte de um par ida-volta (mesmo cliente,
    // created_at com menos de 30s de diferenca — mesma regra do agruparPares).
    // Se sim, guarda a outra ponta em voltaDaFicha pra exibir na ficha.
    const par = corridas.find(other =>
      other.id !== c.id && saoParIdaVolta(c, other)
    ) ?? null

    // A ficha sempre exibe a IDA como principal e a VOLTA embaixo, mesmo se o
    // gestor clicou na volta na lista.
    let idaAtual: Corrida = c
    let voltaAtual: Corrida | null = par
    if (par && par.data_hora < c.data_hora) {
      idaAtual = par
      voltaAtual = c
    }

    // Ja tem motorista mas nunca teve veiculo definido (ex: atendimento criado
    // pelo formulario grande, que nao tem campo de veiculo) — assume o primeiro
    // veiculo cadastrado do motorista como padrao e ja grava no banco, sem
    // precisar de acao manual do gestor. Pedido Julimar 2026-08-13: motorista
    // ja aparecer com o carro dele; segue editavel pelo dropdown se ele quiser
    // trocar so nesse atendimento.
    if (!idaAtual.veiculo_atribuido && idaAtual.motorista_id) {
      const padrao = veiculosDoMotorista(idaAtual.motorista_id)[0]
      if (padrao) {
        idaAtual = { ...idaAtual, veiculo_atribuido: padrao }
        supabase.from('corridas_empresa').update({ veiculo_atribuido: padrao }).eq('id', idaAtual.id)
        setCorridas(prev => prev.map(x => x.id === idaAtual.id ? { ...x, veiculo_atribuido: padrao } : x))
      }
    }
    if (voltaAtual && !voltaAtual.veiculo_atribuido && voltaAtual.motorista_id) {
      const padrao = veiculosDoMotorista(voltaAtual.motorista_id)[0]
      if (padrao) {
        voltaAtual = { ...voltaAtual, veiculo_atribuido: padrao }
        supabase.from('corridas_empresa').update({ veiculo_atribuido: padrao }).eq('id', voltaAtual.id)
        setCorridas(prev => prev.map(x => x.id === voltaAtual!.id ? { ...x, veiculo_atribuido: padrao } : x))
      }
    }

    setCorridaFicha(idaAtual)
    setVoltaDaFicha(voltaAtual)
    setMotoristaFicha(idaAtual.motorista_id ?? '')
    setMotoristaFichaVolta(voltaAtual?.motorista_id ?? '')
    setVeiculoFicha(idaAtual.veiculo_atribuido ?? '')
    setVeiculoFichaVolta(voltaAtual?.veiculo_atribuido ?? '')
    setModalFichaAberto(true)

    // Gastos vinculados nao-reembolsaveis — descontam do Lucro real e sao
    // listados na ficha pra o gestor ver o custo direto da corrida. Julimar
    // 2026-11-28: vinculou lanche/cafe a uma corrida e o lucro nao mostrava
    // o desconto. Reembolsaveis seguem outro fluxo (voucher/recibo).
    const idsFicha = [idaAtual.id, ...(voltaAtual ? [voltaAtual.id] : [])]
    // Resposta atrasada de outra ficha não pode cair nesta.
    fichaPedida.current = idaAtual.id
    setGastosFicha([])
    setPctFicha(null)
    if (empresaId && tipoOperacao !== 'rota_fixa') buscarPercentuais(empresaId, idsFicha).then(p => { if (fichaPedida.current === idaAtual.id) setPctFicha(p) })
    supabase.from('despesas_empresa')
      .select('id, data, categoria, descricao, valor, corrida_id')
      .in('corrida_id', idsFicha)
      .eq('reembolsavel', false)
      .eq('tipo', 'despesa')
      .order('data', { ascending: true })
      .then(({ data }) => {
        if (fichaPedida.current === idaAtual.id) setGastosFicha((data || []) as GastoFicha[])
      })

    // Reembolsos ao motorista JA PAGOS da ficha. Alimentam o breakdown do
    // recibo de repasse — o motorista ve "repasse + reembolso estacionamento
    // = total pago" (Julimar 2026-12-01).
    supabase.from('despesas_empresa')
      .select('id, data, categoria, descricao, valor, corrida_id')
      .in('corrida_id', idsFicha)
      .eq('reembolsavel', true)
      .eq('pago_por', 'motorista')
      .not('motorista_reembolsado_em', 'is', null)
      .order('data', { ascending: true })
      .then(({ data }) => {
        setReembolsosMotoristaPagosFicha((data || []) as GastoFicha[])
      })

    // Reload leve do mapa de reembolsos ao motorista, pra pegar despesas que
    // o Julimar tenha lancado agora no financeiro entre a carga da tela de
    // fretamentos e a abertura desta ficha. So para as corridas que estao
    // abrindo (ida + volta).
    supabase.from('despesas_empresa')
      .select('corrida_id, valor')
      .in('corrida_id', idsFicha)
      .eq('reembolsavel', true)
      .eq('pago_por', 'motorista')
      .is('motorista_reembolsado_em', null)
      .then(({ data }) => {
        const patch: Record<string, number> = {}
        for (const id of idsFicha) patch[id] = 0
        for (const r of (data || []) as { corrida_id: string; valor: number }[]) {
          patch[r.corrida_id] = (patch[r.corrida_id] || 0) + Number(r.valor)
        }
        setReembolsosMotoristaPorCorrida(prev => {
          const n = { ...prev }
          // So atualiza as da ficha; outras ficam como estavam.
          for (const [id, v] of Object.entries(patch)) {
            if (v > 0) n[id] = v
            else delete n[id]
          }
          return n
        })
      })
  }

  // Lista de veiculos do motorista selecionado, pro gestor escolher qual vai
  // ser usado NESTE atendimento. Usa os ate-5 cadastrados em
  // veiculos_motorista; sem nenhum la, cai no veiculo/placa/cor "principal"
  // (motoristas antigos que nunca abriram a tela de multiplos veiculos).
  function veiculosDoMotorista(motoristaId: string): string[] {
    const m = motoristasOpcoes.find(x => x.id === motoristaId) ?? motoristasInativos.find(x => x.id === motoristaId)
    if (!m) return []
    if (m.veiculos && m.veiculos.length > 0) {
      return m.veiculos.map(v => [nomeComTipo(v.veiculo, v.tipo), v.cor, v.placa].filter(Boolean).join(' · ')).filter(Boolean)
    }
    const legado = [m.veiculo, m.cor, m.placa].filter(Boolean).join(' · ')
    return legado ? [legado] : []
  }

  // Opções do seletor: carros do motorista, depois os da empresa. Mantém o que
  // já está gravado no atendimento, mesmo que o carro tenha sido excluído.
  function veiculosParaEscolher(motoristaId: string, atual = ''): string[] {
    return Array.from(new Set([...veiculosDoMotorista(motoristaId), ...frota, atual].filter(Boolean)))
  }

  // Trocou o motorista na ficha: carro dele; se não tem, mantém o da empresa.
  function veiculoAoTrocar(motoristaId: string, atual: string): string {
    return veiculosDoMotorista(motoristaId)[0] ?? (motoristaId && frota.includes(atual) ? atual : '')
  }

  // Veículo que este formulário vai gravar. Na edição não há campo de veículo:
  // vale o da ficha, ou o do motorista novo, se ele foi trocado.
  function veiculoDoForm(): string {
    const padrao = veiculosDoMotorista(form.motorista_id)[0] ?? ''
    if (!corridaEditando) return form.veiculo || padrao
    if (!form.motorista_id) return ''
    const atual = corridaEditando.veiculo_atribuido ?? ''
    return form.motorista_id !== corridaEditando.motorista_id ? padrao || atual : atual || padrao
  }
  const semPassageiroNoForm = !form.com_passageiro && !form.passageiro1_nome && !form.passageiro1_telefone && !form.numero_voo && form.passageiros_adicionais.length === 0
  const formDeCarga = tipoOperacao !== 'rota_fixa' && ehVanCargo(veiculoDoForm())

  const motoristaSemApp = (motoristaId: string | null) =>
    motoristasOpcoes.some(m => m.id === motoristaId && !m.user_id)

  // So "text", com o link dentro: varios apps (WhatsApp Android incluso) juntam
  // text + url quando recebem os dois e duplicam o link.
  function compartilharTexto(title: string, text: string) {
    if (navigator.share) { navigator.share({ title, text }).catch(() => {}); return }
    navigator.clipboard.writeText(text)
      .then(() => alert('Mensagem copiada! Cole no WhatsApp do cliente.'))
      .catch(() => prompt('Copie a mensagem:', text))
  }

  function diaSemana(dataHora: string): string {
    const dias = ['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado']
    const d = new Date(dataHora)
    return dias[d.getDay()]
  }

  // `etapa` marca a mensagem como (IDA) ou (VOLTA) quando a corrida faz
  // parte de um par ida-volta (duas linhas separadas em corridas_empresa).
  // Sem isso, reenviar a confirmação da volta ficava idêntico ao da ida e
  // confundia motorista/cliente sobre qual trecho estava sendo confirmado.
  // Assinatura profissional das mensagens WhatsApp — cada empresa assina
  // com seus proprios dados. Nome sempre aparece; descricao/whatsapp/instagram
  // so aparecem se a empresa preencheu em Configuracoes. Empresa que so tem
  // nome continua com assinatura minima (comportamento antigo).
  function montarAssinatura(): string {
    if (!empresaNome) return ''
    const linhas: string[] = [`*${empresaNome}*`]
    if (empresaDescricao?.trim()) linhas.push(empresaDescricao.trim())
    if (empresaWhatsApp?.trim()) linhas.push(`📱 ${empresaWhatsApp.trim()}`)
    if (empresaInstagram?.trim()) {
      const ig = empresaInstagram.trim().replace(/^@/, '')
      linhas.push(`📸 Siga no Instagram: @${ig}`)
    }
    return linhas.join('\n')
  }

  // Resolve motorista pra exibicao: preferimos o lookup em motoristasOpcoes
  // (traz veiculo/placa/telefone), mas fazemos fallback pro JOIN da corrida
  // (c.motoristas_empresa) quando o motorista foi DESATIVADO depois — antes
  // o nome do motorista sumia da mensagem porque motoristasOpcoes só traz
  // status='ativo'.
  // Atendimento antigo de motorista DESATIVADO: os selects de atribuicao so
  // listam ativos, e sem esta opcao o campo aparecia "Selecione o
  // motorista..." como se a ficha tivesse perdido o motorista. Mostra ele
  // marcado como desativado, sem oferecer pra atendimento novo.
  // Aplica um patch de corrida na lista e na ficha aberta (ida ou volta),
  // sem recarregar. Usado pelo quadro de excedentes.
  function aplicarPatchCorrida(id: string, patch: Partial<Corrida>) {
    setCorridas(prev => prev.map(x => x.id === id ? { ...x, ...patch } : x))
    setCorridaFicha(prev => prev && prev.id === id ? { ...prev, ...patch } : prev)
    setVoltaDaFicha(prev => prev && prev.id === id ? { ...prev, ...patch } : prev)
  }

  function nomeDoSegundo(c: Corrida): string | null {
    return c.motorista2_id ? motoristaInfo({ ...c, motoristas_empresa: null }, c.motorista2_id)?.nome ?? null : null
  }

  function opcaoMotoristaDesativado(motoristaId: string) {
    const m = motoristaId ? motoristasInativos.find(x => x.id === motoristaId) : null
    return m ? <option value={m.id}>{m.nome} (desativado)</option> : null
  }

  // Options de motorista (só nome) agrupadas: favoritos no topo, depois todos
  // em ordem alfabética. Usada nos selects de atribuir motorista na ficha.
  function optionsMotoristaAgrupadas() {
    const renderOpt = (m: MotoristaOpcao) => <option key={m.id} value={m.id}>{m.nome}</option>
    const { favoritos, demais, temFavorito } = agruparFavoritos(motoristasOpcoes, m => m.nome)
    return temFavorito ? (
      <>
        <optgroup label="⭐ Favoritos">{favoritos.map(renderOpt)}</optgroup>
        <optgroup label="Todos">{demais.map(renderOpt)}</optgroup>
      </>
    ) : <>{demais.map(renderOpt)}</>
  }

  function motoristaInfo(c: Corrida, motoristaId: string): Partial<MotoristaOpcao> & Pick<MotoristaOpcao, 'id' | 'nome' | 'veiculo' | 'placa' | 'cor' | 'telefone' | 'user_id'> | null {
    const m = motoristasOpcoes.find(x => x.id === motoristaId) ?? motoristasInativos.find(x => x.id === motoristaId)
    if (m) return m
    const j = (c as any).motoristas_empresa
    if (!j) return null
    return { id: motoristaId, nome: j.nome ?? '', veiculo: j.veiculo ?? null, placa: j.placa ?? null, cor: j.cor ?? null, telefone: j.telefone ?? null, user_id: null }
  }

// paraMotorista: a MESMA mensagem vai pro cliente e pro motorista, mas o que
// pode aparecer nelas é diferente. Sem passageiro informado, a versão do
// motorista NÃO pode cair no nome/telefone do solicitante — esse é o cliente
// comercial da empresa (agência, hotel), e entregar esse contato permitiria o
// motorista fechar direto por fora. Pro cliente, mostrar é inofensivo: é ele
// mesmo. (Rogério, 2026-08-12: "tem coisa que é sigilosa".)
// Exceção: a empresa que liga "mostrar o responsável ao motorista" (2027-01-02).
function montarMsgDetalhada(c: Corrida, motoristaId: string, etapa?: 'ida' | 'volta', paraMotorista = false, veiculoOverride?: string): string {
    const motorista = motoristaInfo(c, motoristaId)
    const data = `${c.data_hora.slice(8,10)}/${c.data_hora.slice(5,7)}/${c.data_hora.slice(0,4)}`
    const hora = c.data_hora.slice(11,16)
    const dia = diaSemana(c.data_hora)
    const num = c.numero_reserva ?? c.id.slice(-5).toUpperCase()

    // Passageiro 1 (quem viaja) é diferente do responsável quando preenchido.
    // Se não veio (reservas antigas ou responsável = passageiro), cai no
    // cliente_nome/telefone pra manter compatibilidade.
    // Sem passageiro informado, NÃO assume que é o solicitante. Agência de
    // turismo passa o nome dela primeiro e os passageiros depois — dizer que
    // o passageiro é a agência manda o motorista procurar a pessoa errada
    // (relatado 2026-08-12). Melhor deixar explícito que falta confirmar.
    let passageiros = c.passageiro1_nome
      || (paraMotorista ? 'A confirmar com a empresa' : `A confirmar (solicitante: ${c.cliente_nome})`)
    // Telefone do solicitante NUNCA vai pro motorista quando não há passageiro:
    // seria entregar o contato do cliente comercial da empresa.
    let telefones = c.passageiro1_telefone
      || (paraMotorista ? '' : (c.cliente_telefone || ''))
      || ''
    if (c.nome_passageiro2) passageiros += `, ${c.nome_passageiro2}`
    if (c.telefone_passageiro2) telefones += telefones ? `, ${c.telefone_passageiro2}` : c.telefone_passageiro2
    for (const p of c.passageiros_adicionais || []) {
      if (p.nome) passageiros += `, ${p.nome}`
      if (p.telefone) telefones += telefones ? `, ${p.telefone}` : p.telefone
    }

    const rotulo = etapa === 'ida' ? ' (IDA)' : etapa === 'volta' ? ' (VOLTA)' : ''
    let msg = `Olá, tudo bem?\n\nSegue a confirmação do Atendimento${rotulo}: ${num}`
    if (c.nome_servico) msg += `\n🎫 *Serviço:* ${c.nome_servico}`
    msg += `\n📅 *Data/Hora:*\n${data} às ${hora} (${dia})`
    if (paraMotorista) for (const aviso of msgMotoristaAvisos) msg += `\n${aviso}`
    const soCarga = !c.passageiro1_nome && ehVanCargo(veiculoOverride || c.veiculo_atribuido)
    if (c.carga_descricao || soCarga) msg += `\n\n📦 *Carga:*\n${c.carga_descricao || 'A confirmar com a empresa'}`
    if (!soCarga) msg += `\n\n👤 *Passageiros:*\n${passageiros}`
    if (telefones) msg += `\n📞 *Telefones:*\n${telefones}`
    const responsavel = paraMotorista ? responsavelParaMotorista(c, mostrarResponsavel) : null
    if (responsavel) msg += `\n\n🙋 *${ROTULO_RESPONSAVEL}:*\n${responsavel.nome}${responsavel.telefone ? `\n📞 ${responsavel.telefone}` : ''}`

    const enderecoEmbarque = [c.rua, c.numero].filter(Boolean).join(', ')
    const bairroEmbarque = [c.bairro, c.municipio].filter(Boolean).join(' - ')
    msg += ehPorTempo(c.tipo_servico) ? `\n\n🕒 *Serviço:*\n${c.origem}` : `\n\n📍 *Origem:*\n${c.origem}`
    if (ehPorTempo(c.tipo_servico) && (enderecoEmbarque || c.complemento || bairroEmbarque || c.referencia)) msg += `\n\n📍 *Embarque:*`
    if (enderecoEmbarque) msg += `\n${enderecoEmbarque}`
    // Complemento (ex: "Residencial Andorinhas") — importante pra condominio
    // dentro de outro condominio (Alexandre 2026-12-15: Alphaville tem varios
    // condominios dentro e o motorista precisa saber qual).
    if (c.complemento) msg += `\n🏠 ${c.complemento}`
    if (bairroEmbarque) msg += `\n${bairroEmbarque}`
    if (c.referencia) msg += `\n📌 ${c.referencia}`

    const enderecoDesembarque = [c.rua_desembarque, c.numero_desembarque].filter(Boolean).join(', ')
    const bairroDesembarque = [c.bairro_desembarque, c.municipio_desembarque].filter(Boolean).join(' - ')
    if (c.destino || enderecoDesembarque || bairroDesembarque) msg += `\n\n📍 *Destino:*${c.destino ? `\n${c.destino}` : ''}`
    if (enderecoDesembarque) msg += `\n${enderecoDesembarque}`
    if (c.complemento_desembarque) msg += `\n🏠 ${c.complemento_desembarque}`
    if (bairroDesembarque) msg += `\n${bairroDesembarque}`
    if (c.referencia_desembarque) msg += `\n📌 ${c.referencia_desembarque}`

    if (c.numero_voo) msg += `\n\n✈️ *Voo:*\n${c.numero_voo}`
    if (motorista) {
      msg += `\n\n🚗 *Motorista:*\n${motorista.nome}`
      // Carro DESTE atendimento: o gestor pode trocar o veiculo na ficha
      // (veiculo_atribuido), e a mensagem precisa refletir essa escolha — nao
      // o veiculo principal do cadastro. Antes usava sempre o principal, entao
      // trocar o carro na ficha nao mudava o WhatsApp (Julimar 2026-11-16).
      // veiculoOverride = dropdown aberto na tela (vale mesmo sem salvar);
      // senao o atribuido salvo; so entao o do cadastro. O atribuido ja vem
      // "Veiculo · Cor · Placa" junto, por isso nao repete cor/placa.
      const carroAtendimento = veiculoOverride || (c as any).veiculo_atribuido || ''
      if (carroAtendimento) {
        msg += `\n🚙 *Carro:*\n${carroAtendimento}`
      } else {
        if (motorista.veiculo) msg += `\n🚙 *Carro:*\n${motorista.veiculo}${motorista.cor ? ` - ${motorista.cor}` : ''}`
        if (motorista.placa) msg += `\n🔢 *Placa:* ${motorista.placa}`
      }
      if (motorista.telefone) msg += `\n📞 *Tel motorista:*\n${motorista.telefone}`
    }
    const outro = c.motorista2_id && c.motorista2_id !== motoristaId ? motoristaInfo({ ...c, motoristas_empresa: null }, c.motorista2_id) : null
    if (outro) msg += `\n\n🚗 *${c.segundo ? 'Motorista principal' : '2º motorista'}:*\n${outro.nome}${outro.telefone ? `\n📞 ${outro.telefone}` : ''}`
    if (c.retorno_data) {
      const retData = `${c.retorno_data.slice(8,10)}/${c.retorno_data.slice(5,7)}/${c.retorno_data.slice(0,4)}`
      msg += `\n\n🔄 *Retorno:*\n${retData}${c.retorno_horario ? ` às ${c.retorno_horario.slice(0,5)}` : ''}`
      if (c.retorno_origem) msg += `\n📍 ${c.retorno_origem} → ${c.retorno_destino}`
    }
    if (c.observacoes) msg += `\n\n📝 *Obs:*\n${c.observacoes}`
    // So pro MOTORISTA: o repasse dele e o texto final configurado pela empresa.
    // O cliente nunca recebe esses blocos.
    if (paraMotorista) {
      const repasse = Number(c.valor_repasse_motorista) || 0
      if (repasse > 0) {
        msg += `\n\n💰 *Seu repasse:* R$ ${repasse.toFixed(2).replace('.', ',')}`
        // Alexandre 2026-12-08: motorista precisa saber se recebe da empresa
        // ou se o cliente paga direto a parte dele (geralmente em dinheiro).
        msg += c.pagador_repasse === 'cliente'
          ? `\n🤝 _Serviço pago pelo cliente_`
          : `\n🏢 _Serviço pago pela ${empresaNome || 'empresa'}_`
      }
      if (msgMotoristaFinal.length > 0) msg += `\n\n${msgMotoristaFinal.join('\n')}`
    }
    const ass = paraMotorista && !msgMotoristaRodape ? '' : montarAssinatura()
    if (ass) msg += `\n\n${ass}`
    return msg
  }

  async function enviarEmailConfirmacao(c: Corrida) {
    if (!c.email_solicitante) return
    setEnviandoEmail(true)
    try {
      const res = await fetch('/api/enviar-confirmacao-email', {
        method: 'POST',
        headers: await cabecalhoComLogin(),
        body: JSON.stringify({
          email: c.email_solicitante,
          cliente_nome: c.cliente_nome,
          origem: c.origem,
          destino: c.destino,
          data_hora: c.data_hora,
          numero_reserva: c.numero_reserva,
          numero_voo: c.numero_voo,
          observacoes: c.observacoes,
          empresa_nome: empresaNome,
        }),
      })
      if (res.ok) {
        alert('Confirmação enviada por e-mail!')
      } else {
        alert('Erro ao enviar e-mail. Tente novamente.')
      }
    } catch {
      alert('Erro ao enviar e-mail. Tente novamente.')
    } finally {
      setEnviandoEmail(false)
    }
  }

  function enviarWhatsAppConfirmacao(c: Corrida) {
    const telFmt = formatarTelefoneWhatsApp(c.cliente_telefone)
    if (!telFmt) return
    const data = `${c.data_hora.slice(8,10)}/${c.data_hora.slice(5,7)}/${c.data_hora.slice(0,4)}`
    const hora = c.data_hora.slice(11,16)
    const dia = diaSemana(c.data_hora)
    const template = mensagemConfirmacaoTransfer
      || 'Olá {nome}, tudo bem!\n\nConfirmamos o seu transfer:\n\n📅 *Data/Hora:* {data} às {hora} ({dia})\n📍 *Origem:* {origem}\n📍 *Destino:* {destino}'
    // Sem destino: tira a linha dele e chama a origem de Serviço.
    const modelo = template.split('\n')
      .filter(l => c.destino || !/^[^{]*\{destino\}\s*$/.test(l))
      .map(l => c.destino ? l : l.replace(/\s*(→|->|para)\s*\{destino\}/g, ''))
      .map(l => ehPorTempo(c.tipo_servico) ? l.replace(/Origem(?=.*\{origem\})/, 'Serviço') : l)
      .join('\n')
    let msg = modelo
      .replaceAll('{nome}', c.cliente_nome)
      .replaceAll('{data}', data)
      .replaceAll('{hora}', hora)
      .replaceAll('{dia}', dia)
      .replaceAll('{origem}', c.origem)
      .replaceAll('{destino}', c.destino)
    if (c.numero_voo) msg += `\n✈️ *Voo:* ${c.numero_voo}`
    if (c.retorno_data) {
      const retData = `${c.retorno_data.slice(8,10)}/${c.retorno_data.slice(5,7)}/${c.retorno_data.slice(0,4)}`
      msg += `\n\n🔄 *Retorno:* ${retData}${c.retorno_horario ? ` às ${c.retorno_horario.slice(0,5)}` : ''}`
      if (c.retorno_origem) msg += `\n📍 ${c.retorno_origem} → ${c.retorno_destino}`
    }
    if (c.observacoes) msg += `\n\n📝 *Obs:* ${c.observacoes}`
    msg += `\n\nEm breve informaremos o motorista responsável. Qualquer dúvida estamos à disposição!`
    const ass = montarAssinatura()
    if (ass) msg += `\n\n${ass}`
    window.open(`https://wa.me/${telFmt}?text=${encodeURIComponent(msg)}`, '_blank')
  }

  function enviarWhatsAppClienteComMotorista(c: Corrida, motoristaId: string, etapa?: 'ida' | 'volta', veiculoOverride?: string) {
    const telFmt = formatarTelefoneWhatsApp(c.cliente_telefone)
    if (!telFmt) { alert('Cliente não tem telefone cadastrado.'); return }
    const msg = montarMsgDetalhada(c, motoristaId, etapa, false, veiculoOverride)
    window.open(`https://wa.me/${telFmt}?text=${encodeURIComponent(msg)}`, '_blank')
  }

  function enviarWhatsAppMotorista(c: Corrida, motoristaId: string, etapa?: 'ida' | 'volta', veiculoOverride?: string) {
    const motorista = motoristaInfo(c, motoristaId)
    if (!motorista) return
    const telFmt = formatarTelefoneWhatsApp(motorista.telefone)
    if (!telFmt) { alert(`Motorista ${motorista.nome} não tem telefone cadastrado.`); return }
    const msg = montarMsgDetalhada(c, motoristaId, etapa, true, veiculoOverride)
    window.open(`https://wa.me/${telFmt}?text=${encodeURIComponent(msg)}`, '_blank')
  }

  // Agradecimento pos-conclusao — pra cliente. Reforca relacionamento e
  // aumenta chance de reserva futura (padrao de mercado premium).
  // Nome do CONTRATANTE (c.cliente_nome), nao do passageiro — em transfer
  // executivo o contratante e o passageiro podem ser pessoas diferentes;
  // quem escolheu, pagou e vai contratar de novo e o contratante. Se
  // contratante = passageiro, ainda funciona igual.
  function enviarAgradecimentoCliente(c: Corrida) {
    const telFmt = formatarTelefoneWhatsApp(c.cliente_telefone)
    if (!telFmt) { alert('Cliente não tem telefone cadastrado.'); return }
    const nome = c.cliente_nome || ''
    // Data REAL do servico — usa data_hora_termino se diaria/city_tour terminou
    // depois do inicio, senao a propria data_hora. Formato dd/mm/yyyy. Evita
    // "hoje" errado quando gestor manda a mensagem no dia seguinte.
    const dataRef = (c as any).data_hora_termino || c.data_hora
    const dataFmt = `${dataRef.slice(8,10)}/${dataRef.slice(5,7)}/${dataRef.slice(0,4)}`
    let msg = `Olá ${nome}! 🙏\n\n`
    msg += `Seu atendimento ${c.destino ? `de ${c.origem} para ${c.destino}` : `(${c.origem})`} foi concluído com sucesso em ${dataFmt}.\n\n`
    // Se e diaria ou city tour com trajetos preenchidos, lista os trajetos —
    // reforca com o cliente tudo o que foi rodado no dia.
    const trajetos = (c as any).trajetos as { origem?: string; destino?: string }[] | null | undefined
    if (ehServicoDispose(c.tipo_servico) && Array.isArray(trajetos) && trajetos.length > 0) {
      const listaValida = trajetos.filter(t => t?.origem || t?.destino)
      if (listaValida.length > 0) {
        msg += `*Trajetos realizados:*\n`
        listaValida.forEach(t => { msg += `• ${t.origem || '...'} → ${t.destino || '...'}\n` })
        msg += `\n`
      }
    }
    msg += `Foi um prazer atender você! Ficamos à disposição para as próximas viagens.\n\n`
    msg += `Obrigado pela preferência!`
    const ass = montarAssinatura()
    if (ass) msg += `\n\n${ass}`
    window.open(`https://wa.me/${telFmt}?text=${encodeURIComponent(msg)}`, '_blank')
  }

  // Agradecimento pos-conclusao — pra motorista parceiro. Fideliza o parceiro,
  // aumenta prioridade dele nas proximas chamadas.
  function enviarAgradecimentoMotorista(c: Corrida) {
    const motorista = motoristaInfo(c, c.motorista_id ?? '')
    if (!motorista) return
    const telFmt = formatarTelefoneWhatsApp(motorista.telefone)
    if (!telFmt) { alert(`Motorista ${motorista.nome} não tem telefone cadastrado.`); return }
    const data = `${c.data_hora.slice(8,10)}/${c.data_hora.slice(5,7)}/${c.data_hora.slice(0,4)}`
    let msg = `Olá ${motorista.nome}! 🚐\n\n`
    msg += `Passando pra agradecer pela parceria no atendimento de ${data} (${trajeto(c.origem, c.destino)}).\n\n`
    msg += `Serviço concluído com excelência — conto com você nas próximas! 🤝`
    const ass = montarAssinatura()
    if (ass) msg += `\n\n${ass}`
    window.open(`https://wa.me/${telFmt}?text=${encodeURIComponent(msg)}`, '_blank')
  }

  async function marcarConfirmada(c: Corrida) {
    setConfirmandoFicha(true)
    // Ida e volta: confirma tambem a volta que ainda estiver pendente, senao o
    // motorista nao consegue inicia-la.
    const ids = [c.id]
    if (voltaDaFicha && voltaDaFicha.id !== c.id && voltaDaFicha.status === 'pendente') ids.push(voltaDaFicha.id)
    const { error } = await supabase.from('corridas_empresa').update({ status: 'confirmada' }).in('id', ids)
    setConfirmandoFicha(false)
    if (error) { alert('Erro ao confirmar: ' + error.message); return }
    setCorridas(prev => prev.map(x => ids.includes(x.id) ? { ...x, status: 'confirmada' } : x))
    setCorridaFicha(prev => prev && ids.includes(prev.id) ? { ...prev, status: 'confirmada' } : prev)
    setVoltaDaFicha(prev => prev && ids.includes(prev.id) ? { ...prev, status: 'confirmada' } : prev)
  }

  async function marcarEmAndamento(c: Corrida, motoristaId: string, kmInicial: number | null) {
    if (motoristaId && motoristaId === c.motorista2_id) { alert('Este já é o 2º motorista deste atendimento. Para trocar os dois, toque em Editar.'); return }
    setConfirmandoFicha(true)
    const agora = new Date().toISOString()
    const upd: Record<string, unknown> = { status: 'em_andamento', iniciado_em: agora }
    if (motoristaId) upd.motorista_id = motoristaId
    if (kmInicial != null) upd.km_inicial = kmInicial
    const motorista = motoristasOpcoes.find(m => m.id === motoristaId) ?? null
    // Se motorista foi atribuído/alterado aqui pela ficha (não estava antes),
    // dispara push. Se ele já era o motorista, ignora.
    const motoristaFoiAtribuido = !!motoristaId && motoristaId !== c.motorista_id
    await supabase.from('corridas_empresa').update(upd).eq('id', c.id)
    setCorridas(prev => prev.map(x => x.id === c.id ? { ...x, status: 'em_andamento', motorista_id: motoristaId || x.motorista_id, km_inicial: kmInicial ?? x.km_inicial, iniciado_em: agora, motoristas_empresa: motorista ? { nome: motorista.nome } : x.motoristas_empresa } : x))
    // Atualiza corridaFicha OU voltaDaFicha dependendo de qual foi acionada.
    // Isso permite iniciar/finalizar ida e volta independentemente.
    setCorridaFicha(prev => prev && prev.id === c.id
      ? { ...prev, status: 'em_andamento', motorista_id: motoristaId || prev.motorista_id, km_inicial: kmInicial ?? prev.km_inicial, iniciado_em: agora }
      : prev)
    setVoltaDaFicha(prev => prev && prev.id === c.id
      ? { ...prev, status: 'em_andamento', motorista_id: motoristaId || prev.motorista_id, km_inicial: kmInicial ?? prev.km_inicial, iniciado_em: agora }
      : prev)
    if (motoristaFoiAtribuido) {
      notificarMotoristaAtribuido(
        motoristaId, c.id, c.origem, c.destino, c.data_hora, c.tipo_servico,
      )
    }
    setConfirmandoFicha(false)
  }

  async function recusarFicha(c: Corrida) {
    setConfirmandoFicha(true)
    await supabase.from('corridas_empresa').update({ status: 'recusada' }).eq('id', c.id)
    agendarLembrete(c.id)
    setCorridas(prev => prev.map(x => x.id === c.id ? { ...x, status: 'recusada' } : x))
    setConfirmandoFicha(false)
    setModalFichaAberto(false)
  }

  async function marcarConcluida(c: Corrida, kmFinal: number | null) {
    setConfirmandoFicha(true)
    const agora = new Date().toISOString()
    const upd: Record<string, unknown> = { status: 'concluida', finalizado_em: agora }
    if (kmFinal != null) upd.km_final = kmFinal
    await supabase.from('corridas_empresa').update(upd).eq('id', c.id)
    setCorridas(prev => prev.map(x => x.id === c.id ? { ...x, status: 'concluida', km_final: kmFinal ?? x.km_final, finalizado_em: agora } : x))
    // Atualiza corridaFicha OU voltaDaFicha dependendo de qual foi acionada.
    // Só finaliza a ponta específica — a outra ponta continua no status
    // atual até ser finalizada independentemente.
    setCorridaFicha(prev => prev && prev.id === c.id
      ? { ...prev, status: 'concluida', km_final: kmFinal ?? prev.km_final, finalizado_em: agora }
      : prev)
    setVoltaDaFicha(prev => prev && prev.id === c.id
      ? { ...prev, status: 'concluida', km_final: kmFinal ?? prev.km_final, finalizado_em: agora }
      : prev)
    setConfirmandoFicha(false)
  }

  function abrirAgPassageiro() {
    setAgEditando(null)
    setFormAg(FORM_AG_VAZIO)
    setTrechosRF([])
    setParadasUnicasRF([])
    setValorTrechoRF(null)
    setErroAg('')
    setModalAgAberto(true)
  }

  function editarAgPassageiro(ag: AgendamentoRF) {
    setAgEditando(ag)
    const motorista = motoristasOpcoes.find(m => m.user_id === ag.motorista_id)
    setFormAg({
      rota_empresa_id: '',
      embarque: ag.parada_origem,
      desembarque: ag.parada_destino,
      valor: paraCampo(ag.valor),
      nome_passageiro: ag.nome_passageiro,
      telefone_passageiro: ag.telefone_passageiro || '',
      data_viagem: ag.data_viagem,
      turno: ag.turno,
      forma_pagamento: ag.forma_pagamento || 'dinheiro',
      observacoes: ag.observacoes || '',
      motorista_empresa_id: motorista?.id || '',
      rua: ag.rua || '',
      numero: ag.numero || '',
      bairro: ag.bairro || '',
      municipio: ag.municipio || '',
      cep: ag.cep || '',
      referencia: ag.referencia || '',
    })
    setTrechosRF([])
    setParadasUnicasRF([])
    setValorTrechoRF(null)
    setErroAg('')
    setModalAgAberto(true)
  }

  async function selecionarRotaAg(rotaId: string) {
    setFormAg(f => ({ ...f, rota_empresa_id: rotaId, embarque: '', desembarque: '' }))
    setValorTrechoRF(null)
    if (!rotaId) {
      setTrechosRF([])
      setParadasUnicasRF([])
      return
    }
    const { data } = await supabase
      .from('paradas_empresa')
      .select('nome, preco')
      .eq('rota_id', rotaId)
    const trechos = (data || []) as { nome: string; preco: number }[]
    setTrechosRF(trechos)
    const paradas = new Set<string>()
    trechos.forEach(t => {
      const partes = t.nome.split(' → ')
      if (partes.length === 2) {
        paradas.add(partes[0].trim())
        paradas.add(partes[1].trim())
      }
    })
    setParadasUnicasRF(Array.from(paradas))
  }

  async function salvarAgPassageiro() {
    if (!formAg.nome_passageiro.trim()) { setErroAg('Nome do passageiro é obrigatório'); return }
    if (!agEditando && !formAg.rota_empresa_id) { setErroAg('Selecione uma rota'); return }
    if (!formAg.embarque || !formAg.desembarque) { setErroAg('Selecione embarque e desembarque'); return }
    if (!formAg.data_viagem) { setErroAg('Data da viagem é obrigatória'); return }
    const valor = lerValor(formAg.valor)
    if (isNaN(valor) || valor < 0) { setErroAg('Valor inválido. Exemplo: 1.200,00'); return }
    if (!formAg.motorista_empresa_id) { setErroAg('Selecione um motorista'); return }

    const motorista = motoristasOpcoes.find(m => m.id === formAg.motorista_empresa_id)
    if (!motorista?.user_id) { setErroAg('Motorista não tem conta vinculada'); return }

    setSalvandoAg(true)
    setErroAg('')

    let dbError: any = null

    const camposEndereco = {
      rua: formAg.rua.trim() || null,
      numero: formAg.numero.trim() || null,
      bairro: formAg.bairro.trim() || null,
      municipio: formAg.municipio.trim() || null,
      cep: formAg.cep.trim() || null,
      referencia: formAg.referencia.trim() || null,
    }

    if (agEditando) {
      const res = await supabase.from('agendamentos').update({
        motorista_id: motorista.user_id,
        ...(formAg.rota_empresa_id ? { rota_id: formAg.rota_empresa_id } : {}),
        nome_passageiro: formAg.nome_passageiro.trim(),
        telefone_passageiro: formAg.telefone_passageiro.trim() || null,
        parada_origem: formAg.embarque,
        parada_destino: formAg.desembarque,
        turno: formAg.turno,
        valor,
        forma_pagamento: formAg.forma_pagamento,
        data_viagem: formAg.data_viagem,
        observacoes: formAg.observacoes.trim() || null,
        ...camposEndereco,
      }).eq('id', agEditando.id)
      dbError = res.error
    } else {
      const res = await supabase.from('agendamentos').insert({
        motorista_id: motorista.user_id,
        rota_id: formAg.rota_empresa_id || null,
        nome_passageiro: formAg.nome_passageiro.trim(),
        telefone_passageiro: formAg.telefone_passageiro.trim() || null,
        parada_origem: formAg.embarque,
        parada_destino: formAg.desembarque,
        turno: formAg.turno,
        valor,
        forma_pagamento: formAg.forma_pagamento,
        data_viagem: formAg.data_viagem,
        status: 'agendado',
        fiado_pago: false,
        observacoes: formAg.observacoes.trim() || null,
        ...camposEndereco,
      })
      dbError = res.error
    }

    setSalvandoAg(false)
    if (dbError) {
      setErroAg('Erro ao salvar: ' + dbError.message)
      return
    }
    setModalAgAberto(false)
    carregarDados()
  }

  async function cancelarAgendamentoRF(id: string) {
    await supabase.from('agendamentos').update({ status: 'cancelado' }).eq('id', id)
    setAgendamentosRF(prev => prev.map(a => a.id === id ? { ...a, status: 'cancelado' as const } : a))
  }

  async function apagarAgendamentoRF(id: string) {
    if (!confirm('Tem certeza que deseja apagar este agendamento?')) return
    await supabase.from('agendamentos').delete().eq('id', id)
    setAgendamentosRF(prev => prev.filter(a => a.id !== id))
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-pulse">
          <MarcaRotagenda tamanho={64} />
        </div>
      </div>
    )
  }

  function navegarDia(delta: number) {
    const d = new Date(filtroData + 'T12:00:00')
    d.setDate(d.getDate() + delta)
    const nova = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
    setFiltroData(nova)
    setVerTodos(false)
  }

  // Aplica filtro de período. Se preset 'dia_unico', usa filtroData.
  // Se qualquer outro preset, usa filtroInicio + filtroFim (inclusive).
  function passaPeriodo(dataISO: string): boolean {
    if (verTodos) return true
    if (periodoPreset === 'dia_unico') return dataISO === filtroData
    return dataISO >= filtroInicio && dataISO <= filtroFim
  }
  const corridasFiltradas = (() => {
    let list = corridas.filter(c => passaPeriodo(c.data_hora.slice(0, 10)))
    // Ida num mês e volta no outro: traz a outra ponta junto. Sozinha, a ida
    // parecia uma viagem só pela metade do preço, e o Júnior "corrigiu" para o
    // total, deixando a volta cobrada em dobro (2026-12-24).
    const noPeriodo = new Set(list.map(c => c.id))
    list = [...list, ...corridas.filter(c => !noPeriodo.has(c.id) && list.some(x => saoParIdaVolta(x, c)))]
    if (filtroRotaId) list = list.filter(c => c.rota_id === filtroRotaId)
    if (filtroStatus) list = list.filter(c => c.status === filtroStatus)
    return list
  })()
  const agendamentosFiltrados = (() => {
    let list = agendamentosRF.filter(ag => passaPeriodo(ag.data_viagem))
    // Filtro de rota: quando o gestor escolhe uma rota especifica, so aparecem
    // os passageiros vinculados a ela. "Todas as rotas" (filtroRotaId vazio)
    // mostra tudo.
    if (filtroRotaId) list = list.filter(ag => ag.rota_id === filtroRotaId)
    return list
  })()
  const fichaDeCarga = !!corridaFicha && !corridaFicha.passageiro1_nome && tipoOperacao !== 'rota_fixa' && ehVanCargo(corridaFicha.veiculo_atribuido)
  const eAtivo = (s: string) => s !== 'cancelada' && s !== 'concluida'
  // Sort defensivo — garante que ATIVAS aparecem antes de CONCLUÍDAS/CANCELADAS,
  // ordenadas por data_hora asc dentro de cada grupo. Isso protege contra
  // corridas com data_hora salva sem timezone (case Julimar: corrida hoje
  // 17:00 caia entre concluidas porque a query gte/lt classificava errado).
  const corridasOrdenadas = [...corridasFiltradas].sort((a, b) => {
    const aAtivo = eAtivo(a.status)
    const bAtivo = eAtivo(b.status)
    if (aAtivo !== bAtivo) return aAtivo ? -1 : 1
    const ta = new Date(a.data_hora).getTime()
    const tb = new Date(b.data_hora).getTime()
    // Ativas: asc (mais proxima primeiro). Concluidas/canceladas: desc (recente primeiro).
    return aAtivo ? ta - tb : tb - ta
  })
  const corridasAgrupadas = agruparPares(corridasOrdenadas)
  const qtdAtivas = corridasAgrupadas.filter(g =>
    g.tipo === 'simples'
      ? eAtivo(g.corrida.status)
      : eAtivo(g.ida.status) || eAtivo(g.volta.status)
  ).length

  const rotaManual = form.rota_id === 'manual'
  const camposRotaBloqueados = form.rota_id !== '' && form.rota_id !== 'manual'
  // Serviço salvo não tem destino: o campo fica livre para quem quiser pôr um.
  const destinoBloqueado = camposRotaBloqueados && !rotaEhServico(rotasOpcoes.find(r => r.id === form.rota_id))

  return (
    <div>
      {/* Header */}
      <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-4 flex items-center gap-3">
        <Link href="/empresa" style={{ color: '#9FE1CB' }} className="text-2xl leading-none flex-shrink-0">‹</Link>
        <div>
          <p style={{ color: '#E1F5EE' }} className="text-base font-semibold">
            {tipoOperacao === 'rota_fixa' ? 'Fretamentos' : 'Agendamentos'}
          </p>
          <p style={{ color: '#5DCAA5' }} className="text-xs mt-0.5">
            {qtdAtivas} ativa{qtdAtivas !== 1 ? 's' : ''}
          </p>
        </div>
      </div>

      <div className="px-4 py-4 flex flex-col gap-3">

        {/* Seletor de rota (rota_fixa) */}
        {tipoOperacao === 'rota_fixa' && rotasOpcoes.length > 0 && (
          <div className="bg-white rounded-2xl border border-gray-100 px-3 py-2">
            <p className="text-[10px] font-medium text-gray-400 mb-1 uppercase tracking-wide">Rota</p>
            <select
              value={filtroRotaId}
              onChange={e => setFiltroRotaId(e.target.value)}
              className="w-full text-sm font-semibold text-gray-800 bg-transparent outline-none"
            >
              <option value="">Todas as rotas</option>
              {rotasOpcoes.map(r => (
                <option key={r.id} value={r.id}>
                  {r.nome || `${trajeto(r.origem, r.destino)}`}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Filtro por período — presets Google Ads / Meta Ads style */}
        {tipoOperacao !== 'rota_fixa' && (
          <div className="flex flex-col gap-2">
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {([
                { id: 'dia_unico',      label: 'Dia único' },
                { id: 'ultimos7',       label: 'Últimos 7 dias' },
                { id: 'este_mes',       label: 'Este mês' },
                { id: 'mes_passado',    label: 'Mês passado' },
                { id: 'personalizado',  label: '📅 Personalizado' },
              ] as { id: PeriodoPreset; label: string }[]).map(p => (
                <button
                  key={p.id}
                  onClick={() => {
                    setPeriodoPreset(p.id)
                    setVerTodos(false)
                    const hoje = new Date()
                    const iso = diaLocal
                    if (p.id === 'ultimos7') {
                      const ini = new Date(hoje); ini.setDate(ini.getDate() - 6)
                      setFiltroInicio(iso(ini)); setFiltroFim(iso(hoje))
                    } else if (p.id === 'este_mes') {
                      const ini = new Date(hoje.getFullYear(), hoje.getMonth(), 1)
                      const fim = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0)
                      setFiltroInicio(iso(ini)); setFiltroFim(iso(fim))
                    } else if (p.id === 'mes_passado') {
                      const ini = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)
                      const fim = new Date(hoje.getFullYear(), hoje.getMonth(), 0)
                      setFiltroInicio(iso(ini)); setFiltroFim(iso(fim))
                    }
                    // 'personalizado' preserva o range atual pra o gestor editar
                    // 'dia_unico' volta a usar filtroData (não mexe em inicio/fim)
                  }}
                  className="flex-shrink-0 text-[11px] font-semibold px-3 py-1.5 rounded-full transition-all"
                  style={periodoPreset === p.id
                    ? { background: '#0F6E56', color: '#fff' }
                    : { background: '#f3f4f6', color: '#6b7280' }}>
                  {p.label}
                </button>
              ))}
            </div>

            {/* Range de datas — visível quando preset não é 'dia_unico'. Sempre
                editável no modo personalizado; outros presets mostram readonly
                com os valores calculados. */}
            {periodoPreset !== 'dia_unico' && (
              <div className="bg-white rounded-2xl border border-gray-100 px-3 py-2 flex items-center gap-2">
                <span className="text-[11px] text-gray-500 flex-shrink-0">De:</span>
                <input
                  type="date"
                  value={filtroInicio}
                  onChange={e => { setFiltroInicio(e.target.value); if (periodoPreset !== 'personalizado') setPeriodoPreset('personalizado') }}
                  className="flex-1 text-sm text-gray-700 outline-none border border-gray-200 rounded-lg px-2 py-1" />
                <span className="text-[11px] text-gray-500 flex-shrink-0">Até:</span>
                <input
                  type="date"
                  value={filtroFim}
                  onChange={e => { setFiltroFim(e.target.value); if (periodoPreset !== 'personalizado') setPeriodoPreset('personalizado') }}
                  min={filtroInicio}
                  className="flex-1 text-sm text-gray-700 outline-none border border-gray-200 rounded-lg px-2 py-1" />
              </div>
            )}
          </div>
        )}

        {/* Filtro de data (único) — só quando preset 'dia_unico' */}
        {periodoPreset === 'dia_unico' && (
        <div className="bg-white rounded-2xl border border-gray-100 flex items-center px-2 py-2 gap-1">
          <button
            onClick={() => navegarDia(-1)}
            disabled={verTodos}
            className="w-9 h-9 flex items-center justify-center rounded-xl text-xl font-bold flex-shrink-0 disabled:opacity-25"
            style={{ background: '#f9fafb', color: '#0F6E56' }}>
            ‹
          </button>
          <label className="flex-1 text-center cursor-pointer py-1 block">
            <input
              type="date"
              value={filtroData}
              onChange={e => { if (e.target.value) { setFiltroData(e.target.value); setVerTodos(false) } }}
              className="sr-only"
            />
            <p className="text-sm font-semibold text-gray-800 leading-tight">
              {verTodos ? 'Todos os fretamentos' : filtroData === HOJE ? 'Hoje' : formatarDataFiltro(filtroData)}
            </p>
            {!verTodos && (
              <p className="text-[11px] text-gray-400 mt-0.5">
                {filtroData === HOJE ? formatarDataFiltro(filtroData) : filtroData.split('-').reverse().join('/')}
              </p>
            )}
          </label>
          <button
            onClick={() => navegarDia(1)}
            disabled={verTodos}
            className="w-9 h-9 flex items-center justify-center rounded-xl text-xl font-bold flex-shrink-0 disabled:opacity-25"
            style={{ background: '#f9fafb', color: '#0F6E56' }}>
            ›
          </button>
          {!verTodos ? (
            <button
              onClick={() => setVerTodos(true)}
              className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-gray-200 flex-shrink-0"
              style={{ color: '#6B7280', background: '#f9fafb' }}>
              Ver todos
            </button>
          ) : (
            <button
              onClick={() => { setFiltroData(HOJE); setVerTodos(false) }}
              className="text-xs font-medium px-2.5 py-1.5 rounded-lg border flex-shrink-0"
              style={{ color: '#0F6E56', borderColor: '#9FE1CB', background: '#E1F5EE' }}>
              Hoje
            </button>
          )}
        </div>
        )}

        {/* Filtro de status */}
        {tipoOperacao !== 'rota_fixa' && (
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {[
              { value: '', label: 'Todas' },
              { value: 'pendente', label: 'Pendente' },
              { value: 'confirmada', label: 'Confirmada' },
              { value: 'em_andamento', label: 'Em andamento' },
              { value: 'concluida', label: 'Concluída' },
            ].map(op => (
              <button
                key={op.value}
                onClick={() => setFiltroStatus(op.value)}
                className="flex-shrink-0 text-[11px] font-semibold px-3 py-1.5 rounded-full transition-all"
                style={filtroStatus === op.value
                  ? { background: '#0F6E56', color: '#fff' }
                  : { background: '#f3f4f6', color: '#6b7280' }}>
                {op.label}
              </button>
            ))}
          </div>
        )}

        {/* Banner salvar rota manual */}
        {rotaManualParaSalvar && (
          <div className="rounded-xl p-4 border" style={{ background: '#E1F5EE', borderColor: '#9FE1CB' }}>
            <p className="text-sm font-semibold mb-1" style={{ color: '#085041' }}>
              Deseja salvar essa rota para usar novamente?
            </p>
            <p className="text-xs mb-3" style={{ color: '#0F6E56' }}>
              {trajeto(rotaManualParaSalvar.origem, rotaManualParaSalvar.destino)} · R$ {rotaManualParaSalvar.preco.toFixed(2).replace('.', ',')}
            </p>
            <div className="flex gap-2">
              <button onClick={salvarRotaManual}
                className="flex-1 py-2 rounded-xl text-xs font-semibold"
                style={{ background: '#0F6E56', color: '#fff' }}>
                Sim, salvar rota
              </button>
              <button onClick={() => setRotaManualParaSalvar(null)}
                className="flex-1 py-2 rounded-xl text-xs font-semibold border border-gray-200"
                style={{ background: '#fff', color: '#6B7280' }}>
                Não obrigado
              </button>
            </div>
          </div>
        )}

        {/* Botões de ação */}
        <button onClick={abrirNovaCorrida}
          className="w-full py-3 rounded-xl text-sm font-semibold"
          style={{ background: '#1D9E75', color: '#fff' }}>
          + Novo atendimento
        </button>

        {/* Dois links publicos: o de agendamento (cliente faz o pedido) e o da
            agenda (so horarios, sem nomes nem valores). Separados porque um
            cliente mandava a agenda querendo o agendamento (Diego, 2026-12-24).
            So transfer/turismo: /disponibilidade recusa rota_fixa. */}
        {empresaSlug && tipoOperacao !== 'rota_fixa' && (
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => compartilharTexto('Agendamento',
                `Olá! Agende sua viagem${empresaNome ? ` com a ${empresaNome}` : ''} por aqui: ${window.location.origin}/agendar/${empresaSlug}`)}
              className="py-2.5 px-2 rounded-xl text-xs font-semibold border"
              style={{ background: '#E1F5EE', color: '#0F6E56', borderColor: '#0F6E56' }}>
              🔗 Enviar link de agendamento
            </button>
            <button
              onClick={() => compartilharTexto('Agenda',
                `Veja nossa agenda dos próximos 30 dias e faça seu agendamento: ${window.location.origin}/disponibilidade/${empresaSlug}`)}
              className="py-2.5 px-2 rounded-xl text-xs font-semibold border"
              style={{ background: '#fff', color: '#0F6E56', borderColor: '#9FE1CB' }}>
              📅 Compartilhar minha agenda
            </button>
          </div>
        )}

        {/* Indicador — gestor pediu periodo anterior ao ja carregado e o
            front esta buscando o pedaco que faltava no banco. */}
        {carregandoMais && (
          <div className="text-center py-2 text-[11px] text-gray-500">
            ⏳ Carregando corridas anteriores...
          </div>
        )}

        {/* Lista de corridas e agendamentos */}
        {corridasFiltradas.length === 0 && agendamentosFiltrados.length === 0 && !carregandoMais && (
          <div className="bg-white rounded-2xl p-6 border border-gray-100 text-center">
            <p className="text-3xl mb-2">📋</p>
            {!verTodos && filtroData === HOJE ? (
              <>
                <p className="text-sm text-gray-500">Nenhum fretamento para hoje.</p>
                <button
                  onClick={() => setVerTodos(true)}
                  className="mt-3 text-xs font-semibold px-4 py-2 rounded-xl border"
                  style={{ color: '#0F6E56', borderColor: '#9FE1CB', background: '#E1F5EE' }}>
                  Ver todos os fretamentos
                </button>
              </>
            ) : !verTodos ? (
              <>
                <p className="text-sm text-gray-500">Nenhum fretamento neste dia.</p>
                <button
                  onClick={() => setVerTodos(true)}
                  className="mt-3 text-xs font-semibold px-4 py-2 rounded-xl border"
                  style={{ color: '#0F6E56', borderColor: '#9FE1CB', background: '#E1F5EE' }}>
                  Ver todos os fretamentos
                </button>
              </>
            ) : (
              <>
                <p className="text-sm text-gray-500">Nenhum agendamento ainda.</p>
                <p className="text-xs text-gray-400 mt-1">
                  {tipoOperacao === 'rota_fixa' ? 'Toque em "+ Agendar passageiro" para começar.' : 'Toque em "+ Novo atendimento" para começar.'}
                </p>
              </>
            )}
          </div>
        )}
        {corridasFiltradas.length > 0 && (
          <div className="flex flex-col gap-2">
            {juntarPorGrupo(corridasAgrupadas, g => g.tipo === 'simples' ? g.corrida.grupo_id : g.ida.grupo_id).map(bloco => {
              // Conta o serviço inteiro, mesmo que o filtro esconda algum veículo.
              const inteiro = bloco.grupo ? corridas.filter(c => c.grupo_id === bloco.grupo) : []
              const veiculos = agruparPares(inteiro)
              const varios = veiculos.length > 1 // o nome do serviço sai uma vez só, no alto
              const cartoes = bloco.itens.map(grupo => {

              /* ── Card simples ── */
              if (grupo.tipo === 'simples') {
                const c = grupo.corrida
                const cor = STATUS_COR[c.status] ?? STATUS_COR.confirmada
                const nomeMotorista = [c.motoristas_empresa?.nome, nomeDoSegundo(c)].filter(Boolean).join(' e ') || null
                const tm = tipoMeta(c.tipo_servico)
                // Detecta ida-e-volta feito pelo LINK PUBLICO — nao gera 2 linhas
                // separadas (que agruparPares detectaria), so preenche retorno_*
                // na propria corrida. Precisamos mostrar os 2 trechos e as 2 datas
                // no card, igual fazemos pro caso do gestor.
                const temVolta = !!c.retorno_data
                const dataIda = `${c.data_hora.slice(8, 10)}/${c.data_hora.slice(5, 7)}/${c.data_hora.slice(0, 4)}`
                const horaIda = c.data_hora.slice(11, 16)
                const dataVolta = c.retorno_data ? `${c.retorno_data.slice(8, 10)}/${c.retorno_data.slice(5, 7)}/${c.retorno_data.slice(0, 4)}` : null
                const horaVolta = c.retorno_horario ? c.retorno_horario.slice(0, 5) : null
                return (
                  <div key={c.id} className="bg-white rounded-2xl p-4 border border-gray-100" onClick={() => podeAbrirFichaTransfer(c) ? abrirFicha(c) : undefined} style={{ cursor: podeAbrirFichaTransfer(c) ? 'pointer' : undefined }}>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                            style={{ background: tm.bg, color: tm.text }}>
                            {tm.badge}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full" style={{ background: '#F3F4F6', color: '#4B5563' }}>
                            {c.numero_reserva || `#${c.id.slice(-5).toUpperCase()}`}
                          </span>
                          {temVolta && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                              style={{ background: '#E1F5EE', color: '#0F6E56' }}>
                              ↔ Ida e volta
                            </span>
                          )}
                          <SeloPagamento trechos={[c]} />
                          <SeloPrevisao previsao={badgePrevisaoRecebimento(c)} />
                          {badgeRepasse(c) && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                              style={{ background: '#F0F4FA', color: '#1D4ED8' }}>
                              {badgeRepasse(c)}
                            </span>
                          )}
                        </div>
                        {!varios && c.nome_servico && <p className="text-sm font-bold break-words" style={{ color: '#0F6E56' }}>{c.nome_servico}</p>}
                        {temVolta ? (
                          <>
                            <p className="text-sm font-semibold text-gray-800 truncate">
                              ↗ {trajeto(c.origem, c.destino)}
                            </p>
                            <p className="text-sm font-semibold text-gray-800 truncate">
                              ↙ {c.retorno_origem || c.destino} → {c.retorno_destino || c.origem}
                            </p>
                            <p className="text-xs text-gray-400 mt-0.5">
                              Ida {dataIda} {horaIda}
                              {dataVolta && ` · Volta ${dataVolta}${horaVolta ? ` ${horaVolta}` : ''}`}
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="text-sm font-semibold text-gray-800 truncate">
                              {trajeto(c.origem, c.destino)}
                            </p>
                            <p className="text-xs text-gray-400 mt-0.5">
                              {dataIda} às {horaIda}
                            </p>
                          </>
                        )}
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-1 rounded-full flex-shrink-0"
                        style={{ background: cor.bg, color: cor.text }}>
                        {cor.label}
                      </span>
                    </div>
                    <div className="flex items-end justify-between gap-2"
                      style={{ borderTop: '1px solid #f5f5f5', paddingTop: '8px' }}>
                      <div className="min-w-0">
                        {(() => {
                          const empr = empresaDoCard(c.cliente_id, c.cliente_nome, clientesOpcoes)
                          return empr ? (
                            <p className="text-xs font-semibold text-gray-700 truncate">🏢 {empr}</p>
                          ) : null
                        })()}
                        <p className="text-[10px] text-gray-400">{tm.clienteLabel}</p>
                        <p className="text-xs font-medium text-gray-700 truncate">{c.cliente_nome}</p>
                        {c.cliente_telefone && (
                          <p className="text-xs text-gray-400 mt-0.5">📞 {c.cliente_telefone}</p>
                        )}
                        {c.grupo_id && <p className="text-xs text-gray-600 mt-0.5 break-words">🚐 {c.veiculo_atribuido || 'Veículo a definir'}</p>}
                        {nomeMotorista && (
                          <p className="text-xs text-gray-400 mt-0.5">🚗 {nomeMotorista}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <p className="text-sm font-bold" style={{ color: '#0F6E56' }}>
                          R$ {Number(c.valor).toFixed(2).replace('.', ',')}
                        </p>
                        {c.status === 'pendente' && (
                          <button onClick={e => { e.stopPropagation(); abrirFicha(c) }}
                            className="px-2.5 py-1 rounded-lg text-[10px] font-medium"
                            style={{ background: '#FEF3C7', color: '#92400E' }}>
                            Ver ficha
                          </button>
                        )}
                        {c.status !== 'pendente' && (
                          <button onClick={e => { e.stopPropagation(); abrirEditar(c) }}
                            title="Editar atendimento"
                            className="px-2.5 py-1 rounded-lg text-[10px] font-medium"
                            style={{ background: '#E1F5EE', color: '#0F6E56' }}>
                            ✏️
                          </button>
                        )}
                        {c.status === 'confirmada' && (
                          <button onClick={e => { e.stopPropagation(); if (!perguntarQuaisCancelar([c.id])) cancelarCorrida([c.id]) }}
                            className="px-2.5 py-1 rounded-lg text-[10px] font-medium"
                            style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                            Cancelar
                          </button>
                        )}
                        {(c.status === 'cancelada' || c.status === 'recusada') && (
                          <button onClick={e => { e.stopPropagation(); apagarCorrida([c.id]) }}
                            className="px-2.5 py-1 rounded-lg text-[10px] font-medium"
                            style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                            🗑️
                          </button>
                        )}
                      </div>
                    </div>
                    {tipoOperacao === 'rota_fixa' && (
                      <button onClick={e => { e.stopPropagation(); setListaFretamento({ ida: c, volta: null }) }}
                        className="w-full mt-2 py-2 rounded-lg text-xs font-semibold"
                        style={{ background: '#E6F1FB', color: '#185FA5' }}>
                        📋 Lista de passageiros
                      </button>
                    )}
                  </div>
                )
              }

              /* ── Card par ida e volta ── */
              const { ida, volta } = grupo
              const statusKey = statusPar(ida, volta)
              const cor = STATUS_COR[statusKey] ?? STATUS_COR.confirmada
              const valorTotal = Number(ida.valor) + Number(volta.valor)
              const nomeMotorista = [ida.motoristas_empresa?.nome ?? volta.motoristas_empresa?.nome, nomeDoSegundo(ida)].filter(Boolean).join(' e ') || null
              const idsCancelar = [ida, volta].filter(c => c.status === 'confirmada').map(c => c.id)
              const tmPar = tipoMeta(ida.tipo_servico)

              return (
                <div key={`${ida.id}-${volta.id}`} className="bg-white rounded-2xl p-4 border border-gray-100" onClick={() => podeAbrirFichaTransfer(ida) ? abrirFicha(ida) : undefined} style={{ cursor: podeAbrirFichaTransfer(ida) ? 'pointer' : undefined }}>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                          style={{ background: tmPar.bg, color: tmPar.text }}>
                          {tmPar.badge}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full" style={{ background: '#F3F4F6', color: '#4B5563' }}>
                          {ida.numero_reserva || `#${ida.id.slice(-5).toUpperCase()}`}
                        </span>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                          style={{ background: '#E1F5EE', color: '#0F6E56' }}>
                          ↔ Ida e volta
                        </span>
                        <SeloPagamento trechos={[ida, volta]} />
                        <SeloPrevisao previsao={badgePrevisaoRecebimento(ida) ?? badgePrevisaoRecebimento(volta)} />
                        {/* Par ida-volta: mostra pendente se QUALQUER das duas
                            ainda esta a pagar. O gestor normalmente da baixa
                            das duas juntas, mas nao vale esconder o alerta
                            enquanto uma esta pendente. */}
                        {(badgeRepasse({ ...ida, status: statusKey }) || badgeRepasse({ ...volta, status: statusKey })) && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                            style={{ background: '#F0F4FA', color: '#1D4ED8' }}>
                            🤝 Repasse pendente
                          </span>
                        )}
                      </div>
                      {!varios && ida.nome_servico && <p className="text-sm font-bold break-words" style={{ color: '#0F6E56' }}>{ida.nome_servico}</p>}
                      <p className="text-sm font-semibold text-gray-800 truncate">
                        ↗ {trajeto(ida.origem, ida.destino)}
                      </p>
                      <p className="text-sm font-semibold text-gray-800 truncate">
                        ↙ {trajeto(volta.origem, volta.destino)}
                      </p>
                      {(() => {
                        const dataIda = `${ida.data_hora.slice(8, 10)}/${ida.data_hora.slice(5, 7)}/${ida.data_hora.slice(0, 4)}`
                        const dataVolta = `${volta.data_hora.slice(8, 10)}/${volta.data_hora.slice(5, 7)}/${volta.data_hora.slice(0, 4)}`
                        const horaIda = ida.data_hora.slice(11, 16)
                        const horaVolta = volta.data_hora.slice(11, 16)
                        return (
                          <p className="text-xs text-gray-400 mt-0.5">
                            {dataIda === dataVolta
                              ? `Ida ${horaIda} · Volta ${horaVolta} · ${dataIda}`
                              : `Ida ${dataIda} ${horaIda} · Volta ${dataVolta} ${horaVolta}`}
                          </p>
                        )
                      })()}
                    </div>
                    <span className="text-[10px] font-semibold px-2 py-1 rounded-full flex-shrink-0"
                      style={{ background: cor.bg, color: cor.text }}>
                      {cor.label}
                    </span>
                  </div>
                  <div className="flex items-end justify-between gap-2"
                    style={{ borderTop: '1px solid #f5f5f5', paddingTop: '8px' }}>
                    <div className="min-w-0">
                      {(() => {
                        const empr = empresaDoCard(ida.cliente_id, ida.cliente_nome, clientesOpcoes)
                        return empr ? (
                          <p className="text-xs font-semibold text-gray-700 truncate">🏢 {empr}</p>
                        ) : null
                      })()}
                      <p className="text-[10px] text-gray-400">{tmPar.clienteLabel}</p>
                      <p className="text-xs font-medium text-gray-700 truncate">{ida.cliente_nome}</p>
                      {ida.cliente_telefone && (
                        <p className="text-xs text-gray-400 mt-0.5">📞 {ida.cliente_telefone}</p>
                      )}
                      {ida.grupo_id && <p className="text-xs text-gray-600 mt-0.5 break-words">🚐 {ida.veiculo_atribuido || 'Veículo a definir'}</p>}
                      {nomeMotorista && (
                        <p className="text-xs text-gray-400 mt-0.5">🚗 {nomeMotorista}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <p className="text-sm font-bold" style={{ color: '#0F6E56' }}>
                        R$ {valorTotal.toFixed(2).replace('.', ',')}
                      </p>
                      {ida.status !== 'pendente' && (
                        <button onClick={e => { e.stopPropagation(); abrirEditar(ida, volta.id) }}
                          title="Editar atendimento (ida e volta)"
                          className="px-2.5 py-1 rounded-lg text-[10px] font-medium"
                          style={{ background: '#E1F5EE', color: '#0F6E56' }}>
                          ✏️
                        </button>
                      )}
                      {idsCancelar.length > 0 && (
                        <button onClick={e => { e.stopPropagation(); if (!perguntarQuaisCancelar(idsCancelar)) cancelarCorrida(idsCancelar) }}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-medium"
                          style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                          Cancelar
                        </button>
                      )}
                      {statusKey === 'cancelada' && (
                        <button onClick={e => { e.stopPropagation(); apagarCorrida([ida.id, volta.id]) }}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-medium"
                          style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                          🗑️
                        </button>
                      )}
                    </div>
                  </div>
                  {tipoOperacao === 'rota_fixa' && (
                    <button onClick={e => { e.stopPropagation(); setListaFretamento({ ida, volta }) }}
                      className="w-full mt-2 py-2 rounded-lg text-xs font-semibold"
                      style={{ background: '#E6F1FB', color: '#185FA5' }}>
                      📋 Lista de passageiros
                    </button>
                  )}
                </div>
              )
              })
              if (!varios) return cartoes
              const valem = inteiro.filter(c => c.status !== 'cancelada' && c.status !== 'recusada')
              const qtd = agruparPares(valem).length, fora = veiculos.length - qtd
              return (
                <div key={`servico-${bloco.grupo}`} className="rounded-2xl p-2 flex flex-col gap-2" style={{ background: '#D5EFE5' }}>
                  <div className="px-2 pt-1 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold break-words" style={{ color: '#085041' }}>
                        🚐 {inteiro[0].nome_servico || inteiro[0].cliente_nome}
                      </p>
                      <p className="text-xs" style={{ color: '#085041' }}>
                        {qtd} {qtd === 1 ? 'veículo' : 'veículos'} no mesmo serviço{fora > 0 ? ` · ${fora} ${fora === 1 ? 'cancelado' : 'cancelados'}` : ''}
                        {cartoes.length < veiculos.length ? ` · mostrando ${cartoes.length}` : ''}
                      </p>
                    </div>
                    <p className="text-sm font-bold flex-shrink-0" style={{ color: '#085041' }}>
                      {reais(valem.reduce((s, c) => s + Number(c.valor), 0))}
                    </p>
                  </div>
                  {cartoes}
                </div>
              )
            })}
          </div>
        )}

        {/* Passageiros agendados (rota_fixa) */}
        {tipoOperacao === 'rota_fixa' && agendamentosFiltrados.length > 0 && (
          <div className="flex flex-col gap-2">
            {corridasFiltradas.length > 0 && (
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mt-1">Passageiros agendados</p>
            )}
            {agendamentosFiltrados.map(ag => {
              const cor = STATUS_COR_AG[ag.status] ?? { bg: '#EFF6FF', text: '#1D4ED8', label: ag.status }
              const nomeMotorista = motoristasOpcoes.find(m => m.user_id === ag.motorista_id)?.nome ?? null
              const dp = ag.data_viagem.split('-')
              const dataFmt = dp.length === 3 ? `${dp[2]}/${dp[1]}/${dp[0]}` : ag.data_viagem
              return (
                <div key={ag.id} className="bg-white rounded-2xl p-4 border border-gray-100">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-800 truncate">
                        {ag.parada_origem} → {ag.parada_destino}
                      </p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {dataFmt} · {ag.turno === 'ida' ? 'Ida' : 'Volta'}
                      </p>
                    </div>
                    <span className="text-[10px] font-semibold px-2 py-1 rounded-full flex-shrink-0"
                      style={{ background: cor.bg, color: cor.text }}>
                      {cor.label}
                    </span>
                  </div>
                  <div className="flex items-end justify-between gap-2"
                    style={{ borderTop: '1px solid #f5f5f5', paddingTop: '8px' }}>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-gray-700 truncate">{ag.nome_passageiro}</p>
                      {nomeMotorista && (
                        <p className="text-xs text-gray-400 mt-0.5">🚗 {nomeMotorista}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <p className="text-sm font-bold" style={{ color: '#0F6E56' }}>
                        R$ {Number(ag.valor).toFixed(2).replace('.', ',')}
                      </p>
                      <button onClick={() => editarAgPassageiro(ag)}
                        className="px-2.5 py-1 rounded-lg text-[10px] font-medium"
                        style={{ background: '#E1F5EE', color: '#0F6E56' }}>
                        ✏️
                      </button>
                      {ag.status === 'agendado' && (
                        <button onClick={() => cancelarAgendamentoRF(ag.id)}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-medium"
                          style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                          Cancelar
                        </button>
                      )}
                      <button onClick={() => apagarAgendamentoRF(ag.id)}
                        className="px-2.5 py-1 rounded-lg text-[10px] font-medium"
                        style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                        🗑️
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
            {tipoOperacao === 'rota_fixa' && agendamentosFiltrados.length > 0 && (
              <button
                onClick={() => setModalPDFAberto(true)}
                className="w-full py-3 rounded-xl text-sm font-semibold mt-3 flex items-center justify-center gap-2"
                style={{ background: '#E6F1FB', color: '#185FA5' }}>
                📋 Gerar lista de passageiros (PDF)
              </button>
            )}
          </div>
        )}
      </div>

      {modalPDFAberto && (() => {
        const primeiraRota = rotasOpcoes[0]
        const primeiroMot = motoristasOpcoes[0]
        return (
          <ModalListaPassageirosPDF
            diaSelecionado={new Date(filtroData + 'T00:00:00')}
            passageiros={agendamentosFiltrados.map(ag => ({ id: ag.id, nome: ag.nome_passageiro }))}
            nomeMotoristaSugerido={primeiroMot?.nome || ''}
            origemSugerida={primeiraRota?.origem || ''}
            destinoSugerido={primeiraRota?.destino || ''}
            tituloEvento="ROTA FIXA"
            onFechar={() => setModalPDFAberto(false)}
          />
        )
      })()}

      {listaFretamento && (() => {
        const { ida, volta } = listaFretamento
        const dataIdaISO = ida.data_hora.slice(0, 10)
        const titulo = ida.tipo_servico === 'excursao' ? 'EXCURSÃO'
          : ida.tipo_servico === 'carro_fechado' ? 'CARRO FECHADO'
          : 'FRETAMENTO'
        return (
          <ListaPassageirosFretamento
            tabela="corridas_empresa"
            registroId={ida.id}
            titulo={ida.cliente_nome}
            subtitulo={`${trajeto(ida.origem, ida.destino)} · ${dataIdaISO.slice(8, 10)}/${dataIdaISO.slice(5, 7)}`}
            pdf={{
              dia: new Date(dataIdaISO + 'T00:00:00'),
              motorista: ida.motoristas_empresa?.nome ?? volta?.motoristas_empresa?.nome ?? '',
              origem: ida.origem,
              destino: ida.destino,
              horarioSaida: ida.data_hora.slice(11, 16),
              horarioVolta: volta ? volta.data_hora.slice(11, 16) : (ida.retorno_horario?.slice(0, 5) || ''),
              dataVolta: volta ? volta.data_hora.slice(0, 10) : (ida.retorno_data || ''),
              tituloEvento: titulo,
            }}
            onFechar={() => setListaFretamento(null)}
          />
        )
      })()}

      {/* Modal Voucher PDF — pra qualquer atendimento da ficha */}
      {voucherAberto && empresaFiscal && (() => {
        const c = voucherAberto.corrida
        const cli = voucherAberto.cliente
        const enderecoCliente = cli ? [
          [cli.endereco_rua, cli.endereco_numero].filter(Boolean).join(', '),
          cli.endereco_bairro,
          [cli.endereco_cidade, cli.endereco_estado].filter(Boolean).join('-'),
        ].filter(Boolean).join(', ') : null
        // Passageiros: P1 (obrigatorio no transfer) + P2 + adicionais
        const passageiros: string[] = []
        if (c.passageiro1_nome) passageiros.push(c.passageiro1_nome)
        if (c.nome_passageiro2) passageiros.push(c.nome_passageiro2)
        for (const p of (c.passageiros_adicionais || [])) {
          if (p?.nome) passageiros.push(p.nome)
        }
        const motoristaDoc = (x: Corrida) => {
          const m = x.motorista_id ? motoristaInfo(x, x.motorista_id) : null
          if (!m) return null
          const veiculo = x.veiculo_atribuido || [m.veiculo, m.cor, m.placa].filter(Boolean).join(' · ') || null
          return {
            nome: m.nome,
            telefone: m.telefone,
            veiculo,
            fotos: fotosDoVeiculo(veiculo, carrosEmpresa),
            cnh: m.cnh_numero ? { numero: m.cnh_numero, vencimento: m.cnh_vencimento ?? null } : null,
          }
        }
        const trechosDoc = [c, voltaDaFicha && voltaDaFicha.id !== c.id ? voltaDaFicha : null].filter((x): x is Corrida => !!x)
        const pagoTrechos = trechosDoc.some(x => x.status_pagamento) ? trechosDoc.reduce((t, x) => t + jaPago(x), 0) : 0
        const pagoReembolsos = (voucherAberto.reembolsos || []).reduce((t: number, r: any) => t + (r.reembolsado_em ? Number(r.valor) || 0 : 0), 0)
        // Numero exibido: usa numero_reserva se existe (formato "AMES2025-1234")
        const num = c.numero_reserva ? String(c.numero_reserva) : c.id.slice(-5).toUpperCase()
        const { nome: nomeDoc, solicitante: solicitanteDoc } = nomeParaDocumento(cli, c.cliente_nome)
        return (
          <ModalGerarVoucher
            empresa={empresaFiscal}
            cliente={{
              nome: nomeDoc,
              solicitante: solicitanteDoc,
              telefone: c.cliente_telefone,
              email: c.email_solicitante,
              endereco_linha: enderecoCliente,
            }}
            atendimento={{
              numero: num,
              tipo_servico: c.tipo_servico,
              nome_servico: c.nome_servico,
              carga: c.carga_descricao || (ehVanCargo(c.veiculo_atribuido) && passageiros.length === 0 ? 'A confirmar' : null),
              subtitulo_servico: null,
              embarque: ehPorTempo(c.tipo_servico)
                ? [[c.rua, c.numero].filter(Boolean).join(', '), c.complemento, [c.bairro, c.municipio].filter(Boolean).join(' - ')].filter(Boolean).join(', ') || null
                : null,
              origem: c.origem,
              destino: c.destino,
              data_hora: c.data_hora,
              data_hora_termino: c.data_hora_termino,
              numero_voo: c.numero_voo,
              passageiros_nomes: passageiros,
              passageiros_contato: [
                { nome: c.passageiro1_nome, telefone: c.passageiro1_telefone },
                { nome: c.nome_passageiro2, telefone: c.telefone_passageiro2 },
                ...(c.passageiros_adicionais || []),
              ].flatMap(p => p?.nome ? [{ nome: p.nome, telefone: p.telefone || null }] : []),
              responsavel: responsavelParaMotorista(c, mostrarResponsavel),
              motorista: motoristaDoc(c),
              // O carro é um só: já sai no motorista principal.
              motorista2: (m => m && { ...m, veiculo: null, fotos: [] })(c.motorista2_id ? motoristaDoc(visaoDoSegundo(c)) : null),
              observacoes: c.observacoes,
              descricao_servico: null,
              trajetos: (c.trajetos as any) || null,
              paradas: c.paradas_atendimento,
              valor: Number(c.valor) || 0,
              excedentes: (c.excedentes?.aplicado?.itens || []).map(i => ({ descricao: i.descricao, total: i.total })),
              volta: voltaDaFicha && voltaDaFicha.id !== c.id ? {
                origem: voltaDaFicha.origem,
                destino: voltaDaFicha.destino,
                data_hora: voltaDaFicha.data_hora,
                valor: voltaSemPreco(voltaDaFicha) ? null : Number(voltaDaFicha.valor) || 0,
                motorista: motoristaDoc(voltaDaFicha),
                excedentes: (voltaDaFicha.excedentes?.aplicado?.itens || []).map(i => ({ descricao: i.descricao, total: i.total })),
              } : null,
              pagamento: pagoTrechos > 0 ? {
                pago: pagoTrechos + pagoReembolsos,
                restante_ate: trechosDoc.find(x => x.status_pagamento !== 'recebido' && x.data_prevista_pagamento)?.data_prevista_pagamento ?? null,
              } : null,
              reembolsos: (voucherAberto.reembolsos || []).map((r: any) => ({
                descricao: r.descricao ?? null,
                categoria: r.categoria ?? null,
                data: r.data ?? null,
                valor: Number(r.valor) || 0,
              })),
            }}
            emailCliente={c.email_solicitante}
            onFechar={() => setVoucherAberto(null)}
            modo={voucherAberto.modo || 'voucher'}
          />
        )
      })()}

      {/* Modal Recibo PDF — so aparece quando gestor clica no botao
          (que so aparece pra atendimentos com status_pagamento='recebido') */}
      {reciboAberto && empresaFiscal && (() => {
        const c = reciboAberto.corrida
        const cli = reciboAberto.cliente
        const enderecoCliente = cli ? [
          [cli.endereco_rua, cli.endereco_numero].filter(Boolean).join(', '),
          cli.endereco_bairro,
          [cli.endereco_cidade, cli.endereco_estado].filter(Boolean).join('-'),
        ].filter(Boolean).join(', ') : null
        const num = c.numero_reserva ? String(c.numero_reserva) : c.id.slice(-5).toUpperCase()
        const { nome: nomeDoc, solicitante: solicitanteDoc } = nomeParaDocumento(cli, c.cliente_nome)
        return (
          <ModalGerarRecibo
            empresa={empresaFiscal}
            cliente={{
              nome: nomeDoc,
              solicitante: solicitanteDoc,
              telefone: c.cliente_telefone,
              email: c.email_solicitante,
              endereco_linha: enderecoCliente,
            }}
            atendimento={{
              numero: num,
              tipo_servico: c.tipo_servico,
              nome_servico: c.nome_servico,
              origem: c.origem,
              destino: c.destino,
              data_hora: c.data_hora,
              valor: Number(c.valor) || 0,
              valor_recebido: c.valor_recebido != null ? Number(c.valor_recebido) : null,
              forma_pagamento: c.forma_pagamento,
              data_pagamento: c.data_pagamento,
            }}
            emailCliente={c.email_solicitante}
            onFechar={() => setReciboAberto(null)}
            reembolsos={(reciboAberto.reembolsos || []).map((r: any) => ({
              data: r.data,
              descricao: r.descricao || '(sem descrição)',
              categoria: r.categoria,
              valor: Number(r.valor) || 0,
            }))}
          />
        )
      })()}

      {/* Modal Recibo de repasse pro motorista — so acessivel via botao
          que so aparece quando ha valor_repasse configurado. */}
      {repasseAberto && empresaFiscal && (() => {
        const c = repasseAberto
        const mot = motoristaInfo(c, c.motorista_id ?? '')
        if (!mot) return null
        const num = c.numero_reserva ? String(c.numero_reserva) : c.id.slice(-5).toUpperCase()
        // Breakdown: excedentes aplicados detalhados + reembolsos pagos ao
        // motorista (estacionamento etc) — Julimar 2026-12-01 quer ver o
        // total real pago no recibo, nao so o valor_repasse_motorista cru.
        const excedentesAplicados = (c.excedentes?.aplicado?.itens || []).map(i => ({
          descricao: i.descricao,
          // O item tem `total` cobrado do cliente. O repasse do motorista
          // vem do `pct_repasse` das condicoes: total * pct / 100.
          // Fallback 100% se nao houver pct (nao deveria acontecer).
          total_repasse: Math.round(Number(i.total) * (Number(c.excedentes?.condicoes?.pct_repasse ?? 0) || 100) / 100 * 100) / 100,
        }))
        const reembolsosPagos = reembolsosMotoristaPagosFicha.filter(r => !c.segundo && r.corrida_id === c.id).map(r => ({
          descricao: r.categoria + (r.descricao ? ` — ${r.descricao}` : ''),
          valor: Number(r.valor) || 0,
          data: r.data,
        }))
        return (
          <ModalGerarReciboRepasse
            empresa={empresaFiscal}
            motorista={{
              nome: mot.nome,
              documento: null,  // motoristas_empresa nao tem CPF hoje — fica em branco
              telefone: mot.telefone,
              veiculo: mot.veiculo,
              placa: mot.placa,
            }}
            atendimento={{
              numero: num,
              origem: c.origem,
              destino: c.destino,
              data_hora: c.data_hora,
            }}
            valor_repasse={Number(c.valor_repasse_motorista) || 0}
            excedentes={excedentesAplicados}
            reembolsos_pagos={reembolsosPagos}
            data_pagamento={c.data_pagamento}
            forma_pagamento={c.forma_pagamento}
            onFechar={() => setRepasseAberto(null)}
          />
        )
      })()}

      {/* Modal — baixa do repasse ao motorista (Fase 2, 2026-09-22).
          Simples: data + forma. Reaberto pra editar/desfazer. */}
      {baixaRepasseAberta && (() => {
        const c = baixaRepasseAberta
        const mot = motoristaInfo(c, c.motorista_id ?? '')
        const editando = c.repasse_status === 'pago'
        const voltaRepPend = voltaRepassePendente(c)
        // Reembolsos ao motorista que vao entrar NESTA baixa — depende do
        // checkbox de incluir volta (se tirar, os reembolsos dela nao somam).
        const idsBaixar = new Set<string>([c.id, ...(baixaRepasseIncluirVolta && voltaRepPend ? [voltaRepPend.id] : [])])
        const reembDaBaixa = reembolsosMotoristaPend.filter(r => r.corrida_id && idsBaixar.has(r.corrida_id))
        const totalReembolsos = reembDaBaixa.reduce((s, r) => s + Number(r.valor), 0)
        const repasseBase = Number(c.valor_repasse_motorista) || 0
        const repasseVolta = baixaRepasseIncluirVolta && voltaRepPend ? Number(voltaRepPend.valor_repasse_motorista) || 0 : 0
        const totalRepasse = repasseBase + repasseVolta + (baixaRepasseIncluirReembolsos ? totalReembolsos : 0)
        const fmt = (n: number) => `R$ ${n.toFixed(2).replace('.', ',')}`
        return (
          <div className="fixed inset-0 z-[70] flex items-end justify-center" style={{ background: 'rgba(0,0,0,0.4)' }} onClick={() => setBaixaRepasseAberta(null)}>
            <div className="w-full max-w-md bg-white rounded-t-2xl p-5 pb-24 flex flex-col gap-3" style={{ maxHeight: '92dvh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <p className="text-base font-bold text-gray-800">
                  {editando ? '✏️ Editar baixa do repasse' : '✓ Marcar repasse como pago'}
                </p>
                <button onClick={() => setBaixaRepasseAberta(null)} className="text-gray-400 text-xl leading-none">✕</button>
              </div>

              <div className="rounded-xl p-3" style={{ background: '#F5F6F8' }}>
                <p className="text-xs text-gray-500">
                  {mot?.nome || 'Motorista'} · {trajeto(c.origem, c.destino)}
                </p>
                {totalReembolsos > 0 && baixaRepasseIncluirReembolsos ? (
                  <div className="mt-1 text-sm text-gray-800">
                    <p>Repasse do atendimento: <span className="font-semibold">{fmt(repasseBase)}</span></p>
                    {repasseVolta > 0 && (
                      <p>Repasse da volta: <span className="font-semibold">{fmt(repasseVolta)}</span></p>
                    )}
                    {reembDaBaixa.map(r => (
                      <p key={r.id} className="text-xs text-gray-600">
                        + Reembolso {r.categoria}
                        {r.descricao ? ` (${r.descricao})` : ''}: <span className="font-semibold">{fmt(Number(r.valor))}</span>
                      </p>
                    ))}
                    <p className="mt-1 pt-1 text-sm font-bold" style={{ borderTop: '1px dashed #d1d5db', color: '#0F6E56' }}>
                      Total ao motorista: {fmt(totalRepasse)}
                    </p>
                  </div>
                ) : (
                  <p className="text-sm font-semibold text-gray-800 mt-0.5">
                    Repasse: {fmt(repasseBase + repasseVolta)}
                  </p>
                )}
              </div>

              <Campo label="Data do pagamento">
                <input type="date" value={baixaRepasseData}
                  onChange={e => setBaixaRepasseData(e.target.value)}
                  className="campo-input" />
              </Campo>

              <Campo label="Forma de pagamento">
                <select value={baixaRepasseForma}
                  onChange={e => setBaixaRepasseForma(e.target.value as any)}
                  className="campo-input">
                  <option value="pix">Pix</option>
                  <option value="dinheiro">Dinheiro</option>
                  <option value="transferencia">Transferência bancária</option>
                  <option value="cartao">Cartão</option>
                </select>
              </Campo>

              {voltaRepPend && (
                <label className="flex items-start gap-2 rounded-xl p-3 border cursor-pointer"
                  style={{ background: '#EEEDFE', borderColor: '#AFA9EC' }}>
                  <input type="checkbox" checked={baixaRepasseIncluirVolta}
                    onChange={e => setBaixaRepasseIncluirVolta(e.target.checked)}
                    className="mt-0.5" />
                  <span className="text-xs" style={{ color: '#3C3489' }}>
                    <span className="font-bold">🔁 Incluir também o repasse da volta</span>
                    {' '}— R$ {(Number(voltaRepPend.valor_repasse_motorista) || 0).toFixed(2).replace('.', ',')}, mesma data e forma de pagamento
                  </span>
                </label>
              )}

              {reembDaBaixa.length > 0 && !editando && (
                <label className="flex items-start gap-2 rounded-xl p-3 border cursor-pointer"
                  style={{ background: '#FEF9E7', borderColor: '#FAC775' }}>
                  <input type="checkbox" checked={baixaRepasseIncluirReembolsos}
                    onChange={e => setBaixaRepasseIncluirReembolsos(e.target.checked)}
                    className="mt-0.5" />
                  <span className="text-xs" style={{ color: '#854F0B' }}>
                    <span className="font-bold">💰 Incluir reembolso ao motorista</span>
                    {' '}— {reembDaBaixa.length} despesa{reembDaBaixa.length > 1 ? 's' : ''} que ele pagou do bolso ({fmt(totalReembolsos)}). Ao confirmar, elas ficam marcadas como pagas ao motorista.
                  </span>
                </label>
              )}

              <button onClick={confirmarBaixaRepasse} disabled={baixaRepasseSalvando || !baixaRepasseData}
                className="w-full py-3 rounded-xl text-sm font-bold text-white disabled:opacity-40"
                style={{ background: '#0F6E56' }}>
                {baixaRepasseSalvando ? 'Salvando…' : editando ? 'Salvar alteração' : '✓ Confirmar pagamento'}
              </button>
            </div>
          </div>
        )
      })()}

      {/* Modal — baixa direta do PAGAMENTO DO CLIENTE (2026-09-23).
          Atalho de um clique: data + valor + forma. Reaberto pra editar. */}
      {baixaPagamentoAberta && (() => {
        const c = baixaPagamentoAberta
        const editando = c.status_pagamento === 'recebido'
        const voltaPend = voltaPendenteDaBaixa(c)
        // Reembolsos que vao entrar NESTA baixa — depende do checkbox de
        // incluir volta (se tirar, os reembolsos dela nao entram).
        const idsBaixar = new Set<string>([c.id, ...(baixaIncluirVolta && voltaPend ? [voltaPend.id] : [])])
        const reembDaBaixa = reembolsosClientePend.filter(r => r.corrida_id && idsBaixar.has(r.corrida_id))
        const totalReembCliente = reembDaBaixa.reduce((s, r) => s + Number(r.valor), 0)
        const fmtPag = (n: number) => `R$ ${n.toFixed(2).replace('.', ',')}`
        return (
          <div className="fixed inset-0 z-[70] flex items-end justify-center" style={{ background: 'rgba(0,0,0,0.4)' }} onClick={() => setBaixaPagamentoAberta(null)}>
            <div className="w-full max-w-md bg-white rounded-t-2xl p-5 pb-24 flex flex-col gap-3" style={{ maxHeight: '92dvh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <p className="text-base font-bold text-gray-800">
                  {editando ? '✏️ Editar baixa do pagamento' : '✓ Marcar pagamento como recebido'}
                </p>
                <button onClick={() => setBaixaPagamentoAberta(null)} className="text-gray-400 text-xl leading-none">✕</button>
              </div>

              <div className="rounded-xl p-3" style={{ background: '#F5F6F8' }}>
                <p className="text-xs text-gray-500">
                  {c.cliente_nome} · {trajeto(c.origem, c.destino)}
                </p>
                {reembDaBaixa.length > 0 && baixaIncluirReembolsosCliente ? (
                  <div className="mt-1 text-sm text-gray-800">
                    <p>Valor do atendimento: <span className="font-semibold">{fmtPag(Number(c.valor) || 0)}</span></p>
                    {reembDaBaixa.map(r => (
                      <p key={r.id} className="text-xs text-gray-600">
                        + Reembolso {r.categoria}
                        {r.descricao ? ` (${r.descricao})` : ''}: <span className="font-semibold">{fmtPag(Number(r.valor))}</span>
                      </p>
                    ))}
                    <p className="mt-1 pt-1 text-sm font-bold" style={{ borderTop: '1px dashed #d1d5db', color: '#0F6E56' }}>
                      Total recebido do cliente: {fmtPag((Number(c.valor) || 0) + totalReembCliente)}
                    </p>
                  </div>
                ) : (
                  <p className="text-sm font-semibold text-gray-800 mt-0.5">
                    Valor do atendimento: {fmtPag(Number(c.valor) || 0)}
                  </p>
                )}
              </div>

              <Campo label="Data do recebimento">
                <input type="date" value={baixaPagamentoData}
                  onChange={e => setBaixaPagamentoData(e.target.value)}
                  className="campo-input" />
              </Campo>

              <Campo label="Valor recebido (R$)">
                <CampoValor value={baixaPagamentoValor} onChange={setBaixaPagamentoValor} />
              </Campo>

              <Campo label="Forma de pagamento">
                <select value={baixaPagamentoForma}
                  onChange={e => setBaixaPagamentoForma(e.target.value)}
                  className="campo-input">
                  <option value="pix">Pix</option>
                  <option value="dinheiro">Dinheiro</option>
                  <option value="cartao">Cartão</option>
                  <option value="faturado">Faturado</option>
                </select>
              </Campo>

              {voltaPend && (
                <label className="flex items-start gap-2 rounded-xl p-3 border cursor-pointer"
                  style={{ background: '#EEEDFE', borderColor: '#AFA9EC' }}>
                  <input type="checkbox" checked={baixaIncluirVolta}
                    onChange={e => setBaixaIncluirVolta(e.target.checked)}
                    className="mt-0.5" />
                  <span className="text-xs" style={{ color: '#3C3489' }}>
                    <span className="font-bold">🔁 Incluir também a volta</span>
                    {' '}— R$ {(Number(voltaPend.valor) || 0).toFixed(2).replace('.', ',')}, mesma data e forma de pagamento
                  </span>
                </label>
              )}

              {reembDaBaixa.length > 0 && !editando && (
                <label className="flex items-start gap-2 rounded-xl p-3 border cursor-pointer"
                  style={{ background: '#FEF9E7', borderColor: '#FAC775' }}>
                  <input type="checkbox" checked={baixaIncluirReembolsosCliente}
                    onChange={e => setBaixaIncluirReembolsosCliente(e.target.checked)}
                    className="mt-0.5" />
                  <span className="text-xs" style={{ color: '#854F0B' }}>
                    <span className="font-bold">💰 Cliente pagou os reembolsos junto</span>
                    {' '}— {reembDaBaixa.length} despesa{reembDaBaixa.length > 1 ? 's' : ''} reembolsável{reembDaBaixa.length > 1 ? 'is' : ''} ({fmtPag(totalReembCliente)}). Ao confirmar, entra no recibo do cliente.
                  </span>
                </label>
              )}

              <button onClick={confirmarBaixaPagamento} disabled={baixaPagamentoSalvando || !baixaPagamentoData}
                className="w-full py-3 rounded-xl text-sm font-bold text-white disabled:opacity-40"
                style={{ background: '#0F6E56' }}>
                {baixaPagamentoSalvando ? 'Salvando…' : editando ? 'Salvar alteração' : '✓ Confirmar recebimento'}
              </button>
            </div>
          </div>
        )
      })()}

      {cancelarVeiculo && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.45)' }}
          onClick={() => setCancelarVeiculo(null)}>
          <div role="dialog" aria-modal="true" aria-labelledby="titulo-cancelar" onClick={e => e.stopPropagation()}
            className="bg-white rounded-2xl p-5 w-full max-w-sm flex flex-col gap-3">
            <p id="titulo-cancelar" className="text-base font-bold text-gray-800">Cancelar qual veículo?</p>
            <p className="text-sm text-gray-600">
              Este serviço tem {cancelarVeiculo.qtd} veículos em aberto. Os dados ficam salvos e você pode reativar depois.
            </p>
            {([...(cancelarVeiculo.soIda ? [['Só a ida deste veículo', [cancelarVeiculo.soIda]]] : []), ['Só este veículo', cancelarVeiculo.ids], [`Todos os ${cancelarVeiculo.qtd} veículos`, cancelarVeiculo.todos]] as [string, string[]][]).map(([texto, ids]) => (
              <button key={texto} type="button"
                onClick={async () => {
                  setCancelarVeiculo(null)
                  await cancelarCorrida(ids)
                  setCorridaFicha(p => p && ids.includes(p.id) ? { ...p, status: 'cancelada' } : p)
                  setVoltaDaFicha(p => p && ids.includes(p.id) ? { ...p, status: 'cancelada' } : p)
                }}
                className="w-full py-3 rounded-xl text-sm font-bold" style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                {texto}
              </button>
            ))}
            <button type="button" onClick={() => setCancelarVeiculo(null)} className="w-full py-3 rounded-xl text-sm font-semibold text-gray-700 border border-gray-200">
              Voltar, não cancelar
            </button>
          </div>
        </div>
      )}

      {/* Modal ficha de solicitação pendente (transfer) */}
      {modalFichaAberto && corridaFicha && (
        <div className="fixed inset-0 z-[60] flex flex-col" style={{ background: '#fff' }}>
          <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-4 flex items-center gap-3 flex-shrink-0">
            <button onClick={() => setModalFichaAberto(false)} style={{ color: '#9FE1CB' }} className="text-2xl">‹</button>
            <div className="flex-1">
              <p style={{ color: '#E1F5EE' }} className="text-sm font-semibold">Solicitação de Atendimento</p>
            </div>
            <span className="text-[11px] font-semibold px-2 py-1 rounded-full"
              style={{ background: STATUS_COR[corridaFicha.status]?.bg ?? '#FEF3C7', color: STATUS_COR[corridaFicha.status]?.text ?? '#92400E' }}>
              {STATUS_COR[corridaFicha.status]?.label ?? corridaFicha.status}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto px-4 pt-4 pb-24 flex flex-col gap-3">

            {/* Atendimento */}
            <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Atendimento</p>
                {corridaFicha.tipo_servico !== 'fretamento' && corridaFicha.tipo_servico !== 'excursao' && (() => {
                  // Acao aqui e SO da ida — ida e volta sao linhas separadas
                  // em corridas_empresa e agora tratadas de forma independente
                  // (antes cancelar/excluir aqui derrubava as duas juntas, sem
                  // jeito de mexer so na volta quando o cliente cancelava so
                  // ela). Pedido Rogerio 2026-07-31.
                  const idsAcao = [corridaFicha.id]
                  const statusFicha = corridaFicha.status
                  const eCancelada = statusFicha === 'cancelada'
                  const eConcluida = statusFicha === 'concluida'
                  return (
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        onClick={() => {
                          const c = corridaFicha
                          const voltaId = voltaDaFicha?.id
                          setModalFichaAberto(false)
                          abrirEditar(c, voltaId)
                        }}
                        title="Editar"
                        className="px-2.5 py-1 rounded-lg text-[10px] font-medium"
                        style={{ background: '#E1F5EE', color: '#0F6E56' }}>
                        ✏️
                      </button>
                      {!eCancelada && !eConcluida && (
                        <button
                          onClick={async () => {
                            if (perguntarQuaisCancelar([corridaFicha, voltaDaFicha].filter(c => c?.status === 'confirmada' || c?.status === 'pendente').map(c => c!.id), voltaDaFicha ? corridaFicha.id : undefined)) return
                            const msg = voltaDaFicha
                              ? 'Cancelar apenas a IDA? A volta continua como está — cancele ela separadamente se for o caso.'
                              : 'Cancelar este agendamento? Os dados ficam salvos e você pode reativar depois.'
                            if (!confirm(msg)) return
                            await cancelarCorrida(idsAcao)
                            setCorridaFicha(prev => prev ? { ...prev, status: 'cancelada' } : prev)
                          }}
                          title={voltaDaFicha ? 'Cancelar só a ida' : 'Cancelar (mantém os dados)'}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-medium"
                          style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                          ❌ Cancelar{voltaDaFicha ? ' ida' : ''}
                        </button>
                      )}
                      {(eCancelada || eConcluida) && (
                        <button
                          onClick={async () => {
                            const alvo = eConcluida ? 'em_andamento' : 'pendente'
                            // Fica colado no ✏️ Editar e mudava o status num
                            // toque so (Julimar 2026-12-10: ficha concluida
                            // virou "em andamento" no app do motorista e saiu
                            // do "A receber" do financeiro).
                            if (!confirm(eConcluida
                              ? 'Voltar este atendimento para EM ANDAMENTO?\n\nEle deixa de contar como concluído: volta a aparecer como em andamento no app do motorista e sai do "A receber" do financeiro até ser finalizado de novo.'
                              : 'Reativar este atendimento cancelado?')) return
                            await reativarCorrida(idsAcao, alvo)
                            setCorridaFicha(prev => prev ? { ...prev, status: alvo } : prev)
                          }}
                          title={eConcluida ? 'Voltar para Em andamento' : 'Reativar agendamento'}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-medium"
                          style={{ background: '#E1F5EE', color: '#0F6E56' }}>
                          ↩️ Reativar
                        </button>
                      )}
                      <button
                        onClick={() => {
                          const c = corridaFicha
                          const voltaId = voltaDaFicha?.id
                          setModalFichaAberto(false)
                          abrirDuplicar(c, voltaId)
                        }}
                        title="Duplicar: cria um atendimento novo com os mesmos dados (o original não muda)"
                        className="px-2.5 py-1 rounded-lg text-[10px] font-medium"
                        style={{ background: '#EEF2FF', color: '#3730A3' }}>
                        📋 Duplicar
                      </button>
                      <button
                        onClick={async () => {
                          const msg = voltaDaFicha
                            ? 'Apagar definitivamente a IDA? A volta continua salva separadamente. Os dados da ida serão perdidos.'
                            : 'Apagar definitivamente este agendamento? Os dados serão perdidos.'
                          if (!confirm(msg)) return
                          for (const id of idsAcao) {
                            const erroApagar = await apagarCorridaDoBanco(id)
                            if (erroApagar) { alert('Erro ao apagar: ' + erroApagar); return }
                          }
                          setCorridas(prev => prev.filter(c => !idsAcao.includes(c.id)))
                          setModalFichaAberto(false)
                        }}
                        title={voltaDaFicha ? 'Excluir só a ida' : 'Excluir definitivamente'}
                        className="px-2.5 py-1 rounded-lg text-[10px] font-medium"
                        style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                        🗑️
                      </button>
                    </div>
                  )
                })()}
              </div>
              {corridaFicha.nome_servico && (
                <p className="text-lg font-bold break-words" style={{ color: '#0F6E56' }}>{corridaFicha.nome_servico}</p>
              )}
              {(() => {
                const ts = corridaFicha.tipo_servico
                const trajetosArr = Array.isArray(corridaFicha.trajetos) ? corridaFicha.trajetos : []
                // Considera "dispose" (diária/city_tour) quando o tipo bate OU quando
                // já tem dados típicos de dispose (trajetos ou término) — cobre caso
                // do usuário ter salvado com tipo antigo antes das mudanças.
                const ehDispose = ehServicoDispose(ts) || !!corridaFicha.data_hora_termino || trajetosArr.length > 0
                return (
                  <>
                    {ehDispose ? (
                      <p className="text-base font-bold text-gray-800">
                        📍 {corridaFicha.origem}
                        {corridaFicha.destino ? ` → ${corridaFicha.destino}` : ''}
                      </p>
                    ) : (
                      <p className="text-base font-bold text-gray-800">{trajeto(corridaFicha.origem, corridaFicha.destino)}</p>
                    )}
                    <p className="text-sm text-gray-600">
                      {ehDispose ? '▶️ Início: ' : '📅 '}
                      {corridaFicha.data_hora.slice(8,10)}/{corridaFicha.data_hora.slice(5,7)}/{corridaFicha.data_hora.slice(0,4)} às {corridaFicha.data_hora.slice(11,16)}
                    </p>
                    {/* Tamanho do grupo — sem isso o gestor não sabe qual
                        veículo mandar no carro fechado. */}
                    {corridaFicha.quantidade_passageiros != null && corridaFicha.quantidade_passageiros > 0 && (
                      <p className="text-sm text-gray-600">
                        👥 {corridaFicha.quantidade_passageiros} {corridaFicha.quantidade_passageiros === 1 ? 'pessoa' : 'pessoas'}
                      </p>
                    )}
                    {corridaFicha.data_hora_termino && (
                      <p className="text-sm text-gray-600">
                        ⏹️ Término: {corridaFicha.data_hora_termino.slice(8,10)}/{corridaFicha.data_hora_termino.slice(5,7)}/{corridaFicha.data_hora_termino.slice(0,4)} às {corridaFicha.data_hora_termino.slice(11,16)}
                      </p>
                    )}
                  </>
                )
              })()}
              {(ehServicoDispose(corridaFicha.tipo_servico) || !!corridaFicha.data_hora_termino || (Array.isArray(corridaFicha.trajetos) && corridaFicha.trajetos.length > 0)) && (() => {
                const trajetos = Array.isArray(corridaFicha.trajetos) ? corridaFicha.trajetos : []
                return (
                  <div className="rounded-xl p-3 mt-1 flex flex-col gap-2" style={{ background: '#F0FDF4', border: '1px solid #BBF7D0' }}>
                    <p className="text-xs font-semibold" style={{ color: '#166534' }}>
                      🗺️ Trajetos{trajetos.length > 0 ? ` (${trajetos.length})` : ''}
                    </p>
                    {trajetos.length === 0 && (
                      <p className="text-xs text-gray-500 italic">Nenhum trajeto ainda. Adicione conforme os locais forem sendo visitados.</p>
                    )}
                    {trajetos.length > 0 && (
                      <ol className="text-sm text-gray-700 flex flex-col gap-1" style={{ paddingLeft: '18px', listStyleType: 'decimal' }}>
                        {trajetos.map((t, i) => (
                          <li key={i} className="flex items-center justify-between gap-2">
                            <span className="flex-1 break-words">{t}</span>
                            <button
                              type="button"
                              onClick={() => removerTrajetoInline(corridaFicha, i)}
                              title="Remover este trajeto"
                              className="text-xs font-semibold text-red-500 px-2 flex-shrink-0">
                              ✕
                            </button>
                          </li>
                        ))}
                      </ol>
                    )}
                    <div className="flex gap-2 items-center mt-1">
                      <input
                        value={novoTrajetoFicha}
                        onChange={e => setNovoTrajetoFicha(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter' && novoTrajetoFicha.trim()) {
                            e.preventDefault()
                            adicionarTrajetoInline(corridaFicha, novoTrajetoFicha)
                          }
                        }}
                        placeholder="Ex: Restaurante Fasano, Shopping..."
                        className="campo-input flex-1"
                        style={{ fontSize: '13px' }}
                      />
                      <button
                        type="button"
                        onClick={() => adicionarTrajetoInline(corridaFicha, novoTrajetoFicha)}
                        disabled={salvandoTrajetoFicha || !novoTrajetoFicha.trim()}
                        className="px-3 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-40 flex-shrink-0"
                        style={{ background: '#166534' }}>
                        {salvandoTrajetoFicha ? 'Salvando…' : '+ Adicionar'}
                      </button>
                    </div>
                  </div>
                )
              })()}
              {tipoOperacao !== 'rota_fixa' && (
                <AndamentoAtendimento iniciado={corridaFicha.iniciado_em} embarcado={corridaFicha.embarcado_em} finalizado={corridaFicha.finalizado_em} />
              )}
              {/* Quilometragem — transfer, diária, city tour. Sempre visível
                  nessas modalidades; conteúdo varia por status:
                    - confirmada: só mostra se já preenchido (edição via form)
                    - em_andamento / concluida: mostra valores salvos
                  Os INPUTS inline pra registrar KM ficam nos blocos de
                  ação (Marcar como em andamento / Marcar como concluído). */}
              {(ehTransferOuViagem(corridaFicha.tipo_servico) || ehServicoDispose(corridaFicha.tipo_servico)) && (corridaFicha.km_inicial != null || corridaFicha.km_final != null) && (() => {
                const kmI = corridaFicha.km_inicial
                const kmF = corridaFicha.km_final
                const total = kmI != null && kmF != null && kmF >= kmI ? kmF - kmI : null
                return (
                  <div className="rounded-xl p-3 mt-1" style={{ background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
                    <p className="text-xs font-semibold mb-1" style={{ color: '#1D4ED8' }}>🛞 Quilometragem</p>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">
                        Inicial: <strong>{kmI != null ? String(kmI).replace('.', ',') : '—'}</strong>
                        {corridaFicha.iniciado_em && <span className="text-xs text-gray-400"> ({horaLocal(corridaFicha.iniciado_em)}h)</span>}
                      </span>
                      <span className="text-gray-600">
                        Final: <strong>{kmF != null ? String(kmF).replace('.', ',') : '—'}</strong>
                        {corridaFicha.finalizado_em && <span className="text-xs text-gray-400"> ({horaLocal(corridaFicha.finalizado_em)}h)</span>}
                      </span>
                    </div>
                    {total != null && (
                      <p className="text-sm font-bold mt-1" style={{ color: '#1D4ED8' }}>Total: {total.toFixed(1).replace('.', ',')} km</p>
                    )}
                  </div>
                )
              })()}
              {corridaFicha.numero_voo && (
                <p className="text-sm text-gray-600">✈️ Voo: {corridaFicha.numero_voo}</p>
              )}
              {corridaFicha.forma_pagamento && corridaFicha.forma_pagamento !== 'a_definir' && (
                <p className="text-sm text-gray-600">💳 Pagamento: {{
                  cartao: 'Cartão', pix: 'Pix', faturado: 'Faturado',
                  dinheiro: 'Dinheiro'
                }[corridaFicha.forma_pagamento] ?? corridaFicha.forma_pagamento}</p>
              )}
              {Number(corridaFicha.valor) > 0 && (
                <p className="text-sm font-semibold" style={{ color: '#0F6E56' }}>
                  R$ {Number(corridaFicha.valor).toFixed(2).replace('.', ',')}{voltaSemPreco(voltaDaFicha) ? ' · ida e volta' : ''}
                </p>
              )}
              {/* Bloco de repasse/gastos/lucro — aparece quando ha repasse OU
                  gastos vinculados. Julimar 2026-11-28: queria ver gastos
                  (lanche, cafe...) descontados do lucro real. */}
              {(() => {
                const repasse = Number(corridaFicha.valor_repasse_motorista) || 0
                const repasse2 = Number(corridaFicha.valor_repasse_motorista2) || 0
                // Reembolsos ao motorista pendentes somam aqui tambem — o
                // valor que o motorista vai receber inclui o que ele pagou do
                // bolso (Julimar 2026-11-25). Se ja foi reembolsado, nao entra.
                const reembMot = somaReembolsoPendente(corridaFicha.id)
                const noTotal = voltaSemPreco(voltaDaFicha)
                const gastos = noTotal ? [] : gastosFicha.filter(g => g.corrida_id === corridaFicha.id)
                const est = noTotal ? estimativa(0, percentuaisDe(null, '')) : estimar(corridaFicha)
                const totalGastos = gastos.reduce((s, g) => s + Number(g.valor), 0)
                if (repasse === 0 && repasse2 === 0 && totalGastos === 0 && est.total === 0) return null
                const lucro = Number(corridaFicha.valor) - repasse - repasse2 - reembMot - totalGastos - est.total
                return (
                  <div className="mt-1.5 rounded-lg p-2" style={{ background: '#F5F6F8' }}>
                    {repasse > 0 && (
                      <div className="flex justify-between text-xs">
                        <span style={{ color: '#6B7280' }}>Repasse motorista</span>
                        <span style={{ color: '#A32D2D' }}>
                          − R$ {repasse.toFixed(2).replace('.', ',')}
                        </span>
                      </div>
                    )}
                    {reembMot > 0 && (
                      <div className="flex justify-between text-xs mt-0.5">
                        <span style={{ color: '#854F0B' }}>💰 Reembolso motorista</span>
                        <span style={{ color: '#854F0B' }}>
                          − R$ {reembMot.toFixed(2).replace('.', ',')}
                        </span>
                      </div>
                    )}
                    {reembMot > 0 && (
                      <div className="flex justify-between text-xs mt-0.5">
                        <span style={{ color: '#374151', fontWeight: 600 }}>Total ao motorista</span>
                        <span style={{ color: '#A32D2D', fontWeight: 600 }}>
                          R$ {(repasse + reembMot).toFixed(2).replace('.', ',')}
                        </span>
                      </div>
                    )}
                    <LinhaRepasse2 valor={repasse2} />
                    {gastos.map(g => (
                      <div key={g.id} className="flex justify-between text-xs mt-0.5" title={g.descricao || ''}>
                        <span style={{ color: '#6B7280' }} className="truncate pr-2">
                          {rotuloGasto(g)}
                        </span>
                        <span style={{ color: '#A32D2D' }} className="flex-shrink-0">
                          − R$ {Number(g.valor).toFixed(2).replace('.', ',')}
                        </span>
                      </div>
                    ))}
                    <LinhasEstimativa e={est} p={percentuaisDe(pctFicha, corridaFicha.id)} />
                    {!voltaSemPreco(voltaDaFicha) && (
                      <div className="flex justify-between text-xs font-semibold mt-1 pt-1" style={{ borderTop: '1px dashed #D9DCE3' }}>
                        <span style={{ color: '#0F6E56' }}>Lucro real</span>
                        <span style={{ color: '#0F6E56' }}>
                          R$ {lucro.toFixed(2).replace('.', ',')}
                        </span>
                      </div>
                    )}
                  </div>
                )
              })()}
              {corridaFicha.status_pagamento !== 'recebido' && corridaFicha.data_prevista_pagamento && (
                <p className="text-xs mt-1 text-gray-500">
                  🕐 Previsão de recebimento: {corridaFicha.data_prevista_pagamento.slice(8,10)}/{corridaFicha.data_prevista_pagamento.slice(5,7)}/{corridaFicha.data_prevista_pagamento.slice(0,4)}
                </p>
              )}

              {/* Baixa direta do pagamento — atalho de um clique, sem passar
                  pelo form grande. Julimar 2026-09-23 relatou que marcar
                  "recebido" pelo form nem sempre pegava. */}
              {Number(corridaFicha.valor) > 0 && corridaFicha.status_pagamento !== 'recebido' && corridaFicha.status !== 'cancelada' && corridaFicha.status !== 'recusada' && (
                <button
                  onClick={() => abrirBaixaPagamento(corridaFicha)}
                  className="w-full mt-2 py-2.5 rounded-xl text-xs font-bold border"
                  style={{ background: '#E1F5EE', color: '#0F6E56', borderColor: '#9FE1CB' }}>
                  ✓ Marcar pagamento como recebido
                </button>
              )}
              {corridaFicha.status !== 'cancelada' && corridaFicha.status !== 'recusada' && (
                <PagamentoParcial key={corridaFicha.id} ida={corridaFicha}
                  volta={voltaDaFicha && voltaDaFicha.id !== corridaFicha.id ? voltaDaFicha : null}
                  onPatch={(id, patch) => {
                    const aplicar = <T extends Corrida>(x: T): T => x.id === id ? { ...x, ...patch } : x
                    setCorridas(prev => prev.map(aplicar))
                    setCorridaFicha(prev => prev && aplicar(prev))
                    setVoltaDaFicha(prev => prev && aplicar(prev))
                  }} />
              )}
              {corridaFicha.status_pagamento === 'recebido' && (
                <div className="w-full mt-2 py-2 px-3 rounded-xl text-xs border flex items-center justify-between gap-2"
                  style={{ background: '#F0FDF4', borderColor: '#BBF7D0' }}>
                  <div className="flex flex-col text-left">
                    <span className="font-bold" style={{ color: '#166534' }}>
                      ✓ Pagamento recebido{corridaFicha.data_pagamento ? ` em ${corridaFicha.data_pagamento.slice(8,10)}/${corridaFicha.data_pagamento.slice(5,7)}/${corridaFicha.data_pagamento.slice(0,4)}` : ''}
                    </span>
                    {corridaFicha.forma_pagamento && corridaFicha.forma_pagamento !== 'a_definir' && (
                      <span className="text-[11px] text-gray-500">
                        via {{ cartao: 'Cartão', pix: 'Pix', faturado: 'Faturado', dinheiro: 'Dinheiro' }[corridaFicha.forma_pagamento] ?? corridaFicha.forma_pagamento}
                        {Number(corridaFicha.valor_recebido) > 0 && ` · R$ ${Number(corridaFicha.valor_recebido).toFixed(2).replace('.', ',')}`}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button onClick={() => abrirBaixaPagamento(corridaFicha)}
                      className="text-xs font-semibold underline" style={{ color: '#166534' }}>
                      editar
                    </button>
                    <button onClick={() => desfazerBaixaPagamento(corridaFicha)}
                      className="text-xs font-semibold underline text-gray-500">
                      desfazer
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Excedentes da ida (ou do atendimento simples). So aparece
                quando a contratacao tem condicoes de excedente. */}
            <QuadroExcedentes key={`exc-${corridaFicha.id}`} c={corridaFicha} onPatch={aplicarPatchCorrida} />

            {/* Volta (quando o agendamento foi feito como ida-e-volta) —
                botoes proprios pra cancelar/reativar/excluir SO a volta, sem
                mexer na ida. Antes so dava pra agir nas duas juntas (topo da
                ficha), o que travava o gestor quando so a volta era
                cancelada pelo cliente. Pedido Rogerio 2026-07-31. */}
            {voltaDaFicha && (() => {
              const vCancelada = voltaDaFicha.status === 'cancelada'
              const vConcluida = voltaDaFicha.status === 'concluida'
              const podeAgir = corridaFicha.tipo_servico !== 'fretamento' && corridaFicha.tipo_servico !== 'excursao'
              return (
              <div className="rounded-2xl p-4 border" style={{ background: '#EEEDFE', borderColor: '#AFA9EC' }}>
                <div className="flex items-center justify-between mb-2 gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide flex-shrink-0" style={{ color: '#3C3489' }}>🔁 Volta</p>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                      style={{ background: STATUS_COR[voltaDaFicha.status]?.bg ?? '#FEF3C7', color: STATUS_COR[voltaDaFicha.status]?.text ?? '#92400E' }}>
                      {STATUS_COR[voltaDaFicha.status]?.label ?? voltaDaFicha.status}
                    </span>
                    {/* Botao de editar — leva pro mesmo form do editar da ficha
                        (edita ida+volta juntos), mas colocado aqui dentro do
                        bloco Volta pra ficar visivel. Julimar nao achava o
                        ✏️ do topo ao tentar editar a volta cancelada e
                        pensava que nao dava pra editar (2026-12-20). */}
                    {podeAgir && (
                      <button
                        onClick={() => {
                          setModalFichaAberto(false)
                          abrirEditar(corridaFicha, voltaDaFicha.id)
                        }}
                        title="Editar ida e volta"
                        className="px-2 py-1 rounded-lg text-[10px] font-medium"
                        style={{ background: '#fff', color: '#3C3489' }}>
                        ✏️
                      </button>
                    )}
                    {podeAgir && !vCancelada && !vConcluida && (
                      <button
                        onClick={async () => {
                          if (!confirm('Cancelar apenas a VOLTA? A ida continua como está. Os dados ficam salvos e você pode reativar depois.')) return
                          await cancelarCorrida([voltaDaFicha.id])
                          setVoltaDaFicha(prev => prev ? { ...prev, status: 'cancelada' } : prev)
                        }}
                        title="Cancelar só a volta"
                        className="px-2 py-1 rounded-lg text-[10px] font-medium"
                        style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                        ❌
                      </button>
                    )}
                    {podeAgir && (vCancelada || vConcluida) && (
                      <button
                        onClick={async () => {
                          const alvo = vConcluida ? 'em_andamento' : 'pendente'
                          if (!confirm(vConcluida
                            ? 'Voltar a VOLTA para EM ANDAMENTO?\n\nEla deixa de contar como concluída: volta a aparecer como em andamento no app do motorista e sai do "A receber" do financeiro até ser finalizada de novo.'
                            : 'Reativar a volta cancelada?')) return
                          await reativarCorrida([voltaDaFicha.id], alvo)
                          setVoltaDaFicha(prev => prev ? { ...prev, status: alvo } : prev)
                        }}
                        title={vConcluida ? 'Voltar para Em andamento' : 'Reativar volta'}
                        className="px-2 py-1 rounded-lg text-[10px] font-medium"
                        style={{ background: '#fff', color: '#3C3489' }}>
                        ↩️
                      </button>
                    )}
                    {podeAgir && (
                      <button
                        onClick={async () => {
                          if (!confirm('Apagar definitivamente a VOLTA? A ida continua salva separadamente. Os dados da volta serão perdidos.')) return
                          const erroApagar = await apagarCorridaDoBanco(voltaDaFicha.id)
                          if (erroApagar) { alert('Erro ao apagar: ' + erroApagar); return }
                          setCorridas(prev => prev.filter(c => c.id !== voltaDaFicha.id))
                          setVoltaDaFicha(null)
                        }}
                        title="Excluir só a volta"
                        className="px-2 py-1 rounded-lg text-[10px] font-medium"
                        style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                        🗑️
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-sm font-bold text-gray-800">{trajeto(voltaDaFicha.origem, voltaDaFicha.destino)}</p>
                <p className="text-sm text-gray-600 mt-1">
                  📅 {voltaDaFicha.data_hora.slice(8,10)}/{voltaDaFicha.data_hora.slice(5,7)}/{voltaDaFicha.data_hora.slice(0,4)} às {voltaDaFicha.data_hora.slice(11,16)}
                </p>
                {Number(voltaDaFicha.valor) > 0 && (
                  <p className="text-sm font-semibold mt-1" style={{ color: '#3C3489' }}>
                    R$ {Number(voltaDaFicha.valor).toFixed(2).replace('.', ',')}
                  </p>
                )}
                {/* Pagamento da volta — a volta tem o proprio status_pagamento
                    e antes nao havia onde dar baixa nela: ficava "a receber"
                    no financeiro pra sempre (Julimar 2026-10-29). */}
                {Number(voltaDaFicha.valor) > 0 && !vCancelada && voltaDaFicha.status !== 'recusada' && (
                  voltaDaFicha.status_pagamento === 'recebido' ? (
                    <div className="w-full mt-2 py-2 px-3 rounded-xl text-xs border flex items-center justify-between gap-2"
                      style={{ background: '#F0FDF4', borderColor: '#BBF7D0' }}>
                      <span className="font-bold" style={{ color: '#166534' }}>
                        ✓ Volta recebida{voltaDaFicha.data_pagamento ? ` em ${voltaDaFicha.data_pagamento.slice(8,10)}/${voltaDaFicha.data_pagamento.slice(5,7)}/${voltaDaFicha.data_pagamento.slice(0,4)}` : ''}
                      </span>
                      <div className="flex gap-2 shrink-0">
                        <button onClick={() => abrirBaixaPagamento(voltaDaFicha)}
                          className="text-xs font-semibold underline" style={{ color: '#166534' }}>
                          editar
                        </button>
                        <button onClick={() => desfazerBaixaPagamento(voltaDaFicha)}
                          className="text-xs font-semibold underline text-gray-500">
                          desfazer
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => abrirBaixaPagamento(voltaDaFicha)}
                      className="w-full mt-2 py-2.5 rounded-xl text-xs font-bold border"
                      style={{ background: '#E1F5EE', color: '#0F6E56', borderColor: '#9FE1CB' }}>
                      ✓ Marcar pagamento da volta como recebido
                    </button>
                  )
                )}
                {/* Repasse da volta — a volta tem o proprio valor de repasse
                    e repasse_status, e antes nao aparecia na ficha nem tinha
                    onde dar baixa (Julimar 2026-11-01). */}
                {!vCancelada && voltaDaFicha.status !== 'recusada' && (() => {
                  const repasseV = Number(voltaDaFicha.valor_repasse_motorista) || 0
                  const repasse2V = Number(voltaDaFicha.valor_repasse_motorista2) || 0
                  const reembV = somaReembolsoPendente(voltaDaFicha.id)
                  const gastosV = voltaSemPreco(voltaDaFicha) ? [] : gastosFicha.filter(g => g.corrida_id === voltaDaFicha.id)
                  const estV = estimar(voltaDaFicha)
                  const totalGastosV = gastosV.reduce((s, g) => s + Number(g.valor), 0)
                  if (repasseV === 0 && repasse2V === 0 && totalGastosV === 0 && estV.total === 0) return null
                  const valorV = Number(voltaDaFicha.valor) || 0
                  const lucroV = valorV - repasseV - repasse2V - reembV - totalGastosV - estV.total
                  return (
                    <div className="mt-2 rounded-lg p-2" style={{ background: '#F5F6F8' }}>
                      {repasseV > 0 && (
                        <div className="flex justify-between text-xs">
                          <span style={{ color: '#6B7280' }}>Repasse motorista (volta)</span>
                          <span style={{ color: '#A32D2D' }}>
                            − R$ {repasseV.toFixed(2).replace('.', ',')}
                          </span>
                        </div>
                      )}
                      {reembV > 0 && (
                        <div className="flex justify-between text-xs mt-0.5">
                          <span style={{ color: '#854F0B' }}>💰 Reembolso motorista</span>
                          <span style={{ color: '#854F0B' }}>
                            − R$ {reembV.toFixed(2).replace('.', ',')}
                          </span>
                        </div>
                      )}
                      {reembV > 0 && (
                        <div className="flex justify-between text-xs mt-0.5">
                          <span style={{ color: '#374151', fontWeight: 600 }}>Total ao motorista</span>
                          <span style={{ color: '#A32D2D', fontWeight: 600 }}>
                            R$ {(repasseV + reembV).toFixed(2).replace('.', ',')}
                          </span>
                        </div>
                      )}
                      <LinhaRepasse2 valor={repasse2V} />
                      {gastosV.map(g => (
                        <div key={g.id} className="flex justify-between text-xs mt-0.5" title={g.descricao || ''}>
                          <span style={{ color: '#6B7280' }} className="truncate pr-2">
                            {rotuloGasto(g)}
                          </span>
                          <span style={{ color: '#A32D2D' }} className="flex-shrink-0">
                            − R$ {Number(g.valor).toFixed(2).replace('.', ',')}
                          </span>
                        </div>
                      ))}
                      <LinhasEstimativa e={estV} p={percentuaisDe(pctFicha, voltaDaFicha.id)} />
                      {!voltaSemPreco(voltaDaFicha) && (
                        <div className="flex justify-between text-xs font-semibold mt-1 pt-1" style={{ borderTop: '1px dashed #D9DCE3' }}>
                          <span style={{ color: '#0F6E56' }}>Lucro real (volta)</span>
                          <span style={{ color: '#0F6E56' }}>
                            R$ {lucroV.toFixed(2).replace('.', ',')}
                          </span>
                        </div>
                      )}
                    </div>
                  )
                })()}
                {Number(voltaDaFicha.valor_repasse_motorista) > 0 && !vCancelada && voltaDaFicha.status !== 'recusada' && (
                  <>
                    {voltaDaFicha.repasse_status === 'pago' ? (
                      <div className="w-full mt-2 py-2 px-3 rounded-xl text-xs border flex items-center justify-between gap-2"
                        style={{ background: '#F0FDF4', borderColor: '#BBF7D0' }}>
                        <span className="font-bold" style={{ color: '#166534' }}>
                          ✓ Repasse da volta pago{voltaDaFicha.repasse_data_pago ? ` em ${voltaDaFicha.repasse_data_pago.split('-').reverse().join('/')}` : ''}
                        </span>
                        <div className="flex gap-2 shrink-0">
                          <button onClick={() => abrirBaixaRepasse(voltaDaFicha)}
                            className="text-xs font-semibold underline" style={{ color: '#166534' }}>
                            editar
                          </button>
                          <button onClick={() => desfazerBaixaRepasse(voltaDaFicha)}
                            className="text-xs font-semibold underline text-gray-500">
                            desfazer
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => abrirBaixaRepasse(voltaDaFicha)}
                        className="w-full mt-2 py-2.5 rounded-xl text-xs font-bold border"
                        style={{ background: '#E1F5EE', color: '#0F6E56', borderColor: '#9FE1CB' }}>
                        ✓ Marcar repasse da volta como pago
                      </button>
                    )}
                  </>
                )}
                {voltaDaFicha.observacoes && (
                  <p className="text-xs text-gray-500 mt-2">📝 {voltaDaFicha.observacoes}</p>
                )}
                {(() => {
                  // Ate 2026-11-23 so cabia uma url; agora os anexos acumulam
                  // (ver lib/anexos-observacoes.ts).
                  const ax = listarAnexosObservacoes(voltaDaFicha)
                  if (ax.length === 0) return null
                  return (
                    <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
                      {ax.map((url, i) => (
                        <a key={url} href={url} target="_blank" rel="noopener noreferrer"
                          className="text-xs font-semibold inline-block" style={{ color: '#3C3489' }}>
                          📎 Anexo{ax.length > 1 ? ` ${i + 1}` : ''}
                        </a>
                      ))}
                    </div>
                  )
                })()}
                {/* Excedentes da volta (espera da volta e propria). */}
                {!vCancelada && temCondicoes(voltaDaFicha.excedentes?.condicoes) && (
                  <div className="mt-3">
                    <QuadroExcedentes key={`exc-${voltaDaFicha.id}`} c={voltaDaFicha} onPatch={aplicarPatchCorrida} />
                  </div>
                )}
              </div>
              )
            })()}

            {/* Lucro total do par ida+volta — Julimar 2026-11-28: queria ver
                a soma na mesma tela, sem precisar ir no financeiro. So aparece
                quando ha par (voltaDaFicha != null) E alguma ponta rende lucro
                calculado (tem repasse ou gasto). Cancelada/recusada nao soma. */}
            {voltaDaFicha && (() => {
              const calcLucro = (c: Corrida): number | null => {
                if (c.status === 'cancelada' || c.status === 'recusada') return null
                const repasse = repasseTotal(c)
                const reemb = somaReembolsoPendente(c.id)
                const gastos = gastosFicha.filter(g => g.corrida_id === c.id)
                const totalGastos = gastos.reduce((s, g) => s + Number(g.valor), 0)
                return (Number(c.valor) || 0) - repasse - reemb - totalGastos - estimar(c).total
              }
              // Basta um lado ter custo para mostrar, e o total soma os dois:
              // antes o trecho sem custo ficava de fora e o lucro saía menor.
              const temCusto = [corridaFicha, voltaDaFicha].some(c => c.status !== 'cancelada' && c.status !== 'recusada'
                && (repasseTotal(c) > 0 || estimar(c).total > 0 || gastosFicha.some(g => g.corrida_id === c.id)))
              if (!temCusto) return null
              const lucroIda = calcLucro(corridaFicha)
              const lucroVolta = calcLucro(voltaDaFicha)
              const vivos = [corridaFicha, voltaDaFicha].filter(c => c.status !== 'cancelada' && c.status !== 'recusada')
              const linhasTotal = [
                ['Valor da viagem', Number(corridaFicha.valor) || 0],
                ['Motoristas', -vivos.reduce((s, c) => s + repasseTotal(c), 0)],
                ['Reembolso ao motorista', -vivos.reduce((s, c) => s + somaReembolsoPendente(c.id), 0)],
                ...gastosFicha.filter(g => vivos.some(c => c.id === g.corrida_id)).map(g => [rotuloGasto(g), -Number(g.valor)] as const),
                [`Nota fiscal (${mostrarPct(percentuaisDe(pctFicha, corridaFicha.id).nota)}%)`, -estimar(corridaFicha).nota],
                [`Manutenção (${mostrarPct(percentuaisDe(pctFicha, corridaFicha.id).manutencao)}%)`, -estimar(corridaFicha).manutencao],
              ] as (readonly [string, number])[]
              const total = (lucroIda ?? 0) + (lucroVolta ?? 0)
              return (
                <div className="rounded-2xl p-4 border" style={{ background: '#F0FDF4', borderColor: '#BBF7D0' }}>
                  <p className="text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: '#166534' }}>
                    💰 Lucro total do atendimento
                  </p>
                  {voltaSemPreco(voltaDaFicha) && lucroIda != null && linhasTotal.map(([nome, v], i) => v !== 0 && (
                    <div key={i} className="flex justify-between gap-2 text-sm mt-0.5">
                      <span className="text-gray-600 truncate">{nome}</span>
                      <span className="flex-shrink-0" style={{ color: v < 0 ? '#A32D2D' : '#1F2937' }}>{v < 0 ? '− ' : ''}R$ {Math.abs(v).toFixed(2).replace('.', ',')}</span>
                    </div>
                  ))}
                  {lucroIda != null && !voltaSemPreco(voltaDaFicha) && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Lucro ida</span>
                      <span className="text-gray-800">R$ {lucroIda.toFixed(2).replace('.', ',')}</span>
                    </div>
                  )}
                  {lucroVolta != null && !voltaSemPreco(voltaDaFicha) && (
                    <div className="flex justify-between text-sm mt-0.5">
                      <span className="text-gray-600">Lucro volta</span>
                      <span className="text-gray-800">R$ {lucroVolta.toFixed(2).replace('.', ',')}</span>
                    </div>
                  )}
                  <div className="flex justify-between mt-2 pt-2 text-base font-bold" style={{ borderTop: '1px dashed #86EFAC', color: '#166534' }}>
                    <span>Total</span>
                    <span>R$ {total.toFixed(2).replace('.', ',')}</span>
                  </div>
                </div>
              )
            })()}

            {empresaId && tipoOperacao !== 'rota_fixa' && corridaFicha.status !== 'cancelada' && corridaFicha.status !== 'recusada' && (
              <CustosCorrida key={corridaFicha.id} empresaId={empresaId}
                trechos={voltaDaFicha && voltaDaFicha.status !== 'cancelada' && voltaDaFicha.status !== 'recusada' && !voltaSemPreco(voltaDaFicha)
                  ? [{ id: corridaFicha.id, rotulo: 'Ida', veiculo: corridaFicha.veiculo_atribuido }, { id: voltaDaFicha.id, rotulo: 'Volta', veiculo: voltaDaFicha.veiculo_atribuido }]
                  : [{ id: corridaFicha.id, rotulo: 'Atendimento', veiculo: corridaFicha.veiculo_atribuido }]}
                gastos={gastosFicha} percentuais={pctFicha}
                onGastos={setGastosFicha} onPercentuais={setPctFicha} />
            )}

            {/* Veículos do mesmo serviço (só transfer). */}
            {tipoOperacao !== 'rota_fixa' && corridaFicha.tipo_servico !== 'fretamento' && corridaFicha.tipo_servico !== 'excursao' && (() => {
              const todos = agruparPares(doMesmoServico(corridaFicha).sort((a, b) => a.data_hora.localeCompare(b.data_hora)))
              const aberta = corridaFicha.status === 'confirmada' || corridaFicha.status === 'pendente' || corridaFicha.status === 'em_andamento'
              if (todos.length < 2 && !aberta) return null
              return (
                <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-2">
                  {todos.length > 1 && (
                    <>
                      <p className="text-sm font-semibold text-gray-800">🚐 Veículos deste serviço ({todos.length})</p>
                      {todos.map(g => {
                        const x = g.tipo === 'par' ? g.ida : g.corrida
                        const valor = g.tipo === 'par' ? Number(g.ida.valor) + Number(g.volta.valor) : Number(x.valor)
                        const esta = x.id === corridaFicha.id || (g.tipo === 'par' && g.volta.id === corridaFicha.id)
                        const corS = STATUS_COR[x.status] ?? STATUS_COR.confirmada
                        return (
                          <button key={x.id} type="button" disabled={esta} onClick={() => abrirFicha(x)}
                            className="w-full text-left rounded-xl p-3 border"
                            style={esta ? { background: '#E1F5EE', borderColor: '#9FE1CB' } : { background: '#F9FAFB', borderColor: '#e5e7eb' }}>
                            <span className="flex items-start justify-between gap-2">
                              <span className="text-sm font-semibold text-gray-800 break-words min-w-0">{x.veiculo_atribuido || 'Veículo a definir'}</span>
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0" style={{ background: corS.bg, color: corS.text }}>{corS.label}</span>
                            </span>
                            <span className="block text-xs text-gray-600 mt-1">
                              {x.motoristas_empresa?.nome || 'Sem motorista'} · {x.data_hora.slice(8, 10)}/{x.data_hora.slice(5, 7)} às {x.data_hora.slice(11, 16)} · {reais(valor)}
                            </span>
                            <span className="block text-xs font-semibold mt-1" style={{ color: '#0F6E56' }}>{esta ? 'Você está nesta ficha' : 'Abrir ficha ›'}</span>
                          </button>
                        )
                      })}
                    </>
                  )}
                  {aberta && (
                    <button type="button"
                      onClick={() => { const c = corridaFicha, v = voltaDaFicha; setModalFichaAberto(false); abrirNovoVeiculo(c, v) }}
                      className="w-full py-3 rounded-xl text-sm font-semibold border border-dashed" style={{ color: '#0F6E56', borderColor: '#9FE1CB' }}>
                      + Adicionar outro veículo a este serviço
                    </button>
                  )}
                </div>
              )
            })()}

            {/* Responsável pela solicitação */}
            <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-2">
              {(() => {
                // Empresa contratante aparece em destaque, acima do nome da
                // pessoa que solicitou — igual mostra no voucher (Cliente vs
                // Solicitante). Cliente da Alternativa, 2026-11-26.
                const empr = empresaDoCard(corridaFicha.cliente_id, corridaFicha.cliente_nome, clientesOpcoes)
                return empr ? (
                  <div>
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Empresa contratante</p>
                    <p className="text-sm font-semibold text-gray-800">🏢 {empr}</p>
                  </div>
                ) : null
              })()}
              <div>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
                  {tipoMeta(corridaFicha.tipo_servico).clienteLabel === 'Responsável' ? (tipoOperacao === 'rota_fixa' ? 'Responsável pela solicitação' : ROTULO_RESPONSAVEL) : tipoMeta(corridaFicha.tipo_servico).clienteLabel}
                </p>
                <p className="text-sm font-semibold text-gray-800">👤 {corridaFicha.cliente_nome}</p>
                {corridaFicha.cliente_telefone && (
                  <p className="text-sm text-gray-600">📞 {corridaFicha.cliente_telefone}</p>
                )}
                {corridaFicha.email_solicitante && (
                  <p className="text-sm text-gray-600">✉️ {corridaFicha.email_solicitante}</p>
                )}
              </div>
            </div>

            {/* Passageiro 1 — quem efetivamente viaja (pode ser diferente do responsável) */}
            {(corridaFicha.passageiro1_nome || corridaFicha.rua || corridaFicha.rua_desembarque || corridaFicha.numero_voo || corridaFicha.carga_descricao || fichaDeCarga) && (
              <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-2">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">{fichaDeCarga ? '📦 Carga' : '🧍 Passageiro 1'}</p>
                {(corridaFicha.carga_descricao || fichaDeCarga) && (
                  <p className="text-sm font-semibold text-gray-800 whitespace-pre-wrap break-words">
                    {fichaDeCarga ? '' : '📦 '}{corridaFicha.carga_descricao || 'Ainda não informada. Toque em Editar para escrever o que vai ser levado.'}
                  </p>
                )}
                {fichaDeCarga ? null : corridaFicha.passageiro1_nome ? (
                  <p className="text-sm font-semibold text-gray-800">👤 {corridaFicha.passageiro1_nome}</p>
                ) : (
                  // Antes caía no nome do solicitante, o que fazia parecer que
                  // o passageiro já estava definido. Agência informa o nome
                  // depois — deixar explícito evita o gestor mandar a ficha
                  // pro motorista com o nome da agência como passageiro.
                  <div className="rounded-xl px-3 py-2" style={{ background: '#FFFBEB', border: '1px solid #FDE68A' }}>
                    <p className="text-sm font-semibold" style={{ color: '#92400E' }}>⏳ Passageiro ainda não informado</p>
                    <p className="text-[11px] mt-0.5" style={{ color: '#B45309' }}>
                      Toque em Editar pra adicionar quando o solicitante mandar o nome.
                    </p>
                  </div>
                )}
                {corridaFicha.passageiro1_telefone && (
                  <p className="text-sm text-gray-600">📞 {corridaFicha.passageiro1_telefone}</p>
                )}
                {corridaFicha.numero_voo && (
                  <p className="text-sm text-gray-600">✈️ Voo: {corridaFicha.numero_voo}</p>
                )}
                {(corridaFicha.rua || corridaFicha.numero || corridaFicha.bairro || corridaFicha.municipio || corridaFicha.cep || corridaFicha.referencia) && (
                  <div className="mt-1">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">📍 Embarque</p>
                    <p className="text-sm text-gray-700">{[corridaFicha.rua, corridaFicha.numero].filter(Boolean).join(', ')}</p>
                    <p className="text-sm text-gray-700">{[corridaFicha.bairro, corridaFicha.municipio].filter(Boolean).join(' - ')}</p>
                    {corridaFicha.cep && <p className="text-xs text-gray-400">CEP: {corridaFicha.cep}</p>}
                    {corridaFicha.complemento && <p className="text-sm text-gray-700">{corridaFicha.complemento}</p>}
                    {corridaFicha.referencia && <p className="text-xs text-gray-500">📌 {corridaFicha.referencia}</p>}
                  </div>
                )}
                {(corridaFicha.rua_desembarque || corridaFicha.numero_desembarque || corridaFicha.bairro_desembarque || corridaFicha.municipio_desembarque || corridaFicha.cep_desembarque || corridaFicha.referencia_desembarque) && (
                  <div className="mt-1">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">🏁 Desembarque</p>
                    <p className="text-sm text-gray-700">{[corridaFicha.rua_desembarque, corridaFicha.numero_desembarque].filter(Boolean).join(', ')}</p>
                    <p className="text-sm text-gray-700">{[corridaFicha.bairro_desembarque, corridaFicha.municipio_desembarque].filter(Boolean).join(' - ')}</p>
                    {corridaFicha.cep_desembarque && <p className="text-xs text-gray-400">CEP: {corridaFicha.cep_desembarque}</p>}
                    {corridaFicha.complemento_desembarque && <p className="text-sm text-gray-700">{corridaFicha.complemento_desembarque}</p>}
                    {corridaFicha.referencia_desembarque && <p className="text-xs text-gray-500">📌 {corridaFicha.referencia_desembarque}</p>}
                  </div>
                )}
              </div>
            )}

            {/* Passageiro adicional */}
            {corridaFicha.nome_passageiro2 && (
              <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-2">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Passageiro adicional</p>
                <p className="text-sm font-semibold text-gray-800">👤 {corridaFicha.nome_passageiro2}</p>
                {corridaFicha.telefone_passageiro2 && (
                  <p className="text-sm text-gray-600">📞 {corridaFicha.telefone_passageiro2}</p>
                )}
              </div>
            )}

            {/* Mais passageiros (lista repetível, cada um com sua ficha) */}
            {(corridaFicha.passageiros_adicionais || []).map((p, idx) => (
              <div key={idx} className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-2">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Passageiro {idx + (corridaFicha.nome_passageiro2 ? 3 : 2)}</p>
                <p className="text-sm font-semibold text-gray-800">👤 {p.nome}</p>
                {p.telefone && <p className="text-sm text-gray-600">📞 {p.telefone}</p>}
                {(p.rua || p.numero || p.bairro || p.municipio || p.cep || p.referencia) && (
                  <div className="mt-1">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">📍 Embarque</p>
                    <p className="text-sm text-gray-700">{[p.rua, p.numero].filter(Boolean).join(', ')}</p>
                    <p className="text-sm text-gray-700">{[p.bairro, p.municipio].filter(Boolean).join(' - ')}</p>
                    {p.cep && <p className="text-xs text-gray-400">CEP: {p.cep}</p>}
                    {p.referencia && <p className="text-xs text-gray-500">📌 {p.referencia}</p>}
                  </div>
                )}
                {(p.rua_desembarque || p.numero_desembarque || p.bairro_desembarque || p.municipio_desembarque || p.cep_desembarque || p.referencia_desembarque) && (
                  <div className="mt-1">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">🏁 Desembarque</p>
                    <p className="text-sm text-gray-700">{[p.rua_desembarque, p.numero_desembarque].filter(Boolean).join(', ')}</p>
                    <p className="text-sm text-gray-700">{[p.bairro_desembarque, p.municipio_desembarque].filter(Boolean).join(' - ')}</p>
                    {p.cep_desembarque && <p className="text-xs text-gray-400">CEP: {p.cep_desembarque}</p>}
                    {p.referencia_desembarque && <p className="text-xs text-gray-500">📌 {p.referencia_desembarque}</p>}
                  </div>
                )}
              </div>
            ))}

            {!!corridaFicha.quantidade_bagagem && (
              <div className="bg-white rounded-2xl p-4 border border-gray-100">
                <p className="text-sm text-gray-700">🧳 {corridaFicha.quantidade_bagagem} {corridaFicha.quantidade_bagagem === 1 ? 'mala/volume' : 'malas/volumes'}</p>
              </div>
            )}

            {/* Retorno */}
            {corridaFicha.retorno_data && (
              <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-2">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Retorno solicitado</p>
                <p className="text-sm text-gray-600">
                  📅 {corridaFicha.retorno_data.slice(8,10)}/{corridaFicha.retorno_data.slice(5,7)}/{corridaFicha.retorno_data.slice(0,4)}
                  {corridaFicha.retorno_horario && ` às ${corridaFicha.retorno_horario.slice(0,5)}`}
                </p>
                {(corridaFicha.retorno_origem || corridaFicha.retorno_destino) && (
                  <p className="text-sm text-gray-800 font-medium">
                    {corridaFicha.retorno_origem} → {corridaFicha.retorno_destino}
                  </p>
                )}
              </div>
            )}

            {/* Observações */}
            {(() => {
              const ax = listarAnexosObservacoes(corridaFicha)
              if (!corridaFicha.observacoes && ax.length === 0) return null
              return (
                <div className="bg-white rounded-2xl p-4 border border-gray-100">
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Observações</p>
                  {corridaFicha.observacoes && (
                    <p className="text-sm text-gray-700 leading-relaxed">{corridaFicha.observacoes}</p>
                  )}
                  {ax.length > 0 && (
                    <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
                      {ax.map((url, i) => (
                        <a key={url} href={url} target="_blank" rel="noopener noreferrer"
                          className="text-xs font-semibold inline-block" style={{ color: '#0F6E56' }}>
                          📎 Anexo{ax.length > 1 ? ` ${i + 1}` : ''}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )
            })()}

            {/* Observacao que o MOTORISTA escreveu no app dele (separada da
                observacoes acima, que e do gestor) — ex: pedido de reembolso
                com nota anexada (Julimar, 2026-08-05). */}
            {(() => {
              // Ate 2026-11-22 so uma url cabia no banco; a partir de agora o
              // motorista acumula varios comprovantes (Julimar 2026-11-23).
              const anexos = listarAnexosMotorista(corridaFicha)
              if (!corridaFicha.observacao_motorista && anexos.length === 0) return null
              return (
                <div className="bg-white rounded-2xl p-4 border border-gray-100">
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">🧾 Observação do motorista</p>
                  {corridaFicha.observacao_motorista && (
                    <p className="text-sm text-gray-700 leading-relaxed">{corridaFicha.observacao_motorista}</p>
                  )}
                  {anexos.length > 0 && (
                    <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
                      {anexos.map((url, i) => (
                        <a key={url} href={url} target="_blank" rel="noopener noreferrer"
                          className="text-xs font-semibold inline-block" style={{ color: '#0F6E56' }}>
                          📎 Anexo{anexos.length > 1 ? ` ${i + 1}` : ''}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )
            })()}

            {/* Concluida: so leitura de quem fez o atendimento. O bloco de
                atribuir (abaixo) so existe em confirmada/em_andamento, e o
                motorista sumia da ficha ao concluir (Julimar 2026-11-05). */}
            {corridaFicha.status === 'concluida' && corridaFicha.motorista_id && (() => {
              const m = motoristaInfo(corridaFicha, corridaFicha.motorista_id)
              if (!m) return null
              const veiculo = corridaFicha.veiculo_atribuido || [m.veiculo, m.cor, m.placa].filter(Boolean).join(' · ')
              return (
                <div className="bg-white rounded-2xl p-4 border border-gray-100">
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">🚗 Motorista do atendimento</p>
                  <p className="text-sm font-bold text-gray-800 mt-1">{m.nome}</p>
                  {veiculo && <p className="text-xs text-gray-500 mt-0.5">🚙 {veiculo}</p>}
                </div>
              )
            })()}

            {/* Motorista — inline em confirmada e em_andamento pra o gestor
                atribuir/trocar sem precisar entrar em Editar. Se muda em
                em_andamento, dispara push pro novo motorista. */}
            {(corridaFicha.status === 'confirmada' || corridaFicha.status === 'em_andamento') && (
              <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-2">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
                  {corridaFicha.status === 'em_andamento' ? '🚗 Motorista do atendimento' : 'Definir motorista'}
                </p>

                {/* Chegou até o motorista? Responde a pergunta que o gestor
                    fazia ligando ("será que ele viu?"). Três estados, cada um
                    com uma ação diferente da parte dele. */}
                {corridaFicha.motorista_id && (
                  motoristaSemApp(corridaFicha.motorista_id) ? (
                    <div className="rounded-xl px-3 py-2" style={{ background: '#F3F4F6', border: '1px solid #E5E7EB' }}>
                      <p className="text-xs text-gray-700">
                        Este motorista não usa o aplicativo. Envie a ficha pelo WhatsApp e marque aqui o início e o fim.
                      </p>
                    </div>
                  ) : corridaFicha.motorista_confirmado_em ? (
                    <div className="rounded-xl px-3 py-2" style={{ background: '#E1F5EE', border: '1px solid #9FE1CB' }}>
                      <p className="text-xs font-semibold" style={{ color: '#085041' }}>
                        ✓ Motorista confirmou às {horaLocal(corridaFicha.motorista_confirmado_em)}h
                      </p>
                    </div>
                  ) : corridaFicha.motorista_visto_em ? (
                    <div className="rounded-xl px-3 py-2" style={{ background: '#FFFBEB', border: '1px solid #FDE68A' }}>
                      <p className="text-xs font-semibold" style={{ color: '#92400E' }}>
                        👁 Abriu a ficha às {horaLocal(corridaFicha.motorista_visto_em)}h, mas ainda não confirmou
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl px-3 py-2" style={{ background: '#FEF2F2', border: '1px solid #FECACA' }}>
                      <p className="text-xs font-semibold" style={{ color: '#B91C1C' }}>
                        ⏳ Motorista ainda não abriu esta corrida
                      </p>
                      <p className="text-[11px] mt-0.5" style={{ color: '#DC2626' }}>
                        Se for pra hoje, vale confirmar por telefone.
                      </p>
                    </div>
                  )
                )}

                {motoristasOpcoes.length === 0 ? (
                  <p className="text-xs text-gray-400">Nenhum motorista ativo cadastrado</p>
                ) : (
                  <>
                    <select
                      value={motoristaFicha}
                      onChange={e => { setMotoristaFicha(e.target.value); setVeiculoFicha(veiculoAoTrocar(e.target.value, veiculoFicha)) }}
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-700 bg-white outline-none">
                      <option value="">Selecione o motorista...</option>
                      {opcaoMotoristaDesativado(motoristaFicha)}
                      {optionsMotoristaAgrupadas()}
                    </select>
                    {/* Veiculo — so aparece quando o motorista escolhido tem
                        algum cadastrado. Pedido do Julimar 2026-08-05:
                        cliente as vezes exige um veiculo especifico (ex:
                        precisa ser numa van) e o motorista pode ter varios. */}
                    {motoristaFicha && veiculosParaEscolher(motoristaFicha).length > 0 && (
                      <select
                        value={veiculoFicha}
                        onChange={e => setVeiculoFicha(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-700 bg-white outline-none">
                        <option value="">Veículo a definir</option>
                        {veiculosParaEscolher(motoristaFicha, veiculoFicha).map(v => (
                          <option key={v} value={v}>🚐 {v}</option>
                        ))}
                      </select>
                    )}
                    {motoristaFicha && <FotosVeiculo fotos={fotosDoVeiculo(veiculoFicha, carrosEmpresa)} />}
                    {/* Botão "Salvar motorista" aparece só quando o seletor
                        mostra alguém diferente do motorista já salvo, ou o
                        veiculo escolhido mudou. Evita ruído quando o gestor
                        abre a ficha sem intenção de mexer. */}
                    {(motoristaFicha !== (corridaFicha.motorista_id ?? '') || veiculoFicha !== (corridaFicha.veiculo_atribuido ?? '')) && (
                      <button
                        onClick={() => atribuirMotoristaInline(corridaFicha, motoristaFicha, veiculoFicha)}
                        disabled={confirmandoFicha}
                        className="w-full py-2.5 rounded-xl text-xs font-semibold border disabled:opacity-40"
                        style={{ background: '#0F6E56', color: '#fff', borderColor: '#0F6E56' }}>
                        {confirmandoFicha
                          ? 'Salvando…'
                          : motoristaFicha
                          ? (motoristaSemApp(motoristaFicha) ? '💾 Salvar motorista' : '💾 Salvar motorista (notifica ele agora)')
                          : '💾 Remover motorista atual'}
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {/* 2º motorista: contato, valor e baixa dele, separados do principal. */}
            {corridaFicha.motorista2_id && (() => {
              const c2 = visaoDoSegundo(corridaFicha)
              const v2 = voltaDaFicha?.motorista2_id ? visaoDoSegundo(voltaDaFicha) : null
              const m = motoristaInfo(c2, c2.motorista_id ?? '')
              const trechos = [{ c: c2, nome: v2 ? 'Ida' : '' }, ...(v2 ? [{ c: v2, nome: 'Volta' }] : [])]
                .filter(t => Number(t.c.valor_repasse_motorista) > 0 && t.c.status !== 'cancelada' && t.c.status !== 'recusada')
              const devendo = trechos.filter(t => t.c.repasse_status !== 'pago')
              return (
                <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-2">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">🚗 2º motorista</p>
                  <div>
                    <p className="text-sm font-bold text-gray-800">{m?.nome || 'Motorista não encontrado'}</p>
                    {m?.telefone && <p className="text-xs text-gray-600 mt-0.5">📞 {m.telefone}</p>}
                  </div>
                  {trechos.map(({ c: t, nome }) => (
                    <div key={t.id} className="rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      style={{ background: t.repasse_status === 'pago' ? '#F0FDF4' : '#F5F6F8' }}>
                      <span style={{ color: t.repasse_status === 'pago' ? '#166534' : '#374151' }}>
                        {nome && `${nome}: `}<b>{reais(Number(t.valor_repasse_motorista))}</b>
                        {t.repasse_status === 'pago'
                          ? ` · ✓ pago${t.repasse_data_pago ? ` em ${t.repasse_data_pago.split('-').reverse().join('/')}` : ''}`
                          : ' · a pagar'}
                      </span>
                      {t.repasse_status === 'pago' && (
                        <button onClick={() => desfazerBaixaRepasse(t)} className="font-semibold underline text-gray-600 shrink-0">desfazer</button>
                      )}
                    </div>
                  ))}
                  {devendo.length > 0 && (
                    <button onClick={() => abrirBaixaRepasse(devendo[0].c)}
                      className="w-full py-2.5 rounded-xl text-xs font-bold border"
                      style={{ background: '#E1F5EE', color: '#0F6E56', borderColor: '#9FE1CB' }}>
                      ✓ Marcar repasse do 2º como pago
                    </button>
                  )}
                  {trechos.length > 0 && m && (
                    <button onClick={() => setRepasseAberto(trechos[0].c)}
                      className="w-full py-2.5 rounded-xl text-xs font-bold border"
                      style={{ background: '#F0F4FA', color: '#1D4ED8', borderColor: '#BFDBFE' }}>
                      🤝 Recibo de repasse do 2º{trechos[0].nome ? ` (${trechos[0].nome.toLowerCase()})` : ''}
                    </button>
                  )}
                  {corridaFicha.status !== 'cancelada' && corridaFicha.status !== 'concluida' && m && (
                    <button onClick={() => enviarWhatsAppMotorista(c2, c2.motorista_id ?? '', v2 ? 'ida' : undefined, veiculoFicha)}
                      className="w-full py-2.5 rounded-xl text-white text-xs font-bold" style={{ background: '#25D366' }}>
                      💬 Enviar ficha ao 2º motorista{v2 ? ' (ida)' : ''}
                    </button>
                  )}
                  {v2 && v2.status !== 'cancelada' && v2.status !== 'concluida' && m && (
                    <button onClick={() => enviarWhatsAppMotorista(v2, v2.motorista_id ?? '', 'volta', veiculoFichaVolta)}
                      className="w-full py-2.5 rounded-xl text-white text-xs font-bold" style={{ background: '#25D366' }}>
                      💬 Enviar ficha ao 2º motorista (volta)
                    </button>
                  )}
                </div>
              )
            })()}

            {/* Ações — Pendente: confirmar com cliente */}
            {corridaFicha.status === 'pendente' && (
              <div className="flex flex-col gap-2 mt-2">
                <button
                  onClick={() => enviarEmailConfirmacao(corridaFicha)}
                  disabled={!corridaFicha.email_solicitante || enviandoEmail}
                  className="w-full py-4 rounded-2xl text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
                  style={{ background: '#2563EB' }}>
                  {enviandoEmail ? 'Enviando...' : '✉️ Enviar confirmação por e-mail'}
                </button>
                <button
                  onClick={() => enviarWhatsAppConfirmacao(corridaFicha)}
                  disabled={!corridaFicha.cliente_telefone}
                  className="w-full py-4 rounded-2xl text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
                  style={{ background: '#25D366' }}>
                  💬 Confirmar com cliente via WhatsApp
                </button>
                <button
                  onClick={() => marcarConfirmada(corridaFicha)}
                  disabled={confirmandoFicha}
                  className="w-full py-3.5 rounded-2xl text-sm font-bold border disabled:opacity-40"
                  style={{ background: '#E1F5EE', color: '#085041', borderColor: '#9FE1CB' }}>
                  {confirmandoFicha ? 'Salvando...' : '✓ Mover para Confirmada'}
                </button>
                <button
                  onClick={() => recusarFicha(corridaFicha)}
                  disabled={confirmandoFicha}
                  className="w-full py-3.5 rounded-2xl text-sm font-bold border disabled:opacity-40"
                  style={{ background: '#FCEBEB', color: '#A32D2D', borderColor: '#F5BCBC' }}>
                  Recusar solicitação
                </button>
              </div>
            )}

            {/* Aviso pro gestor: horário passou mas corrida ainda em confirmada.
                Modelo 100% manual (decisão 2026-07-16) não muda status sozinho,
                então se o motorista rodou e ninguém clicou Iniciar, o card
                deixa isso claro. */}
            {corridaFicha.status === 'confirmada' && dataHoraBrasilia(corridaFicha.data_hora) < new Date() && (
              <div className="rounded-xl px-4 py-3 border" style={{ background: '#FFF7ED', borderColor: '#FED7AA' }}>
                <p className="text-xs" style={{ color: '#9A3412' }}>
                  ⏰ O horário deste atendimento já passou e ele ainda está como <strong>Confirmado</strong>. Se o motorista já saiu, toque em <strong>▶️ Iniciar atendimento</strong> abaixo (com o KM inicial). Se ainda não rolou, edite o horário.
                </p>
              </div>
            )}

            {/* Botao Voucher PDF — sempre disponivel na ficha, independente do
                status. Comprovante de reserva formal pro cliente. */}
            <button
              onClick={() => abrirVoucher(corridaFicha, 'voucher')}
              className="w-full py-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 mt-2 border"
              style={{ background: '#fff', color: '#0F6E56', borderColor: '#9FE1CB' }}>
              📄 Gerar voucher PDF
            </button>

            {/* Nota de servico — mesmo espelho do voucher, sem observacoes.
                Pedido de cliente 2026-09-10: clientes finais dele pedem esse
                documento, e ele nao pode carregar as observacoes internas. */}
            <button
              onClick={() => abrirVoucher(corridaFicha, 'nota_servico')}
              className="w-full py-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 mt-2 border"
              style={{ background: '#fff', color: '#0F6E56', borderColor: '#9FE1CB' }}>
              📃 Gerar nota de serviço PDF
            </button>

            {/* Botao Recibo PDF — so aparece quando pagamento foi recebido.
                Antes disso nao faz sentido emitir recibo. */}
            {corridaFicha.status_pagamento === 'recebido' && (
              <button
                onClick={async () => {
                  const cli = clientesOpcoes.find(c => c.id === corridaFicha.cliente_id)?.raw
                  // Busca reembolsos JA PAGOS vinculados a esta corrida — entram
                  // no recibo como composicao do valor total pago pelo cliente.
                  // Reembolsos ainda pendentes ficam de fora (nao foram cobrados).
                  const { data: reembs } = await supabase
                    .from('despesas_empresa')
                    .select('id, data, categoria, descricao, valor, reembolsado_em')
                    .eq('corrida_id', corridaFicha.id)
                    .eq('reembolsavel', true)
                    .not('reembolsado_em', 'is', null)
                    .order('data', { ascending: true })
                  setReciboAberto({ corrida: corridaFicha, cliente: cli || null, reembolsos: reembs || [] })
                }}
                className="w-full py-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 border"
                style={{ background: '#E1F5EE', color: '#085041', borderColor: '#9FE1CB' }}>
                🧾 Gerar recibo de pagamento
              </button>
            )}

            {/* Botao Recibo de repasse — so aparece quando ha valor de repasse
                configurado (motorista parceiro/agregado). */}
            {Number(corridaFicha.valor_repasse_motorista) > 0 && (
              <button
                onClick={() => setRepasseAberto(corridaFicha)}
                className="w-full py-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 border"
                style={{ background: '#F0F4FA', color: '#1D4ED8', borderColor: '#BFDBFE' }}>
                🤝 Recibo de repasse ao motorista
              </button>
            )}

            {/* Baixa do repasse — pedido Julimar 2026-09-22 pra saber se ja
                pagou o motorista ou nao. So aparece quando ha repasse. */}
            {Number(corridaFicha.valor_repasse_motorista) > 0 && corridaFicha.repasse_status !== 'pago' && (
              <button
                onClick={() => abrirBaixaRepasse(corridaFicha)}
                className="w-full py-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 border"
                style={{ background: '#E1F5EE', color: '#0F6E56', borderColor: '#9FE1CB' }}>
                ✓ Marcar repasse como pago
              </button>
            )}
            {Number(corridaFicha.valor_repasse_motorista) > 0 && corridaFicha.repasse_status === 'pago' && (
              <div className="w-full py-3 px-4 rounded-2xl text-sm border flex items-center justify-between gap-2"
                style={{ background: '#F0FDF4', borderColor: '#BBF7D0' }}>
                <div className="flex flex-col text-left">
                  <span className="text-xs font-bold" style={{ color: '#166534' }}>
                    ✓ Repasse pago{corridaFicha.repasse_data_pago ? ` em ${corridaFicha.repasse_data_pago.split('-').reverse().join('/')}` : ''}
                  </span>
                  {corridaFicha.repasse_forma_pagamento && (
                    <span className="text-[11px] text-gray-500">
                      via {corridaFicha.repasse_forma_pagamento === 'pix' ? 'Pix'
                        : corridaFicha.repasse_forma_pagamento === 'dinheiro' ? 'Dinheiro'
                        : corridaFicha.repasse_forma_pagamento === 'transferencia' ? 'Transferência'
                        : corridaFicha.repasse_forma_pagamento === 'cartao' ? 'Cartão'
                        : corridaFicha.repasse_forma_pagamento}
                    </span>
                  )}
                </div>
                <div className="flex gap-2 shrink-0">
                  <button onClick={() => abrirBaixaRepasse(corridaFicha)}
                    className="text-xs font-semibold underline" style={{ color: '#166534' }}>
                    editar
                  </button>
                  <button onClick={() => desfazerBaixaRepasse(corridaFicha)}
                    className="text-xs font-semibold underline text-gray-500">
                    desfazer
                  </button>
                </div>
              </div>
            )}

            {/* Ações — Confirmada: definir motorista e marcar em andamento */}
            {corridaFicha.status === 'confirmada' && (
              <div className="flex flex-col gap-2 mt-2">
                <button
                  onClick={() => enviarWhatsAppMotorista(corridaFicha, motoristaFicha, voltaDaFicha ? 'ida' : undefined, veiculoFicha)}
                  disabled={!motoristaFicha}
                  className="w-full py-4 rounded-2xl text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
                  style={{ background: '#25D366' }}>
                  💬 Enviar ficha ao motorista{voltaDaFicha ? ' (ida)' : ''}
                </button>
                <button
                  onClick={() => enviarWhatsAppClienteComMotorista(corridaFicha, motoristaFicha, voltaDaFicha ? 'ida' : undefined, veiculoFicha)}
                  disabled={!motoristaFicha}
                  className="w-full py-3.5 rounded-2xl text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
                  style={{ background: '#128C7E' }}>
                  💬 Enviar ficha ao cliente{voltaDaFicha ? ' (ida)' : ''}
                </button>
                {/* KM inicial obrigatório para iniciar corrida (transfer/diária/city_tour) */}
                {(ehTransferOuViagem(corridaFicha.tipo_servico) || ehServicoDispose(corridaFicha.tipo_servico)) ? (() => {
                  const kmIStr = kmInicialFicha.trim()
                  const kmI = lerNumero(kmIStr)
                  const kmValido = !isNaN(kmI) && kmI >= 0
                  return (
                    <div className="rounded-2xl p-3 flex flex-col gap-2" style={{ background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
                      <p className="text-xs font-semibold" style={{ color: '#1D4ED8' }}>🛞 KM inicial <span className="font-normal text-gray-500">— obrigatório para iniciar</span></p>
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        value={kmInicialFicha}
                        onChange={e => setKmInicialFicha(e.target.value)}
                        placeholder="Ex: 45230.5"
                        className="campo-input"
                      />
                      <button
                        onClick={() => marcarEmAndamento(corridaFicha, motoristaFicha, kmI)}
                        disabled={confirmandoFicha || !motoristaFicha || !kmValido}
                        className="w-full py-3.5 rounded-xl text-sm font-bold border disabled:opacity-40"
                        style={{ background: '#E1F5EE', color: '#085041', borderColor: '#9FE1CB' }}>
                        {confirmandoFicha
                          ? 'Salvando...'
                          : !motoristaFicha
                          ? 'Selecione um motorista primeiro'
                          : !kmValido
                          ? 'Informe o KM inicial'
                          : '▶️ Iniciar atendimento'}
                      </button>
                    </div>
                  )
                })() : (
                  <button
                    onClick={() => marcarEmAndamento(corridaFicha, motoristaFicha, null)}
                    disabled={confirmandoFicha || !motoristaFicha}
                    className="w-full py-3.5 rounded-2xl text-sm font-bold border disabled:opacity-40"
                    style={{ background: '#E1F5EE', color: '#085041', borderColor: '#9FE1CB' }}>
                    {confirmandoFicha ? 'Salvando...' : !motoristaFicha ? 'Selecione um motorista primeiro' : '✓ Marcar como Em andamento'}
                  </button>
                )}
              </div>
            )}

            {/* Ações — Em andamento: reenviar fichas + marcar concluído */}
            {corridaFicha.status === 'em_andamento' && (
              <div className="flex flex-col gap-2 mt-2">
                <button
                  onClick={() => enviarWhatsAppMotorista(corridaFicha, corridaFicha.motorista_id ?? '', voltaDaFicha ? 'ida' : undefined, veiculoFicha)}
                  disabled={!corridaFicha.motorista_id}
                  className="w-full py-4 rounded-2xl text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
                  style={{ background: '#25D366' }}>
                  💬 Reenviar ficha ao motorista{voltaDaFicha ? ' (ida)' : ''}
                </button>
                <button
                  onClick={() => enviarWhatsAppClienteComMotorista(corridaFicha, corridaFicha.motorista_id ?? '', voltaDaFicha ? 'ida' : undefined, veiculoFicha)}
                  disabled={!corridaFicha.motorista_id}
                  className="w-full py-3.5 rounded-2xl text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
                  style={{ background: '#128C7E' }}>
                  💬 Reenviar ficha ao cliente{voltaDaFicha ? ' (ida)' : ''}
                </button>
                {/* KM final obrigatório para finalizar corrida (transfer/diária/city_tour) */}
                {(ehTransferOuViagem(corridaFicha.tipo_servico) || ehServicoDispose(corridaFicha.tipo_servico)) ? (() => {
                  const kmFStr = kmFinalFicha.trim()
                  const kmF = lerNumero(kmFStr)
                  const kmValido = !isNaN(kmF) && kmF >= 0
                  const kmInicialSalvo = corridaFicha.km_inicial
                  const kmMenorQueInicial = kmValido && kmInicialSalvo != null && kmF < kmInicialSalvo
                  return (
                    <div className="rounded-2xl p-3 flex flex-col gap-2" style={{ background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
                      {kmInicialSalvo != null && (
                        <p className="text-xs text-gray-500">KM inicial: <strong>{String(kmInicialSalvo).replace('.', ',')}</strong></p>
                      )}
                      <p className="text-xs font-semibold" style={{ color: '#1D4ED8' }}>🛞 KM final <span className="font-normal text-gray-500">— obrigatório para finalizar</span></p>
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        value={kmFinalFicha}
                        onChange={e => setKmFinalFicha(e.target.value)}
                        placeholder="Ex: 45312.8"
                        className="campo-input"
                      />
                      {kmMenorQueInicial && (
                        <p className="text-xs" style={{ color: '#DC2626' }}>⚠️ KM final não pode ser menor que o inicial.</p>
                      )}
                      {kmValido && !kmMenorQueInicial && kmInicialSalvo != null && (
                        <p className="text-xs font-semibold" style={{ color: '#1D4ED8' }}>Total: {(kmF - kmInicialSalvo).toFixed(1).replace('.', ',')} km</p>
                      )}
                      <button
                        onClick={() => marcarConcluida(corridaFicha, kmF)}
                        disabled={confirmandoFicha || !kmValido || kmMenorQueInicial}
                        className="w-full py-3.5 rounded-xl text-sm font-bold border disabled:opacity-40"
                        style={{ background: '#E1F5EE', color: '#085041', borderColor: '#9FE1CB' }}>
                        {confirmandoFicha
                          ? 'Salvando...'
                          : !kmValido
                          ? 'Informe o KM final'
                          : kmMenorQueInicial
                          ? 'KM final inválido'
                          : '⏹️ Finalizar atendimento'}
                      </button>
                    </div>
                  )
                })() : (
                  <button
                    onClick={() => marcarConcluida(corridaFicha, null)}
                    disabled={confirmandoFicha}
                    className="w-full py-3.5 rounded-2xl text-sm font-bold border disabled:opacity-40"
                    style={{ background: '#E1F5EE', color: '#085041', borderColor: '#9FE1CB' }}>
                    {confirmandoFicha ? 'Salvando...' : '✓ Marcar como Concluído'}
                  </button>
                )}
              </div>
            )}

            {/* Ações — Concluída: agradecimento pós-serviço (padrão de mercado
                premium — reforça relacionamento com cliente + fideliza motorista
                parceiro). Só aparece quando corrida está concluída. */}
            {corridaFicha.status === 'concluida' && (
              <div className="flex flex-col gap-2 mt-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">💚 Mensagens de agradecimento</p>
                <button
                  onClick={() => enviarAgradecimentoCliente(corridaFicha)}
                  className="w-full py-3.5 rounded-2xl text-white text-sm font-bold flex items-center justify-center gap-2"
                  style={{ background: '#25D366' }}>
                  🙏 Agradecer cliente
                </button>
                <button
                  onClick={() => enviarAgradecimentoMotorista(corridaFicha)}
                  disabled={!corridaFicha.motorista_id}
                  className="w-full py-3.5 rounded-2xl text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
                  style={{ background: '#128C7E' }}>
                  🤝 Agradecer motorista
                </button>
              </div>
            )}

            {/* ─────────────────────────────────────────────────────────────
                BLOCO DA VOLTA — só aparece quando é PAR ida-volta com duas
                linhas separadas em corridas_empresa (voltaDaFicha).
                Cada ponta tem seus próprios botões Iniciar/Finalizar com
                KMs independentes. Decisão de negócio 2026-07-16: motorista
                pode finalizar só a IDA e a VOLTA continuar aberta até
                acontecer (útil quando a volta é em outro dia).
                ───────────────────────────────────────────────────────── */}
            {voltaDaFicha && (() => {
              const v = voltaDaFicha
              const stMeta = {
                confirmada:   { bg: '#EFF6FF', text: '#1D4ED8', label: 'Confirmada' },
                em_andamento: { bg: '#E1F5EE', text: '#0F6E56', label: 'Em andamento' },
                concluida:    { bg: '#F3F4F6', text: '#6B7280', label: 'Concluída' },
                pendente:     { bg: '#FEF3C7', text: '#92400E', label: 'Pendente' },
                cancelada:    { bg: '#FCEBEB', text: '#A32D2D', label: 'Cancelada' },
              }[v.status] ?? { bg: '#F3F4F6', text: '#6B7280', label: v.status }
              return (
                <div className="rounded-2xl p-4 border-2 flex flex-col gap-3 mt-2" style={{ background: '#EEEDFE', borderColor: '#AFA9EC' }}>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wide" style={{ color: '#3C3489' }}>🔁 Volta</p>
                    <span className="text-[10px] font-semibold px-2 py-1 rounded-full"
                      style={{ background: stMeta.bg, color: stMeta.text }}>
                      {stMeta.label}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-gray-800">{trajeto(v.origem, v.destino)}</p>
                  <p className="text-sm text-gray-600">
                    📅 {v.data_hora.slice(8,10)}/{v.data_hora.slice(5,7)}/{v.data_hora.slice(0,4)} às {v.data_hora.slice(11,16)}
                  </p>
                  {Number(v.valor) > 0 && (
                    <p className="text-sm font-semibold" style={{ color: '#3C3489' }}>
                      💰 R$ {Number(v.valor).toFixed(2).replace('.', ',')}
                    </p>
                  )}

                  {/* Motorista da volta — pode ser diferente do da ida (dias
                      distintos, disponibilidade diferente). Botão "Salvar"
                      só aparece quando o valor muda, igual ao seletor da ida. */}
                  {(v.status === 'confirmada' || v.status === 'em_andamento') && motoristasOpcoes.length > 0 && (
                    <div className="flex flex-col gap-2">
                      <p className="text-xs font-semibold" style={{ color: '#3C3489' }}>
                        {v.status === 'em_andamento' ? '🚗 Motorista da volta' : 'Definir motorista da volta'}
                      </p>
                      <select
                        value={motoristaFichaVolta}
                        onChange={e => { setMotoristaFichaVolta(e.target.value); setVeiculoFichaVolta(veiculoAoTrocar(e.target.value, veiculoFichaVolta)) }}
                        className="w-full px-3 py-2.5 rounded-xl border text-sm text-gray-700 bg-white outline-none"
                        style={{ borderColor: '#AFA9EC' }}>
                        <option value="">Selecione o motorista...</option>
                        {opcaoMotoristaDesativado(motoristaFichaVolta)}
                        {optionsMotoristaAgrupadas()}
                      </select>
                      {motoristaFichaVolta && veiculosParaEscolher(motoristaFichaVolta).length > 0 && (
                        <select
                          value={veiculoFichaVolta}
                          onChange={e => setVeiculoFichaVolta(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border text-sm text-gray-700 bg-white outline-none"
                          style={{ borderColor: '#AFA9EC' }}>
                          <option value="">Veículo a definir</option>
                          {veiculosParaEscolher(motoristaFichaVolta, veiculoFichaVolta).map(v2 => (
                            <option key={v2} value={v2}>🚐 {v2}</option>
                          ))}
                        </select>
                      )}
                      {motoristaFichaVolta && <FotosVeiculo fotos={fotosDoVeiculo(veiculoFichaVolta, carrosEmpresa)} />}
                      {(motoristaFichaVolta !== (v.motorista_id ?? '') || veiculoFichaVolta !== (v.veiculo_atribuido ?? '')) && (
                        <button
                          onClick={() => atribuirMotoristaInline(v, motoristaFichaVolta, veiculoFichaVolta)}
                          disabled={confirmandoFicha}
                          className="w-full py-2.5 rounded-xl text-xs font-semibold border disabled:opacity-40"
                          style={{ background: '#3C3489', color: '#fff', borderColor: '#3C3489' }}>
                          {confirmandoFicha
                            ? 'Salvando…'
                            : motoristaFichaVolta
                            ? (motoristaSemApp(motoristaFichaVolta) ? '💾 Salvar motorista da volta' : '💾 Salvar motorista da volta (notifica ele agora)')
                            : '💾 Remover motorista da volta'}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Confirmação por WhatsApp — separada da ida. Reportado pelo
                      Julimar: quando ida e volta são em dias diferentes, o
                      motorista/cliente precisam de uma confirmação específica
                      da volta, não só a mensagem combinada da ida. */}
                  {(v.status === 'confirmada' || v.status === 'em_andamento') && (
                    <div className="flex flex-col gap-2">
                      <button
                        onClick={() => enviarWhatsAppMotorista(v, motoristaFichaVolta || (v.motorista_id ?? ''), 'volta', veiculoFichaVolta)}
                        disabled={!motoristaFichaVolta && !v.motorista_id}
                        className="w-full py-3 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
                        style={{ background: '#25D366' }}>
                        💬 {v.status === 'em_andamento' ? 'Reenviar' : 'Enviar'} ficha ao motorista (volta)
                      </button>
                      <button
                        onClick={() => enviarWhatsAppClienteComMotorista(v, motoristaFichaVolta || (v.motorista_id ?? ''), 'volta', veiculoFichaVolta)}
                        disabled={!motoristaFichaVolta && !v.motorista_id}
                        className="w-full py-2.5 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
                        style={{ background: '#128C7E' }}>
                        💬 {v.status === 'em_andamento' ? 'Reenviar' : 'Enviar'} ficha ao cliente (volta)
                      </button>
                    </div>
                  )}

                  {tipoOperacao !== 'rota_fixa' && (
                    <AndamentoAtendimento iniciado={v.iniciado_em} embarcado={v.embarcado_em} finalizado={v.finalizado_em} />
                  )}

                  {/* KM da volta se ja preenchido */}
                  {(v.km_inicial != null || v.km_final != null) && (
                    <div className="rounded-xl p-2 border" style={{ background: '#fff', borderColor: '#BFDBFE' }}>
                      <div className="flex justify-between text-xs">
                        <span className="text-gray-600">
                          KM Inicial: <strong>{v.km_inicial != null ? String(v.km_inicial).replace('.', ',') : '—'}</strong>
                          {v.iniciado_em && <span className="text-gray-400"> ({horaLocal(v.iniciado_em)}h)</span>}
                        </span>
                        <span className="text-gray-600">
                          Final: <strong>{v.km_final != null ? String(v.km_final).replace('.', ',') : '—'}</strong>
                          {v.finalizado_em && <span className="text-gray-400"> ({horaLocal(v.finalizado_em)}h)</span>}
                        </span>
                      </div>
                      {v.km_inicial != null && v.km_final != null && v.km_final >= v.km_inicial && (
                        <p className="text-xs font-bold mt-1" style={{ color: '#1D4ED8' }}>
                          Total: {(Number(v.km_final) - Number(v.km_inicial)).toFixed(1).replace('.', ',')} km
                        </p>
                      )}
                    </div>
                  )}

                  {/* Iniciar volta */}
                  {v.status === 'confirmada' && (ehTransferOuViagem(v.tipo_servico) || ehServicoDispose(v.tipo_servico)) && (() => {
                    const kmI = lerNumero(kmInicialFichaVolta)
                    const kmValido = !isNaN(kmI) && kmI >= 0
                    return (
                      <div className="flex flex-col gap-2">
                        <p className="text-xs font-semibold" style={{ color: '#3C3489' }}>🛞 KM inicial da volta</p>
                        <input type="number" step="0.1" min={0}
                          value={kmInicialFichaVolta}
                          onChange={e => setKmInicialFichaVolta(e.target.value)}
                          placeholder="Ex: 45312.0"
                          className="campo-input" />
                        <button
                          onClick={() => marcarEmAndamento(v, v.motorista_id ?? '', kmI)}
                          disabled={confirmandoFicha || !kmValido}
                          className="w-full py-3 rounded-xl text-sm font-bold border disabled:opacity-40"
                          style={{ background: '#3C3489', color: '#fff', borderColor: '#3C3489' }}>
                          {confirmandoFicha ? 'Salvando…' : !kmValido ? 'Informe o KM inicial' : '▶️ Iniciar volta'}
                        </button>
                      </div>
                    )
                  })()}

                  {/* Finalizar volta */}
                  {v.status === 'em_andamento' && (ehTransferOuViagem(v.tipo_servico) || ehServicoDispose(v.tipo_servico)) && (() => {
                    const kmF = lerNumero(kmFinalFichaVolta)
                    const kmValido = !isNaN(kmF) && kmF >= 0
                    const kmMenor = kmValido && v.km_inicial != null && kmF < v.km_inicial
                    return (
                      <div className="flex flex-col gap-2">
                        {v.km_inicial != null && (
                          <p className="text-xs text-gray-500">KM inicial: <strong>{String(v.km_inicial).replace('.', ',')}</strong></p>
                        )}
                        <p className="text-xs font-semibold" style={{ color: '#3C3489' }}>🛞 KM final da volta</p>
                        <input type="number" step="0.1" min={0}
                          value={kmFinalFichaVolta}
                          onChange={e => setKmFinalFichaVolta(e.target.value)}
                          placeholder="Ex: 45400.5"
                          className="campo-input" />
                        {kmMenor && (
                          <p className="text-xs" style={{ color: '#DC2626' }}>⚠️ KM final não pode ser menor que o inicial.</p>
                        )}
                        {kmValido && !kmMenor && v.km_inicial != null && (
                          <p className="text-xs font-semibold" style={{ color: '#3C3489' }}>
                            Total: {(kmF - Number(v.km_inicial)).toFixed(1).replace('.', ',')} km
                          </p>
                        )}
                        <button
                          onClick={() => marcarConcluida(v, kmF)}
                          disabled={confirmandoFicha || !kmValido || kmMenor}
                          className="w-full py-3 rounded-xl text-sm font-bold border disabled:opacity-40"
                          style={{ background: '#3C3489', color: '#fff', borderColor: '#3C3489' }}>
                          {confirmandoFicha ? 'Salvando…' : !kmValido ? 'Informe o KM final' : kmMenor ? 'KM final inválido' : '⏹️ Finalizar volta'}
                        </button>
                      </div>
                    )
                  })()}

                  {v.status === 'concluida' && (() => {
                    const mv = v.motorista_id ? motoristaInfo(v, v.motorista_id) : null
                    const veiculoV = mv ? (v.veiculo_atribuido || [mv.veiculo, mv.cor, mv.placa].filter(Boolean).join(' · ')) : ''
                    return (
                      <div className="rounded-lg p-2 border" style={{ background: '#F3F4F6', borderColor: '#E5E7EB' }}>
                        <p className="text-xs text-gray-500">✅ Volta concluída.</p>
                        {mv && (
                          <p className="text-xs text-gray-700 mt-1">
                            🚗 <span className="font-semibold">{mv.nome}</span>{veiculoV ? ` · ${veiculoV}` : ''}
                          </p>
                        )}
                      </div>
                    )
                  })()}
                </div>
              )
            })()}
          </div>
        </div>
      )}

      {/* Modal formulário nova/editar corrida.
          z-[60]: acima do menu de baixo (z-50), que senão cobre o rodapé e
          deixa o botão de confirmar sem clique. Fica no mesmo nível da ficha,
          mas vence por vir depois no HTML — que é o certo, já que este
          formulário abre a partir dela. */}
      {modalAberto && (
        <div className="fixed inset-0 z-[60] flex flex-col" style={{ background: '#fff' }}>
          <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-4 flex items-center gap-3 flex-shrink-0">
            <button onClick={() => setModalAberto(false)} style={{ color: '#9FE1CB' }} className="text-2xl">‹</button>
            <p style={{ color: '#E1F5EE' }} className="text-sm font-semibold">
              {corridaEditando ? 'Editar atendimento' : servicoAlvo ? 'Adicionar veículo ao serviço' : duplicandoDe ? 'Duplicar atendimento' : 'Novo atendimento'}
            </p>
          </div>

          <div className="flex-1 overflow-y-auto px-4 pt-4 pb-20 flex flex-col gap-3">

            {servicoAlvo && !corridaEditando && (
              <div className="rounded-xl p-3 text-xs leading-relaxed" style={{ background: '#E1F5EE', color: '#085041' }}>
                🚐 <span className="font-bold">Novo veículo do serviço {servicoAlvo.nome}.</span>{' '}
                Data, local e cliente são os mesmos.
              </div>
            )}
            {servicoAlvo && !corridaEditando && (
              <VeiculosExtras solo itens={form.veiculos_extras} onChange={veiculos_extras => setForm(f => ({ ...f, veiculos_extras }))}
                motoristas={motoristasEmOrdem} veiculosPara={veiculosParaEscolher}
                temVolta={form.ida_volta} valorUnico={valorUnico} porTempo={ehPorTempo(form.tipo_servico)} totalPrimeiro={0} />
            )}

            {duplicandoDe && !corridaEditando && (
              <div className="rounded-xl p-3 text-xs leading-relaxed" style={{ background: '#EEF2FF', color: '#3730A3' }}>
                📋 <span className="font-bold">Cópia do atendimento {duplicandoDe}.</span>{' '}
                Escolha a nova data e horário{form.ida_volta ? ' da ida e da volta' : ''} e confira passageiro e voo antes de salvar. O atendimento original não muda.
              </div>
            )}

            {!servicoAlvo && <>
            {tipoOperacao !== 'rota_fixa' && (
              <Campo label="Nome do serviço (opcional)">
                <input value={form.nome_servico} maxLength={80}
                  onChange={e => setForm(f => ({ ...f, nome_servico: e.target.value }))}
                  placeholder="Ex: Show da banda em Recife" className="campo-input" />
                <p className="text-xs text-gray-600 mt-1">O motorista também vê este nome.</p>
              </Campo>
            )}

            <Campo label="Tipo de serviço">
              <select value={form.tipo_servico}
                onChange={e => setForm(f => {
                  const tipo = e.target.value
                  // Diaria e city tour tem valor UNICO — nao existe "volta"
                  // cobrada a parte. O toggle "Ida e volta?" ja fica escondido
                  // nesses tipos, mas o estado ficava ligado se o gestor
                  // marcasse antes de trocar o tipo: sobravam os campos de
                  // valor/endereco/observacao da volta e, pior, salvar criava
                  // uma segunda corrida fantasma. Desliga junto com o tipo
                  // (Julimar, 2026-08-05).
                  // Editando um PAR que ja existe (voltaIdEditando), a volta e
                  // uma linha real: zerar aqui apagava o repasse/observacoes/KM
                  // dela no salvar (a volta ficava com o repasse da ida).
                  if (ehServicoDispose(tipo) && !voltaIdEditando) {
                    return {
                      ...f, ...SEM_VOLTA, tipo_servico: tipo,
                    }
                  }
                  // Viagem tem um valor só e os outros tipos têm dois: soma ou
                  // reparte ao trocar, para o total não mudar sozinho.
                  const era = f.tipo_servico === 'viagem', vira = tipo === 'viagem', valorAtual = lerValor(f.preco)
                  if (parNoForm && era !== vira && valorAtual > 0) {
                    const metade = Math.round(valorAtual * 50) / 100
                    const daVolta = f.preco_volta.trim() ? lerValor(f.preco_volta) || 0 : valorAtual
                    return vira
                      ? { ...f, tipo_servico: tipo, preco: paraCampo(Math.round((valorAtual + daVolta) * 100) / 100) }
                      : { ...f, tipo_servico: tipo, preco: paraCampo(Math.round((valorAtual - metade) * 100) / 100), preco_volta: paraCampo(metade) }
                  }
                  return { ...f, tipo_servico: tipo }
                })}
                className="campo-input">
                {tipoOperacao === 'rota_fixa' ? (
                  <>
                    <option value="fretamento">Fretamento</option>
                    <option value="excursao">Excursão</option>
                    {/* Carro fechado: veículo exclusivo, fora da grade da rota
                        (ASF/Recife, 2026-08-06). */}
                    <option value="carro_fechado">Carro fechado</option>
                  </>
                ) : (
                  <>
                    <option value="transfer">Transfer</option>
                    <option value="viagem">Viagem</option>
                    <option value="disposicao">Disposição (por tempo)</option>
                    <option value="diaria">Diária</option>
                    <option value="turismo">Turismo</option>
                    <option value="city_tour">City Tour</option>
                  </>
                )}
              </select>
            </Campo>

            {/* Motorista movido pro topo pra ficar visível na edição sem
                precisar rolar. Notificação push é disparada automaticamente
                quando o gestor atribui/troca motorista (funcao
                notificarMotoristaAtribuido). */}
            <Campo label="Motorista atribuído">
              <select value={form.motorista_id}
                onChange={e => {
                  const id = e.target.value
                  const mot = motoristasOpcoes.find(m => m.id === id)
                  const valorNum = precoDoTrecho()
                  // Auto-calcula repasse respeitando o MODO do motorista:
                  //   - percentual: valor da corrida * percentual / 100 (auto)
                  //   - valor_fixo (= "valor combinado"): NAO auto-preenche. Gestor
                  //     digita cada atendimento porque cada corrida tem valor combinado
                  //     unico com o motorista. Zero risco de repassar valor errado.
                  //   - sem repasse (funcionario): fica em branco
                  // So preenche se campo estiver vazio (nao sobrescreve edicao manual).
                  let repasseAuto = form.valor_repasse_motorista
                  let repasseVoltaAuto = form.valor_repasse_volta
                  // Inferir modo pra motoristas legados que so tem percentual_repasse
                  const modo = mot ? (mot.modo_repasse ?? (mot.percentual_repasse ? 'percentual' : null)) : null
                  if (!form.valor_repasse_motorista && mot) {
                    if (modo === 'percentual' && mot.percentual_repasse && valorNum > 0) {
                      repasseAuto = paraCampo(valorNum * mot.percentual_repasse / 100)
                    }
                    // modo=valor_fixo: nao auto-preenche (gestor digita)
                  }
                  // Volta com preco proprio diferente da ida: o % tambem vale
                  // sobre o preco da volta. Preco igual fica em branco (= ida).
                  const valorVoltaNum = valorUnico ? valorNum : (lerValor(form.preco_volta) || 0)
                  if (!form.valor_repasse_volta && mot && form.ida_volta && modo === 'percentual'
                    && mot.percentual_repasse && valorVoltaNum > 0 && valorVoltaNum !== valorNum) {
                    repasseVoltaAuto = paraCampo(valorVoltaNum * mot.percentual_repasse / 100)
                  }
                  setForm(f => ({ ...f, motorista_id: id, valor_repasse_motorista: repasseAuto, valor_repasse_volta: repasseVoltaAuto }))
                }}
                className="campo-input">
                <option value="">A definir</option>
                {opcaoMotoristaDesativado(form.motorista_id)}
                {(() => {
                  const renderOpt = (m: MotoristaOpcao) => {
                    const modo = m.modo_repasse ?? (m.percentual_repasse ? 'percentual' : null)
                    const info = modo === 'percentual' && m.percentual_repasse ? ` · ${m.percentual_repasse}% repasse`
                      : modo === 'valor_fixo' ? ` · valor combinado`
                      : ''
                    return <option key={m.id} value={m.id}>{m.nome}{info}</option>
                  }
                  const { favoritos, demais, temFavorito } = agruparFavoritos(motoristasOpcoes, m => m.nome)
                  return temFavorito ? (
                    <>
                      <optgroup label="⭐ Favoritos">{favoritos.map(renderOpt)}</optgroup>
                      <optgroup label="Todos">{demais.map(renderOpt)}</optgroup>
                    </>
                  ) : demais.map(renderOpt)
                })()}
              </select>
            </Campo>

            {/* Só no atendimento novo; depois de criado, troca-se na ficha. */}
            {!corridaEditando && frota.length > 0 && (
              <Campo label="Veículo">
                <select value={form.veiculo} onChange={e => setForm(f => ({ ...f, veiculo: e.target.value }))}
                  className="campo-input">
                  <option value="">
                    {form.motorista_id && veiculosDoMotorista(form.motorista_id)[0]
                      ? `Carro do motorista: ${veiculosDoMotorista(form.motorista_id)[0]}` : 'A definir'}
                  </option>
                  {veiculosParaEscolher(form.motorista_id, form.veiculo).map(v => <option key={v} value={v}>{v}</option>)}
                </select>
                {form.veiculo && <div className="mt-2"><FotosVeiculo fotos={fotosDoVeiculo(form.veiculo, carrosEmpresa)} /></div>}
              </Campo>
            )}

            {/* Motorista da VOLTA — par ida-volta (criando ou editando o par).
                Em branco = mesmo motorista da ida. Preenchido = motorista
                proprio da volta. Antes a edicao SEMPRE forcava o mesmo
                motorista pras duas pontas (cliente do 19 98124-0699,
                2026-11-21). Link publico (ida_volta sem voltaIdEditando) e
                uma linha so: nao aparece. */}
            {form.motorista_id && form.ida_volta && (!corridaEditando || voltaIdEditando) && (
              <Campo label="Motorista da volta">
                <select value={form.motorista_id_volta}
                  onChange={e => {
                    const id = e.target.value
                    const mot = motoristasOpcoes.find(m => m.id === id)
                    // Auto-repasse da volta pelo % do motorista NOVO da volta.
                    // So preenche se o campo de repasse da volta estiver vazio
                    // (nao sobrescreve o que o gestor ja digitou).
                    let repasseVoltaAuto = form.valor_repasse_volta
                    const modo = mot ? (mot.modo_repasse ?? (mot.percentual_repasse ? 'percentual' : null)) : null
                    const valorVoltaNum = valorUnico ? 0 : (lerValor(form.preco_volta) || 0)
                    const valorIdaNum = precoDoTrecho()
                    const valorBase = valorVoltaNum > 0 ? valorVoltaNum : valorIdaNum
                    if (!form.valor_repasse_volta && mot && modo === 'percentual'
                      && mot.percentual_repasse && valorBase > 0) {
                      repasseVoltaAuto = paraCampo(valorBase * mot.percentual_repasse / 100)
                    }
                    setForm(f => ({ ...f, motorista_id_volta: id, valor_repasse_volta: repasseVoltaAuto }))
                  }}
                  className="campo-input">
                  <option value="">Mesmo da ida</option>
                  {opcaoMotoristaDesativado(form.motorista_id_volta)}
                  {(() => {
                    const renderOpt = (m: MotoristaOpcao) => {
                      const modo = m.modo_repasse ?? (m.percentual_repasse ? 'percentual' : null)
                      const info = modo === 'percentual' && m.percentual_repasse ? ` · ${m.percentual_repasse}% repasse`
                        : modo === 'valor_fixo' ? ` · valor combinado`
                        : ''
                      return <option key={m.id} value={m.id}>{m.nome}{info}</option>
                    }
                    const { favoritos, demais, temFavorito } = agruparFavoritos(motoristasOpcoes, m => m.nome)
                    return temFavorito ? (
                      <>
                        <optgroup label="⭐ Favoritos">{favoritos.map(renderOpt)}</optgroup>
                        <optgroup label="Todos">{demais.map(renderOpt)}</optgroup>
                      </>
                    ) : demais.map(renderOpt)
                  })()}
                </select>
                <p className="text-[10px] text-gray-400 mt-1">
                  Em branco, a volta fica com o mesmo motorista da ida.
                </p>
              </Campo>
            )}

            {/* Repasse ao motorista parceiro. Aparece so quando tem motorista
                atribuido. Autopreenchido pelo percentual padrao — gestor pode
                editar. Lucro real = valor - repasse (mostrado na ficha). */}
            {form.motorista_id && (
              <Campo label={form.ida_volta && (!corridaEditando || voltaIdEditando) ? 'Valor de repasse ao motorista — ida (R$)' : 'Valor de repasse ao motorista (R$)'}>
                <CampoValor value={form.valor_repasse_motorista} placeholder="Ex: 350,00"
                  onChange={v => setForm(f => ({ ...f, valor_repasse_motorista: v }))} />
                <p className="text-[10px] text-gray-400 mt-1">
                  Deixe em branco pra motorista funcionário (sem repasse).
                  Se o motorista tem % configurado, o valor é calculado automaticamente.
                </p>
              </Campo>
            )}

            {/* Quem paga o repasse (Alexandre 2026-12-08): empresa (padrao)
                ou cliente direto (dinheiro, Pix do bolso no final do servico).
                Aparece junto do "Seu repasse" no WhatsApp do motorista e na
                ficha do app dele, pra ele saber se vai receber da empresa ou
                pegar direto com o passageiro. */}
            {form.motorista_id && form.valor_repasse_motorista.trim() && (
              <Campo label="Como será feito o repasse?">
                <div className="grid grid-cols-2 gap-2">
                  {([
                    // Rotulos pedidos pelo Alexandre (2026-12-15): os motoristas
                    // dele estavam questionando no grupo quem paga o servico.
                    // "Servico pago pela {empresa}" deixa explicito — melhor que
                    // "Empresa paga" generico.
                    { v: 'empresa', label: `🏢 Serviço pago pela ${empresaNome || 'empresa'}` },
                    { v: 'cliente', label: '🤝 Serviço pago pelo cliente' },
                  ] as const).map(op => (
                    <button type="button" key={op.v}
                      onClick={() => setForm(f => ({ ...f, pagador_repasse: op.v }))}
                      className="py-2 px-2 rounded-lg text-xs font-semibold border leading-tight"
                      style={form.pagador_repasse === op.v
                        ? { background: '#0F6E56', color: '#fff', borderColor: '#0F6E56' }
                        : { background: '#fff', color: '#374151', borderColor: '#e5e7eb' }}>
                      {op.label}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-gray-400 mt-1">
                  {form.pagador_repasse === 'cliente'
                    ? 'O motorista verá "Serviço pago pelo cliente" no app — quem acerta com ele é o passageiro, geralmente em dinheiro ou Pix na hora.'
                    : `O motorista verá "Serviço pago pela ${empresaNome || 'empresa'}" no app — você repassa o valor depois que receber do cliente.`}
                </p>
              </Campo>
            )}

            {/* Repasse da VOLTA — so no par ida-volta (criando ou editando o
                par). Antes nao existia: a edicao gravava o repasse so na ida
                (Julimar 2026-11-01). Em branco = mesmo valor da ida. */}
            {form.motorista_id && form.ida_volta && (!corridaEditando || voltaIdEditando) && (
              <Campo label="Valor de repasse ao motorista — volta (R$)">
                <CampoValor value={form.valor_repasse_volta}
                  onChange={v => setForm(f => ({ ...f, valor_repasse_volta: v }))}
                  placeholder={form.valor_repasse_motorista ? `Mesmo da ida (R$ ${form.valor_repasse_motorista})` : 'Mesmo da ida'} />
                <p className="text-[10px] text-gray-400 mt-1">
                  Em branco, a volta fica com o mesmo repasse da ida.
                </p>
              </Campo>
            )}

            {/* 2º motorista, opcional (Júnior, 2026-12-24): viagem longa vai com
                dois, cada um com o seu valor. Os mesmos na ida e na volta. */}
            {tipoOperacao !== 'rota_fixa' && form.motorista_id && !form.tem_motorista2 && (
              <button type="button" onClick={() => setForm(f => ({ ...f, tem_motorista2: true }))}
                className="w-full py-2.5 rounded-xl text-xs font-semibold border"
                style={{ background: '#fff', color: '#0F6E56', borderColor: '#9FE1CB', borderStyle: 'dashed' }}>
                + Adicionar 2º motorista (opcional)
              </button>
            )}
            {tipoOperacao !== 'rota_fixa' && form.motorista_id && form.tem_motorista2 && (() => {
              const par = form.ida_volta && (!corridaEditando || !!voltaIdEditando)
              const ida2 = lerValor(form.valor_repasse2) || 0
              const volta2 = form.valor_repasse2_volta.trim() ? lerValor(form.valor_repasse2_volta) || 0 : ida2
              return (
                <div className="rounded-2xl p-3 flex flex-col gap-3" style={{ background: '#F0FAF6', border: '1px solid #9FE1CB' }}>
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold" style={{ color: '#085041' }}>🚗 2º motorista</p>
                    <button type="button" className="text-xs font-semibold underline" style={{ color: '#A32D2D' }}
                      onClick={() => setForm(f => ({ ...f, tem_motorista2: false, motorista2_id: '', valor_repasse2: '', valor_repasse2_volta: '' }))}>
                      Tirar
                    </button>
                  </div>
                  <Campo label={par ? 'Nome (vai na ida e na volta)' : 'Nome'}>
                    <select value={form.motorista2_id} className="campo-input"
                      onChange={e => {
                        const id = e.target.value
                        const pct = motoristasOpcoes.find(m => m.id === id)
                        const valor = precoDoTrecho()
                        const auto = pct?.percentual_repasse && (pct.modo_repasse ?? 'percentual') === 'percentual' && valor > 0
                          ? paraCampo(valor * pct.percentual_repasse / 100) : ''
                        setForm(f => ({ ...f, motorista2_id: id, valor_repasse2: f.valor_repasse2 || auto }))
                      }}>
                      <option value="">Selecione...</option>
                      {opcaoMotoristaDesativado(form.motorista2_id)}
                      {motoristasOpcoes.filter(m => m.id !== form.motorista_id && m.id !== form.motorista_id_volta)
                        .map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
                    </select>
                  </Campo>
                  <Campo label={par ? 'Valor para ele — ida (R$)' : 'Valor para ele (R$)'}>
                    <CampoValor value={form.valor_repasse2} placeholder="Ex: 350,00"
                      onChange={v => setForm(f => ({ ...f, valor_repasse2: v }))} />
                    <p className="text-xs text-gray-600 mt-1">
                      Escreva quanto ele vai receber, mesmo que seja só a diária. Em branco, o sistema entende que não há nada a pagar a ele.
                    </p>
                  </Campo>
                  {par && (
                    <Campo label="Valor para ele — volta (R$)">
                      <CampoValor value={form.valor_repasse2_volta}
                        placeholder={form.valor_repasse2 ? `Mesmo da ida (R$ ${form.valor_repasse2})` : 'Mesmo da ida'}
                        onChange={v => setForm(f => ({ ...f, valor_repasse2_volta: v }))} />
                    </Campo>
                  )}
                  {par && ida2 + volta2 > 0 && (
                    <div className="rounded-xl px-3 py-2 flex items-center justify-between" style={{ background: '#E1F5EE' }}>
                      <span className="text-xs font-medium" style={{ color: '#085041' }}>Total para ele (ida + volta)</span>
                      <span className="text-sm font-bold" style={{ color: '#0F6E56' }}>{reais(ida2 + volta2)}</span>
                    </div>
                  )}
                </div>
              )
            })()}

            {/* Excedentes da contratacao (Julimar 2026-11-19): transfer cobra
                hora parada passada a tolerancia; diaria/city tour cobra hora
                extra e km acima da franquia. Valores mudam a cada contratacao.
                O motorista informa o tempo no app; o gestor lanca na ficha. */}
            {(ehTransferOuViagem(form.tipo_servico) || ehServicoDispose(form.tipo_servico)) && (() => {
              const ehDiaria = ehServicoDispose(form.tipo_servico)
              const algumPreenchido = [form.exc_franquia_horas, form.exc_franquia_km, form.exc_valor_hora_extra, form.exc_valor_km,
                form.exc_tolerancia_min, form.exc_valor_hora_parada, form.exc_pct_repasse].some(v => v.trim())
              const precoNum = precoDoTrecho()
              const repasseNum = lerValor(form.valor_repasse_motorista)
              const pctBase = precoNum > 0 && repasseNum > 0 ? Math.round((repasseNum / precoNum) * 100) : null
              const campo = (label: string, chave: keyof FormCorrida, placeholder: string) => (
                <Campo label={label}>
                  {label.includes('R$') ? (
                    <CampoValor value={form[chave] as string} placeholder={placeholder}
                      onChange={v => setForm(f => ({ ...f, [chave]: v }))} />
                  ) : (
                    <input type="number" min={0} step="any" inputMode="decimal"
                      value={form[chave] as string}
                      onChange={e => setForm(f => ({ ...f, [chave]: e.target.value }))}
                      placeholder={placeholder} className="campo-input" />
                  )}
                </Campo>
              )
              return (
                <details open={algumPreenchido} className="rounded-xl px-3 py-2" style={{ background: '#FFFBEB', border: '1px solid #FDE68A' }}>
                  <summary className="text-sm font-semibold cursor-pointer py-1" style={{ color: '#92400E' }}>
                    ⏱ Excedentes {ehDiaria ? '(hora extra e km)' : '(hora parada)'} — opcional
                  </summary>
                  <div className="flex flex-col gap-3 mt-2 pb-1">
                    <p className="text-[11px] leading-relaxed" style={{ color: '#92400E' }}>
                      {ehDiaria
                        ? 'Franquia contratada e quanto cobrar pelo que passar. O motorista informa as horas extras no app; o km excedente sai do KM inicial e final.'
                        : 'Tolerância de espera e quanto cobrar pela hora parada depois dela. O motorista informa no app quanto tempo esperou.'}
                    </p>
                    {ehDiaria ? (
                      <>
                        <div className="grid grid-cols-2 gap-2">
                          {campo('Franquia de horas', 'exc_franquia_horas', 'Ex: 10')}
                          {campo('Franquia de km', 'exc_franquia_km', 'Ex: 100')}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {campo('Hora extra (R$/hora)', 'exc_valor_hora_extra', 'Ex: 80')}
                          {campo('Km excedente (R$/km)', 'exc_valor_km', 'Ex: 2,50')}
                        </div>
                      </>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {campo('Tolerância (minutos)', 'exc_tolerancia_min', 'Ex: 30')}
                        {campo('Hora parada (R$/hora)', 'exc_valor_hora_parada', 'Ex: 60')}
                      </div>
                    )}
                    {form.motorista_id && (
                      <div>
                        {campo('% dos excedentes para o motorista', 'exc_pct_repasse', pctBase != null ? `Ex: ${pctBase}` : 'Ex: 50')}
                        {pctBase != null && (
                          <button type="button" onClick={() => setForm(f => ({ ...f, exc_pct_repasse: String(pctBase) }))}
                            className="text-[11px] font-semibold underline mt-1" style={{ color: '#92400E' }}>
                            Usar o mesmo % do repasse deste atendimento ({pctBase}%)
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </details>
              )
            })()}

            {tipoOperacao !== 'rota_fixa' && (
              <Campo label="Rota">
                <select value={form.rota_id} onChange={e => selecionarRota(e.target.value)} className="campo-input">
                  <option value="">Selecione uma rota...</option>
                  {(() => {
                    const renderOpt = (r: RotaOpcao) => (
                      <option key={r.id} value={r.id}>
                        {nomeDaRota(r)} — R$ {Number(r.preco).toFixed(2).replace('.', ',')}
                      </option>
                    )
                    const { favoritos, demais, temFavorito } = agruparFavoritos(rotasOpcoes, r => nomeDaRota(r))
                    return temFavorito ? (
                      <>
                        <optgroup label="⭐ Favoritas">{favoritos.map(renderOpt)}</optgroup>
                        <optgroup label="Todas">{demais.map(renderOpt)}</optgroup>
                      </>
                    ) : demais.map(renderOpt)
                  })()}
                  <option value="manual">✏️ Outra rota (digitar manualmente)</option>
                </select>
              </Campo>
            )}

            <div className="rounded-xl px-3 py-3" style={{ background: '#E6F1FB' }}>
              <p className="text-xs font-semibold mb-2" style={{ color: '#0C447C' }}>
                {ehServicoDispose(form.tipo_servico) ? '🚗 Serviço' : '🚗 Ida'}
              </p>

              <Campo label={ehPorTempo(form.tipo_servico) ? 'Serviço *' : ehServicoDispose(form.tipo_servico) ? 'Local de início *' : 'Origem *'}>
                <input
                  value={form.origem}
                  onChange={e => setForm(f => ({ ...f, origem: e.target.value }))}
                  readOnly={camposRotaBloqueados}
                  placeholder={ehPorTempo(form.tipo_servico) ? 'Ex: Diária de 12 horas em Cuiabá' : ehServicoDispose(form.tipo_servico) ? 'Ex: Aeroporto, hotel, residência do cliente' : 'Ex: Aeroporto Internacional'}
                  className="campo-input"
                  style={{
                    background: camposRotaBloqueados ? '#f9fafb' : '#fff',
                    color: camposRotaBloqueados ? '#6B7280' : '#222',
                  }}
                />
              </Campo>

              {ehPorTempo(form.tipo_servico) && (
                <p className="text-xs text-gray-600">O lugar de buscar o cliente vai em &quot;Endereço de embarque&quot;, mais abaixo. É o que o motorista abre no mapa.</p>
              )}
              {ehPorTempo(form.tipo_servico) && !form.destino && !destinoAberto ? (
                <button type="button" onClick={() => setDestinoAberto(true)}
                  className="self-start text-sm font-semibold py-1" style={{ color: '#0C447C' }}>
                  + Adicionar destino (opcional)
                </button>
              ) : (
              <Campo label={ehServicoDispose(form.tipo_servico) ? 'Destino principal (opcional)' : 'Destino *'}>
                <input
                  value={form.destino}
                  onChange={e => setForm(f => ({ ...f, destino: e.target.value }))}
                  readOnly={destinoBloqueado}
                  placeholder={ehServicoDispose(form.tipo_servico) ? 'Ex: Petrópolis, Campo do Grêmio (deixe vazio se ainda não sabe)' : 'Ex: Hotel Tropical'}
                  className="campo-input"
                  style={{
                    background: destinoBloqueado ? '#f9fafb' : '#fff',
                    color: destinoBloqueado ? '#6B7280' : '#222',
                  }}
                />
              </Campo>
              )}

              {/* Paradas intermediarias — Alexandre 2026-12-08: atende
                  laboratorios e precisa planejar rota com N paradas entre
                  origem e destino (ex: busca pacientes nas casas, deixa no
                  aeroporto). So faz sentido em transfer. Lista ordenada,
                  cada parada tem descricao/endereco/horario. */}
              {aceitaParadasPlanejadas(form.tipo_servico) && (
                <div className="rounded-xl p-3 flex flex-col gap-2"
                  style={{ background: '#F5F9FF', border: '1px solid #BFDBFE' }}>
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold" style={{ color: '#0C447C' }}>
                      🔸 Paradas pelo caminho ({form.paradas_atendimento.length})
                    </p>
                    <button type="button"
                      onClick={() => setForm(f => ({
                        ...f,
                        paradas_atendimento: [...f.paradas_atendimento, {}],
                      }))}
                      className="text-xs font-semibold" style={{ color: '#1D4ED8' }}>
                      + Adicionar parada
                    </button>
                  </div>
                  {form.paradas_atendimento.length === 0 && (
                    <p className="text-[11px]" style={{ color: '#4B7BAA' }}>
                      Opcional. Use quando houver paradas entre a origem e o destino
                      (ex: buscar pacientes em casa antes de levar ao laboratório).
                    </p>
                  )}
                  {form.paradas_atendimento.map((p, idx) => (
                    <div key={idx} className="rounded-lg p-2.5 flex flex-col gap-2 bg-white"
                      style={{ border: '1px solid #BFDBFE' }}>
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold" style={{ color: '#0C447C' }}>
                          Parada {idx + 1}
                        </span>
                        <div className="flex gap-1">
                          {idx > 0 && (
                            <button type="button"
                              onClick={() => setForm(f => {
                                const n = [...f.paradas_atendimento]
                                ;[n[idx - 1], n[idx]] = [n[idx], n[idx - 1]]
                                return { ...f, paradas_atendimento: n }
                              })}
                              title="Mover pra cima"
                              className="text-xs px-1.5 py-0.5 rounded border"
                              style={{ borderColor: '#BFDBFE', color: '#1D4ED8' }}>
                              ↑
                            </button>
                          )}
                          {idx < form.paradas_atendimento.length - 1 && (
                            <button type="button"
                              onClick={() => setForm(f => {
                                const n = [...f.paradas_atendimento]
                                ;[n[idx], n[idx + 1]] = [n[idx + 1], n[idx]]
                                return { ...f, paradas_atendimento: n }
                              })}
                              title="Mover pra baixo"
                              className="text-xs px-1.5 py-0.5 rounded border"
                              style={{ borderColor: '#BFDBFE', color: '#1D4ED8' }}>
                              ↓
                            </button>
                          )}
                          <button type="button"
                            onClick={() => setForm(f => ({
                              ...f,
                              paradas_atendimento: f.paradas_atendimento.filter((_, i) => i !== idx),
                            }))}
                            className="text-xs px-1.5 py-0.5 rounded"
                            style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                            ✕
                          </button>
                        </div>
                      </div>
                      <input
                        value={p.descricao || ''}
                        onChange={e => setForm(f => ({
                          ...f,
                          paradas_atendimento: f.paradas_atendimento.map((x, i) =>
                            i === idx ? { ...x, descricao: e.target.value } : x),
                        }))}
                        placeholder="Nome / descrição (ex: Casa Sr. João)"
                        className="campo-input"
                      />
                      <input
                        type="time"
                        value={p.horario || ''}
                        onChange={e => setForm(f => ({
                          ...f,
                          paradas_atendimento: f.paradas_atendimento.map((x, i) =>
                            i === idx ? { ...x, horario: e.target.value } : x),
                        }))}
                        className="campo-input"
                        style={{ maxWidth: 140 }}
                      />
                      <div style={{ display: 'grid', gridTemplateColumns: '70% 30%', gap: '6px' }}>
                        <input
                          value={p.rua || ''}
                          onChange={e => setForm(f => ({
                            ...f,
                            paradas_atendimento: f.paradas_atendimento.map((x, i) =>
                              i === idx ? { ...x, rua: e.target.value } : x),
                          }))}
                          placeholder="Rua / Logradouro"
                          className="campo-input"
                        />
                        <input
                          value={p.numero || ''}
                          onChange={e => setForm(f => ({
                            ...f,
                            paradas_atendimento: f.paradas_atendimento.map((x, i) =>
                              i === idx ? { ...x, numero: e.target.value } : x),
                          }))}
                          placeholder="Nº"
                          className="campo-input"
                        />
                      </div>
                      <input
                        value={p.bairro || ''}
                        onChange={e => setForm(f => ({
                          ...f,
                          paradas_atendimento: f.paradas_atendimento.map((x, i) =>
                            i === idx ? { ...x, bairro: e.target.value } : x),
                        }))}
                        placeholder="Bairro"
                        className="campo-input"
                      />
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                        <input
                          value={p.municipio || ''}
                          onChange={e => setForm(f => ({
                            ...f,
                            paradas_atendimento: f.paradas_atendimento.map((x, i) =>
                              i === idx ? { ...x, municipio: e.target.value } : x),
                          }))}
                          placeholder="Município"
                          className="campo-input"
                        />
                        <input
                          value={p.cep || ''}
                          onChange={e => setForm(f => ({
                            ...f,
                            paradas_atendimento: f.paradas_atendimento.map((x, i) =>
                              i === idx ? { ...x, cep: e.target.value } : x),
                          }))}
                          placeholder="CEP"
                          className="campo-input"
                        />
                      </div>
                      <input
                        value={p.referencia || ''}
                        onChange={e => setForm(f => ({
                          ...f,
                          paradas_atendimento: f.paradas_atendimento.map((x, i) =>
                            i === idx ? { ...x, referencia: e.target.value } : x),
                        }))}
                        placeholder="Ponto de referência (opcional)"
                        className="campo-input"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Enderecos ja usados por esse cliente (embarque/desembarque
                  de vezes anteriores) — toque preenche Origem se estiver
                  vazia, senao Destino. Evita redigitar pra quem tem cliente
                  recorrente (ex: "operacao escola", mesmo passageiro com
                  embarque/desembarque as vezes invertidos). */}
              {enderecosClienteForm.length > 0 && (
                <div className="mb-2 rounded-xl p-2.5" style={{ background: '#E6F1FB' }}>
                  <p className="text-[11px] font-semibold mb-1.5" style={{ color: '#0C447C' }}>
                    📍 Endereços deste cliente
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {enderecosClienteForm.map((end, i) => (
                      <div key={i} className="flex items-center gap-1.5">
                        <span className="text-[11px] flex-1 min-w-0 truncate" style={{ color: '#0C447C' }} title={end}>
                          {end}
                        </span>
                        <button type="button"
                          onClick={() => setForm(f => ({ ...f, origem: end }))}
                          className="px-2 py-1 rounded-lg text-[10px] font-semibold flex-shrink-0"
                          style={{ background: '#fff', color: '#0C447C', border: '1px solid #B9D6F2' }}>
                          ← Origem
                        </button>
                        <button type="button"
                          onClick={() => setForm(f => ({ ...f, destino: end }))}
                          className="px-2 py-1 rounded-lg text-[10px] font-semibold flex-shrink-0"
                          style={{ background: '#fff', color: '#0C447C', border: '1px solid #B9D6F2' }}>
                          Destino →
                        </button>
                      </div>
                    ))}
                  </div>
                  <p className="text-[10px] mt-1.5" style={{ color: '#4B7BAA' }}>
                    Toque em <strong>Origem</strong> ou <strong>Destino</strong> pra preencher sem digitar.
                    Endereços novos que você salvar entram nesta lista automaticamente.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <Campo label={ehServicoDispose(form.tipo_servico) ? 'Data de início *' : 'Data *'}>
                  <input type="date" value={form.data}
                    onChange={e => setForm(f => ({ ...f, data: e.target.value }))}
                    className="campo-input" />
                </Campo>
                <Campo label={ehServicoDispose(form.tipo_servico) ? 'Hora de início *' : 'Horário de saída *'}>
                  <SelectHorario value={form.horario}
                    onChange={v => setForm(f => ({ ...f, horario: v }))} />
                </Campo>
              </div>
            </div>

            {/* Diária e City Tour: término estimado (editável, opcional) + trajetos */}
            {ehServicoDispose(form.tipo_servico) && (
              <>
                <div className="rounded-xl p-4 flex flex-col gap-2" style={{ background: '#FFF7ED', border: '1px solid #FED7AA' }}>
                  <p className="text-xs font-semibold" style={{ color: '#9A3412' }}>
                    ⏰ Previsão de término <span className="font-normal text-gray-500">(opcional — pode preencher depois quando o serviço acabar)</span>
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Campo label="Data de término">
                      <input type="date" value={form.data_termino}
                        onChange={e => setForm(f => ({ ...f, data_termino: e.target.value }))}
                        min={form.data}
                        className="campo-input" />
                    </Campo>
                    <Campo label="Hora de término">
                      <SelectHorario value={form.horario_termino}
                        onChange={v => setForm(f => ({ ...f, horario_termino: v }))} />
                    </Campo>
                  </div>
                </div>

                <div className="rounded-xl p-4 flex flex-col gap-2" style={{ background: '#F0FDF4', border: '1px solid #BBF7D0' }}>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold" style={{ color: '#166534' }}>
                      🗺️ Trajetos percorridos
                    </p>
                    <button type="button"
                      onClick={() => setForm(f => ({ ...f, trajetos: [...f.trajetos, ''] }))}
                      className="text-xs font-semibold" style={{ color: '#166534' }}>
                      + Adicionar
                    </button>
                  </div>
                  <p className="text-xs text-gray-500">
                    Pode deixar vazio no cadastro. Adicione durante o serviço conforme os locais forem sendo visitados.
                  </p>
                  {form.trajetos.length === 0 && (
                    <p className="text-xs text-gray-400 italic">Nenhum trajeto registrado ainda.</p>
                  )}
                  {form.trajetos.map((t, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-gray-500 w-6">{idx + 1}.</span>
                      <input value={t}
                        onChange={e => setForm(f => ({ ...f, trajetos: f.trajetos.map((tt, i) => i === idx ? e.target.value : tt) }))}
                        placeholder="Ex: Fórmula 1, Salão do Automóvel, Restaurante Fasano..."
                        className="campo-input flex-1" />
                      <button type="button"
                        onClick={() => setForm(f => ({ ...f, trajetos: f.trajetos.filter((_, i) => i !== idx) }))}
                        className="text-xs font-semibold text-red-500 px-2">
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}

            {!corridaEditando && !ehServicoDispose(form.tipo_servico) && (
              <div className="flex items-center justify-between rounded-xl px-4 py-3"
                style={{ background: '#f9fafb', border: '1px solid #e5e7eb' }}>
                <div>
                  <p className="text-sm font-medium text-gray-700">Ida e volta?</p>
                  <p className="text-xs text-gray-400 mt-0.5">Cria dois agendamentos automaticamente</p>
                </div>
                <button
                  onClick={() => setForm(f => {
                    const ativando = !f.ida_volta
                    return {
                      ...f,
                      ida_volta: ativando,
                      horario_retorno: '',
                      origem_volta: ativando ? f.destino : '',
                      destino_volta: ativando ? f.origem : '',
                      data_retorno: ativando ? f.data : '',
                      preco_volta: ativando ? f.preco : '',
                      // Pré-preenche endereços da volta como inverso da ida
                      // (embarque volta = desembarque ida; desembarque volta = embarque ida)
                      rua_retorno_embarque:         ativando ? (f.rua_retorno_embarque         || f.rua_desembarque)         : '',
                      numero_retorno_embarque:      ativando ? (f.numero_retorno_embarque      || f.numero_desembarque)      : '',
                      bairro_retorno_embarque:      ativando ? (f.bairro_retorno_embarque      || f.bairro_desembarque)      : '',
                      municipio_retorno_embarque:   ativando ? (f.municipio_retorno_embarque   || f.municipio_desembarque)   : '',
                      cep_retorno_embarque:         ativando ? (f.cep_retorno_embarque         || f.cep_desembarque)         : '',
                      referencia_retorno_embarque:  ativando ? (f.referencia_retorno_embarque  || f.referencia_desembarque)  : '',
                      rua_retorno_desembarque:         ativando ? (f.rua_retorno_desembarque         || f.rua)         : '',
                      numero_retorno_desembarque:      ativando ? (f.numero_retorno_desembarque      || f.numero)      : '',
                      bairro_retorno_desembarque:      ativando ? (f.bairro_retorno_desembarque      || f.bairro)      : '',
                      municipio_retorno_desembarque:   ativando ? (f.municipio_retorno_desembarque   || f.municipio)   : '',
                      cep_retorno_desembarque:         ativando ? (f.cep_retorno_desembarque         || f.cep)         : '',
                      referencia_retorno_desembarque:  ativando ? (f.referencia_retorno_desembarque  || f.referencia)  : '',
                      passageiros_adicionais: f.passageiros_adicionais.map(p => ({
                        ...p,
                        rua_retorno_embarque:         ativando ? (p.rua_retorno_embarque         || p.rua_desembarque)         : '',
                        numero_retorno_embarque:      ativando ? (p.numero_retorno_embarque      || p.numero_desembarque)      : '',
                        bairro_retorno_embarque:      ativando ? (p.bairro_retorno_embarque      || p.bairro_desembarque)      : '',
                        municipio_retorno_embarque:   ativando ? (p.municipio_retorno_embarque   || p.municipio_desembarque)   : '',
                        cep_retorno_embarque:         ativando ? (p.cep_retorno_embarque         || p.cep_desembarque)         : '',
                        referencia_retorno_embarque:  ativando ? (p.referencia_retorno_embarque  || p.referencia_desembarque)  : '',
                        rua_retorno_desembarque:         ativando ? (p.rua_retorno_desembarque         || p.rua)         : '',
                        numero_retorno_desembarque:      ativando ? (p.numero_retorno_desembarque      || p.numero)      : '',
                        bairro_retorno_desembarque:      ativando ? (p.bairro_retorno_desembarque      || p.bairro)      : '',
                        municipio_retorno_desembarque:   ativando ? (p.municipio_retorno_desembarque   || p.municipio)   : '',
                        cep_retorno_desembarque:         ativando ? (p.cep_retorno_desembarque         || p.cep)         : '',
                        referencia_retorno_desembarque:  ativando ? (p.referencia_retorno_desembarque  || p.referencia)  : '',
                      })),
                    }
                  })}
                  className="relative w-11 h-6 rounded-full transition-colors flex-shrink-0"
                  style={{ background: form.ida_volta ? '#1D9E75' : '#e5e7eb' }}>
                  <div className="absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all"
                    style={{ left: form.ida_volta ? '22px' : '2px' }} />
                </button>
              </div>
            )}

            {/* Bloco Volta — aparece sempre que a corrida tem ida+volta:
                1. Criando nova corrida com ida-volta marcada
                2. Editando corrida do link publico (retorno_data na mesma linha)
                3. Editando PAR (duas linhas em corridas_empresa)
                Pra o caso 3, salvar() propaga origem_volta/destino_volta/
                data_retorno/horario_retorno pra linha da volta (vide a logica
                em "if (voltaIdEditando)" dentro de salvar). Fix 2026-12-21:
                antes o bloco escondia em modo edicao de par — o Julimar nao
                conseguia alterar data/horario da volta pela tela. */}
            {form.ida_volta && (
              <div className="rounded-xl px-3 py-3" style={{ background: '#EEEDFE' }}>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold" style={{ color: '#3C3489' }}>🔁 Volta</p>
                  <button
                    onClick={() => setForm(f => ({
                      ...f,
                      origem_volta: f.destino,
                      destino_volta: f.origem,
                    }))}
                    type="button"
                    className="text-xs px-2 py-1 rounded-lg"
                    style={{ border: '1px solid #AFA9EC', color: '#3C3489' }}>
                    ↺ Inverter ida
                  </button>
                </div>

                <Campo label="Origem do retorno *">
                  <input value={form.origem_volta}
                    onChange={e => setForm(f => ({ ...f, origem_volta: e.target.value }))}
                    placeholder="Ex: Hotel Tropical" className="campo-input" />
                </Campo>

                <Campo label="Destino do retorno *">
                  <input value={form.destino_volta}
                    onChange={e => setForm(f => ({ ...f, destino_volta: e.target.value }))}
                    placeholder="Ex: Aeroporto Internacional" className="campo-input" />
                </Campo>

                <div className="grid grid-cols-2 gap-2">
                  <Campo label="Data de retorno *">
                    <input type="date" value={form.data_retorno}
                      onChange={e => setForm(f => ({ ...f, data_retorno: e.target.value }))}
                      className="campo-input" />
                  </Campo>
                  <Campo label="Horário de retorno *">
                    <SelectHorario value={form.horario_retorno}
                      onChange={v => setForm(f => ({ ...f, horario_retorno: v }))} />
                  </Campo>
                </div>
              </div>
            )}

            {/* Cliente cadastrado (opcional). Se selecionar, autopreencue nome/tel/email
                pra evitar redigitacao. Continua editavel — gestor pode ajustar. */}
            {clientesOpcoes.length > 0 && (
              <Campo label="Cliente cadastrado (opcional)">
                <select value={form.cliente_id}
                  onChange={e => {
                    const id = e.target.value
                    const c = clientesOpcoes.find(x => x.id === id)
                    setForm(f => ({
                      ...f,
                      cliente_id: id,
                      // PJ: nao autopreenche o solicitante. A empresa contratante
                      // e uma, quem ligou pedindo a corrida pode variar a cada
                      // atendimento (ex: Maria do RH hoje, Joao amanha). Deixa
                      // vazio pra o gestor digitar. Pedido de cliente da Alternativa,
                      // 2026-11-26. PF: continua autopreenchendo — a propria pessoa
                      // e quem solicita.
                      cliente_nome: c
                        ? (c.tipo === 'pj' ? '' : c.label)
                        : f.cliente_nome,
                      cliente_telefone: c?.telefone ? c.telefone : f.cliente_telefone,
                      email_solicitante: c?.email ? c.email : f.email_solicitante,
                    }))
                    // Passa o cadastro junto — o endereco dele vira sugestao
                    // mesmo no primeiro atendimento, antes de haver historico.
                    if (c) carregarEnderecosCliente(c.telefone || '', c.raw)
                    else setEnderecosClienteForm([])
                  }}
                  className="campo-input">
                  <option value="">— Cliente avulso (digitar manualmente) —</option>
                  {(() => {
                    const renderOpt = (c: { id: string; tipo: 'pj'|'pf'; label: string; favorito: boolean }) => (
                      <option key={c.id} value={c.id}>
                        {c.tipo === 'pj' ? '🏢' : '👤'} {c.label}
                      </option>
                    )
                    const { favoritos, demais, temFavorito } = agruparFavoritos(clientesOpcoes, c => c.label)
                    return temFavorito ? (
                      <>
                        <optgroup label="⭐ Favoritos">{favoritos.map(renderOpt)}</optgroup>
                        <optgroup label="Todos">{demais.map(renderOpt)}</optgroup>
                      </>
                    ) : demais.map(renderOpt)
                  })()}
                </select>
                <p className="text-[10px] text-gray-400 mt-1">
                  Cadastre novos clientes em <a href="/empresa/clientes" className="underline" style={{ color: '#0F6E56' }}>Clientes</a>.
                </p>
              </Campo>
            )}

            <Campo label={tipoOperacao === 'rota_fixa' ? 'Nome do solicitante *' : 'Nome do solicitante (responsável) *'}>
              {/* Autocomplete nativo (datalist) sobre os clientes ja cadastrados —
                  digitar 2-3 letras ja sugere. Se o nome digitado bater exatamente
                  com um cliente da lista, autopreenche telefone/email/cliente_id
                  igual ao dropdown "Cliente cadastrado" acima, sem precisar abrir
                  outro campo. Pedido do Rogerio 2026-07-29: reduzir redigitacao
                  pra quem tem trabalho recorrente com os mesmos clientes. */}
              <input value={form.cliente_nome}
                onChange={e => {
                  const nome = e.target.value
                  const match = clientesOpcoes.find(c => c.label === nome)
                  setForm(f => {
                    const next = {
                      ...f,
                      cliente_nome: nome,
                      // NUNCA desvincula o cliente cadastrado por causa do que
                      // foi digitado aqui. Sao coisas diferentes: em cima e a
                      // EMPRESA que contrata (quem paga/recebe a nota), aqui e
                      // a PESSOA que solicitou — podem divergir de proposito
                      // (ex: empresa "Thirteen Executive", solicitante "Maria
                      // do RH"). Antes, editar uma letra do nome jogava o
                      // seletor de cima pra "Cliente avulso" e o vinculo se
                      // perdia sem o gestor perceber (Julimar, 2026-08-05).
                      // So o proprio seletor desvincula.
                      cliente_id: match ? match.id : f.cliente_id,
                      cliente_telefone: match?.telefone ? match.telefone : f.cliente_telefone,
                      email_solicitante: match?.email ? match.email : f.email_solicitante,
                    }
                    // Autopreenche endereco de embarque do cliente cadastrado —
                    // so quando o campo ainda esta vazio, pra nao sobrescrever
                    // edicao manual do gestor num atendimento pontual diferente.
                    const raw = match?.raw
                    if (raw && !f.rua && (raw.endereco_rua || raw.endereco_bairro)) {
                      next.rua = raw.endereco_rua || ''
                      next.numero = raw.endereco_numero || ''
                      next.bairro = raw.endereco_bairro || ''
                      next.municipio = raw.endereco_cidade || ''
                      next.cep = raw.endereco_cep || ''
                    }
                    return next
                  })
                  if (match) carregarEnderecosCliente(match.telefone || '', match.raw)
                }}
                list="lista-clientes-solicitante"
                placeholder={(() => {
                  // Quando tem PJ selecionada, o solicitante e a pessoa que
                  // ligou pedindo; placeholder aproxima a expectativa.
                  const cliSel = form.cliente_id ? clientesOpcoes.find(x => x.id === form.cliente_id) : null
                  return cliSel?.tipo === 'pj'
                    ? 'Quem solicitou essa corrida (ex: Maria do RH)'
                    : 'Nome completo'
                })()}
                className="campo-input" />
              {clientesOpcoes.length > 0 && (
                <datalist id="lista-clientes-solicitante">
                  {clientesOpcoes.map(c => <option key={c.id} value={c.label} />)}
                </datalist>
              )}
            </Campo>

            <Campo label="Telefone do solicitante">
              <input value={form.cliente_telefone}
                onChange={e => setForm(f => ({ ...f, cliente_telefone: e.target.value }))}
                onBlur={e => {
                  // Mantem o endereco do cadastro na lista se ja houver
                  // cliente selecionado — senao trocar o telefone apagaria
                  // a sugestao que veio do cadastro dele.
                  const cli = form.cliente_id ? clientesOpcoes.find(x => x.id === form.cliente_id) : null
                  carregarEnderecosCliente(e.target.value, cli?.raw)
                }}
                placeholder="(11) 99999-9999 ou +1 555 123 4567" className="campo-input" />
              <p className="text-[10px] text-gray-400 mt-1">Aceita número internacional. Para fora do Brasil, comece com + e o código do país (ex: +1, +351).</p>
            </Campo>

            <Campo label="E-mail do solicitante">
              <input value={form.email_solicitante}
                onChange={e => setForm(f => ({ ...f, email_solicitante: e.target.value }))}
                placeholder="email@exemplo.com" type="email" className="campo-input" />
            </Campo>

            {/* Passageiro 1 (só transfer) — quem efetivamente viaja, ficha própria e obrigatória */}
            {tipoOperacao !== 'rota_fixa' && (
              <div className="rounded-2xl p-4 border-2 flex flex-col gap-3" style={{ borderColor: '#9FE1CB', background: '#fff' }}>
                {(formDeCarga || form.carga_descricao) && (
                  <Campo label="📦 O que vai ser levado">
                    <textarea value={form.carga_descricao} rows={2} maxLength={500}
                      onChange={e => setForm(f => ({ ...f, carga_descricao: e.target.value }))}
                      placeholder="Ex: som, instrumentos e malas" className="campo-input" />
                  </Campo>
                )}
                {formDeCarga && semPassageiroNoForm && (
                  <button type="button" onClick={() => setForm(f => ({ ...f, com_passageiro: true }))}
                    className="text-sm font-semibold text-left py-1" style={{ color: '#0F6E56' }}>
                    + Também vai passageiro
                  </button>
                )}
                {!(formDeCarga && semPassageiroNoForm) && <>
                <p className="text-sm font-semibold text-gray-700">🧍 Dados do Passageiro 1</p>
                <Campo label="Nome completo *">
                  <input value={form.passageiro1_nome}
                    onChange={e => setForm(f => ({ ...f, passageiro1_nome: e.target.value }))}
                    placeholder="Nome completo" className="campo-input" />
                </Campo>
                <Campo label="Telefone">
                  <input value={form.passageiro1_telefone}
                    onChange={e => setForm(f => ({ ...f, passageiro1_telefone: e.target.value }))}
                    placeholder="(XX) XXXXX-XXXX" type="tel" className="campo-input" />
                </Campo>
                <Campo label="Número do voo">
                  <input value={form.numero_voo}
                    onChange={e => setForm(f => ({ ...f, numero_voo: e.target.value }))}
                    placeholder="Ex: G3 1234 (opcional)" className="campo-input" />
                </Campo>
                </>}

                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mt-1">📍 Endereço de embarque <span className="normal-case font-normal">(opcional)</span></p>
                <div style={{ display: 'grid', gridTemplateColumns: '70% 30%', gap: '8px' }}>
                  <Campo label="Rua / Logradouro">
                    <input value={form.rua} onChange={e => setForm(f => ({ ...f, rua: e.target.value }))}
                      placeholder="Ex: Rua das Flores" className="campo-input" />
                  </Campo>
                  <Campo label="Número">
                    <input value={form.numero} onChange={e => setForm(f => ({ ...f, numero: e.target.value }))}
                      placeholder="123" className="campo-input" />
                  </Campo>
                </div>
                <Campo label="Bairro">
                  <input value={form.bairro} onChange={e => setForm(f => ({ ...f, bairro: e.target.value }))}
                    placeholder="Ex: Centro" className="campo-input" />
                </Campo>
                <div className="grid grid-cols-2 gap-2">
                  <Campo label="Município">
                    <input value={form.municipio} onChange={e => setForm(f => ({ ...f, municipio: e.target.value }))}
                      placeholder="Ex: São Paulo" className="campo-input" />
                  </Campo>
                  <Campo label="CEP">
                    <input value={form.cep} onChange={e => setForm(f => ({ ...f, cep: e.target.value }))}
                      placeholder="00000-000" className="campo-input" />
                  </Campo>
                </div>
                <Campo label="Ponto de referência">
                  <input value={form.referencia} onChange={e => setForm(f => ({ ...f, referencia: e.target.value }))}
                    placeholder="Ex: Próximo ao mercado Boa Ideia" className="campo-input" />
                </Campo>
                <Campo label="Complemento">
                  <input value={form.complemento} onChange={e => setForm(f => ({ ...f, complemento: e.target.value }))}
                    placeholder="Ex: Bloco B, apto 302" className="campo-input" />
                </Campo>

                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mt-1">🏁 Endereço de desembarque <span className="normal-case font-normal">(opcional)</span></p>
                <div style={{ display: 'grid', gridTemplateColumns: '70% 30%', gap: '8px' }}>
                  <Campo label="Rua / Logradouro">
                    <input value={form.rua_desembarque} onChange={e => setForm(f => ({ ...f, rua_desembarque: e.target.value }))}
                      placeholder="Ex: Rua das Palmeiras" className="campo-input" />
                  </Campo>
                  <Campo label="Número">
                    <input value={form.numero_desembarque} onChange={e => setForm(f => ({ ...f, numero_desembarque: e.target.value }))}
                      placeholder="456" className="campo-input" />
                  </Campo>
                </div>
                <Campo label="Bairro">
                  <input value={form.bairro_desembarque} onChange={e => setForm(f => ({ ...f, bairro_desembarque: e.target.value }))}
                    placeholder="Ex: Vila Nova" className="campo-input" />
                </Campo>
                <div className="grid grid-cols-2 gap-2">
                  <Campo label="Município">
                    <input value={form.municipio_desembarque} onChange={e => setForm(f => ({ ...f, municipio_desembarque: e.target.value }))}
                      placeholder="Ex: São Paulo" className="campo-input" />
                  </Campo>
                  <Campo label="CEP">
                    <input value={form.cep_desembarque} onChange={e => setForm(f => ({ ...f, cep_desembarque: e.target.value }))}
                      placeholder="00000-000" className="campo-input" />
                  </Campo>
                </div>
                <Campo label="Ponto de referência">
                  <input value={form.referencia_desembarque} onChange={e => setForm(f => ({ ...f, referencia_desembarque: e.target.value }))}
                    placeholder="Ex: Em frente à padaria" className="campo-input" />
                </Campo>
                <Campo label="Complemento">
                  <input value={form.complemento_desembarque} onChange={e => setForm(f => ({ ...f, complemento_desembarque: e.target.value }))}
                    placeholder="Ex: Bloco B, apto 302" className="campo-input" />
                </Campo>

                {/* Endereços da volta (só se ida_volta ativo) */}
                {form.ida_volta && (
                  <>
                    <p className="text-xs font-semibold uppercase tracking-wide mt-2" style={{ color: '#3C3489' }}>🔁 Endereço de embarque (volta) <span className="normal-case font-normal text-gray-400">— pré-preenchido, edite se necessário</span></p>
                    <div style={{ display: 'grid', gridTemplateColumns: '70% 30%', gap: '8px' }}>
                      <Campo label="Rua / Logradouro">
                        <input value={form.rua_retorno_embarque} onChange={e => setForm(f => ({ ...f, rua_retorno_embarque: e.target.value }))}
                          placeholder="Ex: Rua das Palmeiras" className="campo-input" />
                      </Campo>
                      <Campo label="Número">
                        <input value={form.numero_retorno_embarque} onChange={e => setForm(f => ({ ...f, numero_retorno_embarque: e.target.value }))}
                          placeholder="456" className="campo-input" />
                      </Campo>
                    </div>
                    <Campo label="Bairro">
                      <input value={form.bairro_retorno_embarque} onChange={e => setForm(f => ({ ...f, bairro_retorno_embarque: e.target.value }))}
                        placeholder="Ex: Vila Nova" className="campo-input" />
                    </Campo>
                    <div className="grid grid-cols-2 gap-2">
                      <Campo label="Município">
                        <input value={form.municipio_retorno_embarque} onChange={e => setForm(f => ({ ...f, municipio_retorno_embarque: e.target.value }))}
                          placeholder="Ex: São Paulo" className="campo-input" />
                      </Campo>
                      <Campo label="CEP">
                        <input value={form.cep_retorno_embarque} onChange={e => setForm(f => ({ ...f, cep_retorno_embarque: e.target.value }))}
                          placeholder="00000-000" className="campo-input" />
                      </Campo>
                    </div>
                    <Campo label="Ponto de referência">
                      <input value={form.referencia_retorno_embarque} onChange={e => setForm(f => ({ ...f, referencia_retorno_embarque: e.target.value }))}
                        placeholder="Ex: Em frente à padaria" className="campo-input" />
                    </Campo>
                    <Campo label="Complemento">
                      <input value={form.complemento_retorno_embarque} onChange={e => setForm(f => ({ ...f, complemento_retorno_embarque: e.target.value }))}
                        placeholder="Ex: Bloco B, apto 302" className="campo-input" />
                    </Campo>

                    <p className="text-xs font-semibold uppercase tracking-wide mt-2" style={{ color: '#3C3489' }}>🏁 Endereço de desembarque (volta) <span className="normal-case font-normal text-gray-400">— pré-preenchido, edite se necessário</span></p>
                    <div style={{ display: 'grid', gridTemplateColumns: '70% 30%', gap: '8px' }}>
                      <Campo label="Rua / Logradouro">
                        <input value={form.rua_retorno_desembarque} onChange={e => setForm(f => ({ ...f, rua_retorno_desembarque: e.target.value }))}
                          placeholder="Ex: Rua das Flores" className="campo-input" />
                      </Campo>
                      <Campo label="Número">
                        <input value={form.numero_retorno_desembarque} onChange={e => setForm(f => ({ ...f, numero_retorno_desembarque: e.target.value }))}
                          placeholder="123" className="campo-input" />
                      </Campo>
                    </div>
                    <Campo label="Bairro">
                      <input value={form.bairro_retorno_desembarque} onChange={e => setForm(f => ({ ...f, bairro_retorno_desembarque: e.target.value }))}
                        placeholder="Ex: Centro" className="campo-input" />
                    </Campo>
                    <div className="grid grid-cols-2 gap-2">
                      <Campo label="Município">
                        <input value={form.municipio_retorno_desembarque} onChange={e => setForm(f => ({ ...f, municipio_retorno_desembarque: e.target.value }))}
                          placeholder="Ex: São Paulo" className="campo-input" />
                      </Campo>
                      <Campo label="CEP">
                        <input value={form.cep_retorno_desembarque} onChange={e => setForm(f => ({ ...f, cep_retorno_desembarque: e.target.value }))}
                          placeholder="00000-000" className="campo-input" />
                      </Campo>
                    </div>
                    <Campo label="Ponto de referência">
                      <input value={form.referencia_retorno_desembarque} onChange={e => setForm(f => ({ ...f, referencia_retorno_desembarque: e.target.value }))}
                        placeholder="Ex: Próximo ao mercado Boa Ideia" className="campo-input" />
                    </Campo>
                    <Campo label="Complemento">
                      <input value={form.complemento_retorno_desembarque} onChange={e => setForm(f => ({ ...f, complemento_retorno_desembarque: e.target.value }))}
                        placeholder="Ex: Bloco B, apto 302" className="campo-input" />
                    </Campo>
                  </>
                )}
              </div>
            )}

            {/* Mais passageiros (só transfer) — repetível */}
            {tipoOperacao !== 'rota_fixa' && !(formDeCarga && semPassageiroNoForm) && (
              <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-3">
                <div className="flex items-center justify-between w-full">
                  <span className="text-sm font-semibold text-gray-700">👥 Mais passageiros</span>
                  <button type="button"
                    onClick={() => setForm(f => ({ ...f, passageiros_adicionais: [...f.passageiros_adicionais, { ...PASSAGEIRO_EXTRA_CORRIDA_VAZIO }] }))}
                    className="text-sm font-semibold" style={{ color: '#0F6E56' }}>
                    + Adicionar passageiro
                  </button>
                </div>
                {form.passageiros_adicionais.map((p, idx) => (
                  <div key={idx} className="rounded-xl border border-gray-100 p-3 flex flex-col gap-2" style={{ background: '#f9f9f7' }}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Passageiro {idx + 2}</span>
                      <button type="button"
                        onClick={() => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.filter((_, i) => i !== idx) }))}
                        className="text-xs font-semibold text-red-500">
                        − Remover
                      </button>
                    </div>
                    <Campo label="Nome completo">
                      <input value={p.nome}
                        onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, nome: e.target.value } : pp) }))}
                        placeholder="Nome completo" className="campo-input" />
                    </Campo>
                    <Campo label="Telefone">
                      <input value={p.telefone}
                        onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, telefone: e.target.value } : pp) }))}
                        placeholder="(XX) XXXXX-XXXX" type="tel" className="campo-input" />
                    </Campo>
                    <Campo label="Número do voo">
                      <input value={p.numero_voo}
                        onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, numero_voo: e.target.value } : pp) }))}
                        placeholder="Ex: G3 1234 (opcional)" className="campo-input" />
                    </Campo>
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mt-1">📍 Endereço de embarque</p>
                    <div style={{ display: 'grid', gridTemplateColumns: '70% 30%', gap: '8px' }}>
                      <Campo label="Rua / Logradouro">
                        <input value={p.rua}
                          onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, rua: e.target.value } : pp) }))}
                          placeholder="Ex: Rua das Flores" className="campo-input" />
                      </Campo>
                      <Campo label="Número">
                        <input value={p.numero}
                          onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, numero: e.target.value } : pp) }))}
                          placeholder="123" className="campo-input" />
                      </Campo>
                    </div>
                    <Campo label="Bairro">
                      <input value={p.bairro}
                        onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, bairro: e.target.value } : pp) }))}
                        placeholder="Ex: Centro" className="campo-input" />
                    </Campo>
                    <div className="grid grid-cols-2 gap-2">
                      <Campo label="Município">
                        <input value={p.municipio}
                          onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, municipio: e.target.value } : pp) }))}
                          placeholder="Ex: São Paulo" className="campo-input" />
                      </Campo>
                      <Campo label="CEP">
                        <input value={p.cep}
                          onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, cep: e.target.value } : pp) }))}
                          placeholder="00000-000" className="campo-input" />
                      </Campo>
                    </div>
                    <Campo label="Ponto de referência">
                      <input value={p.referencia}
                        onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, referencia: e.target.value } : pp) }))}
                        placeholder="Ex: Próximo ao mercado Boa Ideia" className="campo-input" />
                    </Campo>
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mt-1">🏁 Endereço de desembarque</p>
                    <div style={{ display: 'grid', gridTemplateColumns: '70% 30%', gap: '8px' }}>
                      <Campo label="Rua / Logradouro">
                        <input value={p.rua_desembarque}
                          onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, rua_desembarque: e.target.value } : pp) }))}
                          placeholder="Ex: Rua das Palmeiras" className="campo-input" />
                      </Campo>
                      <Campo label="Número">
                        <input value={p.numero_desembarque}
                          onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, numero_desembarque: e.target.value } : pp) }))}
                          placeholder="456" className="campo-input" />
                      </Campo>
                    </div>
                    <Campo label="Bairro">
                      <input value={p.bairro_desembarque}
                        onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, bairro_desembarque: e.target.value } : pp) }))}
                        placeholder="Ex: Vila Nova" className="campo-input" />
                    </Campo>
                    <div className="grid grid-cols-2 gap-2">
                      <Campo label="Município">
                        <input value={p.municipio_desembarque}
                          onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, municipio_desembarque: e.target.value } : pp) }))}
                          placeholder="Ex: São Paulo" className="campo-input" />
                      </Campo>
                      <Campo label="CEP">
                        <input value={p.cep_desembarque}
                          onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, cep_desembarque: e.target.value } : pp) }))}
                          placeholder="00000-000" className="campo-input" />
                      </Campo>
                    </div>
                    <Campo label="Ponto de referência">
                      <input value={p.referencia_desembarque}
                        onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, referencia_desembarque: e.target.value } : pp) }))}
                        placeholder="Ex: Em frente à padaria" className="campo-input" />
                    </Campo>

                    {/* Endereços da volta deste passageiro (só se ida_volta ativo) */}
                    {form.ida_volta && (
                      <>
                        <p className="text-xs font-semibold uppercase tracking-wide mt-2" style={{ color: '#3C3489' }}>🔁 Embarque (volta) <span className="normal-case font-normal text-gray-400">— pré-preenchido, edite se necessário</span></p>
                        <div style={{ display: 'grid', gridTemplateColumns: '70% 30%', gap: '8px' }}>
                          <Campo label="Rua / Logradouro">
                            <input value={p.rua_retorno_embarque}
                              onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, rua_retorno_embarque: e.target.value } : pp) }))}
                              placeholder="Ex: Rua das Palmeiras" className="campo-input" />
                          </Campo>
                          <Campo label="Número">
                            <input value={p.numero_retorno_embarque}
                              onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, numero_retorno_embarque: e.target.value } : pp) }))}
                              placeholder="456" className="campo-input" />
                          </Campo>
                        </div>
                        <Campo label="Bairro">
                          <input value={p.bairro_retorno_embarque}
                            onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, bairro_retorno_embarque: e.target.value } : pp) }))}
                            placeholder="Ex: Vila Nova" className="campo-input" />
                        </Campo>
                        <div className="grid grid-cols-2 gap-2">
                          <Campo label="Município">
                            <input value={p.municipio_retorno_embarque}
                              onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, municipio_retorno_embarque: e.target.value } : pp) }))}
                              placeholder="Ex: São Paulo" className="campo-input" />
                          </Campo>
                          <Campo label="CEP">
                            <input value={p.cep_retorno_embarque}
                              onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, cep_retorno_embarque: e.target.value } : pp) }))}
                              placeholder="00000-000" className="campo-input" />
                          </Campo>
                        </div>
                        <Campo label="Ponto de referência">
                          <input value={p.referencia_retorno_embarque}
                            onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, referencia_retorno_embarque: e.target.value } : pp) }))}
                            placeholder="Ex: Em frente à padaria" className="campo-input" />
                        </Campo>

                        <p className="text-xs font-semibold uppercase tracking-wide mt-2" style={{ color: '#3C3489' }}>🏁 Desembarque (volta) <span className="normal-case font-normal text-gray-400">— pré-preenchido, edite se necessário</span></p>
                        <div style={{ display: 'grid', gridTemplateColumns: '70% 30%', gap: '8px' }}>
                          <Campo label="Rua / Logradouro">
                            <input value={p.rua_retorno_desembarque}
                              onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, rua_retorno_desembarque: e.target.value } : pp) }))}
                              placeholder="Ex: Rua das Flores" className="campo-input" />
                          </Campo>
                          <Campo label="Número">
                            <input value={p.numero_retorno_desembarque}
                              onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, numero_retorno_desembarque: e.target.value } : pp) }))}
                              placeholder="123" className="campo-input" />
                          </Campo>
                        </div>
                        <Campo label="Bairro">
                          <input value={p.bairro_retorno_desembarque}
                            onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, bairro_retorno_desembarque: e.target.value } : pp) }))}
                            placeholder="Ex: Centro" className="campo-input" />
                        </Campo>
                        <div className="grid grid-cols-2 gap-2">
                          <Campo label="Município">
                            <input value={p.municipio_retorno_desembarque}
                              onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, municipio_retorno_desembarque: e.target.value } : pp) }))}
                              placeholder="Ex: São Paulo" className="campo-input" />
                          </Campo>
                          <Campo label="CEP">
                            <input value={p.cep_retorno_desembarque}
                              onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, cep_retorno_desembarque: e.target.value } : pp) }))}
                              placeholder="00000-000" className="campo-input" />
                          </Campo>
                        </div>
                        <Campo label="Ponto de referência">
                          <input value={p.referencia_retorno_desembarque}
                            onChange={e => setForm(f => ({ ...f, passageiros_adicionais: f.passageiros_adicionais.map((pp, i) => i === idx ? { ...pp, referencia_retorno_desembarque: e.target.value } : pp) }))}
                            placeholder="Ex: Próximo ao mercado Boa Ideia" className="campo-input" />
                        </Campo>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* KM inicial/final — só transfer, diária e city tour.
                Se é par ida-volta (voltaIdEditando setado), divide em DOIS
                blocos: KM da ida (azul) e KM da volta (roxo). Cada ponta
                grava em sua própria linha em corridas_empresa. Julimar
                pediu isso quando ida e volta são em dias distintos. */}
            {(ehTransferOuViagem(form.tipo_servico) || ehServicoDispose(form.tipo_servico)) && (
              <>
                {(() => {
                  const kmI = lerNumero(form.km_inicial)
                  const kmF = lerNumero(form.km_final)
                  const total = !isNaN(kmI) && !isNaN(kmF) && kmF >= kmI ? (kmF - kmI) : null
                  const invalido = !isNaN(kmI) && !isNaN(kmF) && kmF < kmI
                  const ehPar = !!voltaIdEditando
                  return (
                    <div className="rounded-xl p-4 flex flex-col gap-2" style={{ background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
                      <p className="text-xs font-semibold" style={{ color: '#1D4ED8' }}>
                        🛞 Quilometragem {ehPar ? 'da IDA' : ''} <span className="font-normal text-gray-500">(opcional — motorista preenche antes e depois do serviço)</span>
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <Campo label="KM inicial">
                          <input type="number" step="0.1" min={0}
                            value={form.km_inicial}
                            onChange={e => setForm(f => ({ ...f, km_inicial: e.target.value }))}
                            placeholder="Ex: 45230.5"
                            className="campo-input" />
                        </Campo>
                        <Campo label="KM final">
                          <input type="number" step="0.1" min={0}
                            value={form.km_final}
                            onChange={e => setForm(f => ({ ...f, km_final: e.target.value }))}
                            placeholder="Ex: 45312.8"
                            className="campo-input" />
                        </Campo>
                      </div>
                      {total !== null && (
                        <div className="rounded-lg px-3 py-2 flex items-center justify-between" style={{ background: '#DBEAFE' }}>
                          <span className="text-xs font-medium" style={{ color: '#1E3A8A' }}>Total percorrido {ehPar ? 'na ida' : ''}</span>
                          <span className="text-sm font-bold" style={{ color: '#1D4ED8' }}>{total.toFixed(1).replace('.', ',')} km</span>
                        </div>
                      )}
                      {invalido && (
                        <p className="text-xs" style={{ color: '#DC2626' }}>⚠️ KM final não pode ser menor que KM inicial.</p>
                      )}
                    </div>
                  )
                })()}

                {/* Bloco KM da VOLTA — só aparece quando editando um par
                    ida-volta (2 linhas separadas). Link público ida-volta
                    (uma só linha) NÃO tem voltaIdEditando, então não mostra. */}
                {voltaIdEditando && (() => {
                  const kmI = lerNumero(form.km_inicial_volta)
                  const kmF = lerNumero(form.km_final_volta)
                  const total = !isNaN(kmI) && !isNaN(kmF) && kmF >= kmI ? (kmF - kmI) : null
                  const invalido = !isNaN(kmI) && !isNaN(kmF) && kmF < kmI
                  return (
                    <div className="rounded-xl p-4 flex flex-col gap-2" style={{ background: '#EEEDFE', border: '1px solid #AFA9EC' }}>
                      <p className="text-xs font-semibold" style={{ color: '#3C3489' }}>
                        🔁 Quilometragem da VOLTA <span className="font-normal text-gray-500">(opcional)</span>
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <Campo label="KM inicial da volta">
                          <input type="number" step="0.1" min={0}
                            value={form.km_inicial_volta}
                            onChange={e => setForm(f => ({ ...f, km_inicial_volta: e.target.value }))}
                            placeholder="Ex: 45320.0"
                            className="campo-input" />
                        </Campo>
                        <Campo label="KM final da volta">
                          <input type="number" step="0.1" min={0}
                            value={form.km_final_volta}
                            onChange={e => setForm(f => ({ ...f, km_final_volta: e.target.value }))}
                            placeholder="Ex: 45402.5"
                            className="campo-input" />
                        </Campo>
                      </div>
                      {total !== null && (
                        <div className="rounded-lg px-3 py-2 flex items-center justify-between" style={{ background: '#DDD6FE' }}>
                          <span className="text-xs font-medium" style={{ color: '#3C3489' }}>Total percorrido na volta</span>
                          <span className="text-sm font-bold" style={{ color: '#3C3489' }}>{total.toFixed(1).replace('.', ',')} km</span>
                        </div>
                      )}
                      {invalido && (
                        <p className="text-xs" style={{ color: '#DC2626' }}>⚠️ KM final da volta não pode ser menor que o inicial.</p>
                      )}
                    </div>
                  )
                })()}
              </>
            )}

            {/* Ordem pedida pelo Júnior (2026-12-24): valor de cada viagem, total,
                quanto já pagou e quanto falta receber. */}
            {/* Se é PAR ida-e-volta (criando OU editando), mostra os dois valores
                separados + total. Antes, na edição só aparecia 'Preço' com o
                valor da ida — o gestor não via a volta e ficava com a
                impressão de que o valor 'subia' após salvar (na verdade o
                card da lista mostra a soma ida+volta). */}
            {valorUnico ? (
              <Campo label="Valor da viagem, ida e volta (R$) *">
                <CampoValor value={form.preco} onChange={v => setForm(f => ({ ...f, preco: v }))} />
              </Campo>
            ) : parNoForm ? (() => {
              const vI = lerValor(form.preco)
              const vV = lerValor(form.preco_volta)
              const total = !isNaN(vI) && !isNaN(vV) ? vI + vV : null
              return (
                <div className="flex flex-col gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Campo label="Valor ida (R$) *">
                      <CampoValor value={form.preco}
                        onChange={novoPreco => setForm(f => {
                          // Se preco_volta está vazio OU espelhando o preço atual
                          // (nunca foi editado independentemente pelo gestor),
                          // acompanha o novo valor. Evita bug: gestor digita 160,
                          // ativa ida-volta (volta copia 160), muda ida pra 320,
                          // volta ficaria congelada em 160 e total no card = 480.
                          const espelhando = f.preco_volta === f.preco || f.preco_volta === ''
                          return {
                            ...f,
                            preco: novoPreco,
                            preco_volta: (f.ida_volta && espelhando) ? novoPreco : f.preco_volta,
                          }
                        })} />
                    </Campo>
                    <Campo label="Valor volta (R$)">
                      <CampoValor value={form.preco_volta} onChange={v => setForm(f => ({ ...f, preco_volta: v }))} />
                    </Campo>
                  </div>
                  {total !== null && (
                    <div className="rounded-xl px-3 py-2 flex items-center justify-between" style={{ background: '#E1F5EE' }}>
                      <span className="text-xs font-medium" style={{ color: '#085041' }}>Valor total (ida + volta)</span>
                      <span className="text-sm font-bold" style={{ color: '#0F6E56' }}>{reais(total)}</span>
                    </div>
                  )}
                </div>
              )
            })() : (
              <Campo label="Preço (R$) *">
                <CampoValor value={form.preco} onChange={v => setForm(f => ({ ...f, preco: v }))} />
              </Campo>
            )}

            {/* Só para quem preencheu o valor por km em Configurações. Serviço por
                tempo (diária, disposição) não tem preço por distância. */}
            {Number(empresaFiscal?.valor_por_km) > 0 && !ehPorTempo(form.tipo_servico) && (
              <CalculoPorKm
                key={`${parNoForm}${valorUnico}${form.ida_volta}`}
                valorPorKm={Number(empresaFiscal.valor_por_km)}
                minimo={Number(empresaFiscal.valor_minimo_corrida) || null}
                ida={{ origem: form.origem, destino: form.destino, paradas: aceitaParadasPlanejadas(form.tipo_servico) ? form.paradas_atendimento.map(enderecoParaMapa) : [] }}
                volta={form.ida_volta ? { origem: form.origem_volta || form.destino, destino: form.destino_volta || form.origem } : null}
                valorUnico={valorUnico || !parNoForm}
                preco={form.preco} precoVolta={form.preco_volta}
                onUsar={(preco, volta) => setForm(f => ({ ...f, preco, preco_volta: volta ?? f.preco_volta }))} />
            )}

            {!corridaEditando && !servicoAlvo && tipoOperacao !== 'rota_fixa' && form.tipo_servico !== 'fretamento' && form.tipo_servico !== 'excursao' && (
              <VeiculosExtras itens={form.veiculos_extras} onChange={veiculos_extras => setForm(f => ({ ...f, veiculos_extras }))}
                motoristas={motoristasEmOrdem}
                veiculosPara={veiculosParaEscolher} temVolta={form.ida_volta} valorUnico={valorUnico} porTempo={ehPorTempo(form.tipo_servico)}
                totalPrimeiro={(() => { const t = totaisDoForm(); return (t.ida || 0) + (t.volta || 0) })()} />
            )}

            <Campo label="Forma de pagamento">
              <select value={form.forma_pagamento}
                onChange={e => setForm(f => ({ ...f, forma_pagamento: e.target.value }))}
                className="campo-input">
                <option value="a_definir">A definir</option>
                <option value="pix">Pix</option>
                <option value="dinheiro">Dinheiro</option>
                <option value="cartao">Cartão</option>
                <option value="faturado">Faturado</option>
              </select>
            </Campo>

            {form.forma_pagamento === 'faturado' && (
              <Campo label="Previsão de recebimento (opcional)">
                <input type="date" value={form.data_prevista_pagamento}
                  onChange={e => setForm(f => ({ ...f, data_prevista_pagamento: e.target.value }))}
                  className="campo-input" />
              </Campo>
            )}

            <Campo label="Status do pagamento">
              <select value={form.status_pagamento}
                onChange={e => setForm(f => ({
                  ...f,
                  status_pagamento: e.target.value,
                  // Zerar valor_recebido so faz sentido quando volta pra
                  // 'a_receber'. Trocar pra 'recebido' preserva pra o gestor
                  // conferir o valor no proximo campo; 'parcial' preserva o
                  // que ja tinha se estava editando parcial anterior.
                  valor_recebido: e.target.value === 'a_receber' ? '' : f.valor_recebido,
                  data_pagamento: e.target.value === 'recebido' && !f.data_pagamento
                    ? (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` })()
                    : f.data_pagamento,
                  sinal_data: e.target.value === 'parcial' && !f.sinal_data ? new Date().toLocaleDateString('sv') : f.sinal_data,
                }))}
                className="campo-input">
                <option value="a_receber">A receber</option>
                <option value="parcial">Recebido parcialmente</option>
                <option value="recebido">Recebido</option>
              </select>
            </Campo>

            {form.status_pagamento === 'parcial' && (() => {
              const t = totaisDoForm()
              const falta = t.ida + (t.volta ?? 0) + valoresExtras().reduce((s, v) => s + v, 0) - lerValor(form.valor_recebido)
              return (
                <div className="flex flex-col gap-2">
                  <Campo label={extrasDoForm.length > 0 ? 'Quanto o cliente já pagou, somando todos os veículos (R$)' : t.volta != null && !valorUnico ? 'Quanto o cliente já pagou, somando ida e volta (R$)' : 'Quanto o cliente já pagou (R$)'}>
                    <CampoValor value={form.valor_recebido} onChange={v => setForm(f => ({ ...f, valor_recebido: v }))} />
                  </Campo>
                  <Campo label="Quando esse dinheiro entrou?">
                    <input type="date" value={form.sinal_data}
                      onChange={e => setForm(f => ({ ...f, sinal_data: e.target.value }))}
                      className="campo-input" />
                  </Campo>
                  {falta > 0 && (
                    <div className="rounded-xl px-3 py-2 flex items-center justify-between" style={{ background: '#FEF3C7' }}>
                      <span className="text-xs font-medium" style={{ color: '#92400E' }}>Valor a receber</span>
                      <span className="text-sm font-bold" style={{ color: '#92400E' }}>{reais(falta)}</span>
                    </div>
                  )}
                </div>
              )
            })()}

            {form.status_pagamento === 'recebido' && (
              <Campo label="Data do recebimento">
                <input type="date" value={form.data_pagamento}
                  onChange={e => setForm(f => ({ ...f, data_pagamento: e.target.value }))}
                  className="campo-input" />
              </Campo>
            )}

            {/* Observações — label muda quando é par ida-volta pra deixar
                claro que este campo é da IDA especificamente. */}
            <Campo label={(form.ida_volta && (!corridaEditando || voltaIdEditando)) ? 'Observações da IDA' : 'Observações'}>
              <textarea value={form.observacoes}
                onChange={e => setForm(f => ({ ...f, observacoes: e.target.value }))}
                placeholder="Informações adicionais, ponto de encontro, etc."
                className="campo-input"
                rows={3}
                style={{ resize: 'none' }} />
            </Campo>

            {/* Anexos da observacao — ex: plaquinha, voucher, cupons. Varios
                arquivos (Julimar 2026-11-24). Cada clique sobe um e adiciona
                a lista. "Remover" so tira da lista do form; o arquivo fica
                no bucket, sem referencia. */}
            <div className="flex flex-col gap-1.5 -mt-2">
              {form.anexos_observacoes_urls.map((url, i) => (
                <div key={url} className="flex items-center gap-2 rounded-xl px-3 py-2 border border-gray-200">
                  <a href={url} target="_blank" rel="noopener noreferrer"
                    className="flex-1 min-w-0 text-xs font-semibold truncate" style={{ color: '#0F6E56' }}>
                    📎 Anexo {i + 1}
                  </a>
                  <button type="button"
                    onClick={() => setForm(f => ({ ...f, anexos_observacoes_urls: f.anexos_observacoes_urls.filter((_, j) => j !== i) }))}
                    className="px-2 py-1 rounded-lg text-[11px] font-semibold"
                    style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                    ✕ Remover
                  </button>
                </div>
              ))}
              <label className="flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer"
                style={{ background: '#f9fafb', color: '#374151', borderColor: '#e5e7eb' }}>
                {enviandoAnexoObs
                  ? 'Enviando...'
                  : form.anexos_observacoes_urls.length > 0
                    ? '📎 Adicionar outro anexo'
                    : '📎 Anexar arquivo (ex: plaquinha em PDF)'}
                <input type="file" accept="image/*,.pdf" className="hidden" disabled={enviandoAnexoObs}
                  onChange={e => {
                    const f = e.target.files?.[0]
                    if (f) uploadAnexoObservacao(f, false)
                    e.target.value = ''
                  }} />
              </label>
            </div>

            {/* Observações da VOLTA — antes só aparecia na criação. Agora
                também aparece na edição de par ida-volta (voltaIdEditando).
                Julimar pediu campo separado por ponta — corridas podem
                ter contextos diferentes (ex: mala extra só no retorno). */}
            {form.ida_volta && (!corridaEditando || voltaIdEditando) && (
              <Campo label="Observações da VOLTA">
                <textarea value={form.observacoes_volta}
                  onChange={e => setForm(f => ({ ...f, observacoes_volta: e.target.value }))}
                  placeholder="Informações adicionais, ponto de encontro, etc."
                  className="campo-input"
                  rows={3}
                  style={{ resize: 'none' }} />
              </Campo>
            )}

            {form.ida_volta && (!corridaEditando || voltaIdEditando) && (
              <div className="flex flex-col gap-1.5 -mt-2">
                {form.anexos_observacoes_volta_urls.map((url, i) => (
                  <div key={url} className="flex items-center gap-2 rounded-xl px-3 py-2 border border-gray-200">
                    <a href={url} target="_blank" rel="noopener noreferrer"
                      className="flex-1 min-w-0 text-xs font-semibold truncate" style={{ color: '#3C3489' }}>
                      📎 Anexo {i + 1} (volta)
                    </a>
                    <button type="button"
                      onClick={() => setForm(f => ({ ...f, anexos_observacoes_volta_urls: f.anexos_observacoes_volta_urls.filter((_, j) => j !== i) }))}
                      className="px-2 py-1 rounded-lg text-[11px] font-semibold"
                      style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                      ✕ Remover
                    </button>
                  </div>
                ))}
                <label className="flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer"
                  style={{ background: '#f9fafb', color: '#374151', borderColor: '#e5e7eb' }}>
                  {enviandoAnexoObsVolta
                    ? 'Enviando...'
                    : form.anexos_observacoes_volta_urls.length > 0
                      ? '📎 Adicionar outro anexo da volta'
                      : '📎 Anexar arquivo da volta (ex: plaquinha em PDF)'}
                  <input type="file" accept="image/*,.pdf" className="hidden" disabled={enviandoAnexoObsVolta}
                    onChange={e => {
                      const f = e.target.files?.[0]
                      if (f) uploadAnexoObservacao(f, true)
                      e.target.value = ''
                    }} />
                </label>
              </div>
            )}

            </>}

            {erro && (
              <div className="rounded-xl px-4 py-3 text-sm border"
                style={{ background: '#FEF2F2', borderColor: '#FECACA', color: '#B91C1C' }}>
                ⚠️ {erro}
              </div>
            )}

            {rotaManual && !corridaEditando && !servicoAlvo && (
              <div className="rounded-xl px-4 py-3 text-xs"
                style={{ background: '#FAEEDA', color: '#854F0B' }}>
                💡 Rota manual: após confirmar, você poderá salvar essa rota para usar novamente.
              </div>
            )}

            <button onClick={salvar} disabled={salvando}
              className="w-full py-3.5 rounded-xl text-white text-sm font-semibold mt-1 mb-6 disabled:opacity-40"
              style={{ background: '#1D9E75' }}>
              {salvando
                ? 'Salvando...'
                : corridaEditando
                  ? 'Salvar alterações'
                  : servicoAlvo
                    ? '✓ Adicionar este veículo'
                  : extrasDoForm.length > 0
                    ? `✓ Confirmar ${extrasDoForm.length + 1} veículos`
                  : form.ida_volta
                    ? '✓ Confirmar atendimento (ida + volta)'
                    : '✓ Confirmar atendimento'}
            </button>
          </div>

          {/* global: SelectHorario e outros componentes daqui também usam a classe.
              No iPhone o campo de data ignora a largura e cobria o horário. */}
          <style jsx global>{`
            @supports (-webkit-touch-callout: none) {
              input[type="date"].campo-input { -webkit-appearance: none; appearance: none; min-width: 0; min-height: 46px; }
            }
            .campo-input {
              width: 100%; padding: 10px 12px; border-radius: 12px;
              border: 1px solid #e5e7eb; font-size: 16px; color: #222;
              background: #fff; outline: none;
            }
            .campo-input:focus { border-color: #1D9E75; }
          `}</style>
        </div>
      )}

      {/* Modal agendar passageiro (rota fixa) */}
      {modalAgAberto && (
        <div className="fixed inset-0 z-[60] flex flex-col" style={{ background: '#fff' }}>
          <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-4 flex items-center gap-3 flex-shrink-0">
            <button onClick={() => setModalAgAberto(false)} style={{ color: '#9FE1CB' }} className="text-2xl">‹</button>
            <p style={{ color: '#E1F5EE' }} className="text-sm font-semibold">
              {agEditando ? 'Editar passageiro' : 'Agendar passageiro'}
            </p>
          </div>

          <div className="flex-1 overflow-y-auto px-4 pt-4 pb-20 flex flex-col gap-3">

            <Campo label="Rota *">
              <select value={formAg.rota_empresa_id}
                onChange={e => selecionarRotaAg(e.target.value)}
                className="campo-input">
                <option value="">Selecione uma rota...</option>
                {rotasOpcoes.map(r => (
                  <option key={r.id} value={r.id}>
                    {r.nome || `${trajeto(r.origem, r.destino)}`}
                  </option>
                ))}
              </select>
            </Campo>

            {!formAg.rota_empresa_id && agEditando && (
              <div className="rounded-xl px-4 py-3 border border-gray-100" style={{ background: '#f9fafb' }}>
                <p className="text-xs text-gray-400 mb-1">Trecho atual</p>
                <p className="text-sm font-medium text-gray-800">{formAg.embarque} → {formAg.desembarque}</p>
                <p className="text-xs text-gray-400 mt-1">Selecione uma rota acima para alterar o trecho</p>
              </div>
            )}

            {paradasUnicasRF.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                <Campo label="Embarque *">
                  <select value={formAg.embarque}
                    onChange={e => {
                      const emb = e.target.value
                      setFormAg(f => ({ ...f, embarque: emb, desembarque: '' }))
                      setValorTrechoRF(null)
                    }}
                    className="campo-input">
                    <option value="">Selecione...</option>
                    {paradasUnicasRF.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </Campo>
                <Campo label="Desembarque *">
                  <select value={formAg.desembarque}
                    onChange={e => {
                      const des = e.target.value
                      const trecho = trechosRF.find(t => t.nome === `${formAg.embarque} → ${des}`)
                      if (trecho) {
                        setValorTrechoRF(Number(trecho.preco))
                        setFormAg(f => ({ ...f, desembarque: des, valor: paraCampo(trecho.preco) }))
                      } else {
                        setValorTrechoRF(null)
                        setFormAg(f => ({ ...f, desembarque: des }))
                      }
                    }}
                    className="campo-input">
                    <option value="">Selecione...</option>
                    {paradasUnicasRF.filter(p => p !== formAg.embarque).map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </Campo>
              </div>
            )}

            {valorTrechoRF !== null && (
              <div className="rounded-xl px-4 py-3 flex items-center justify-between"
                style={{ background: '#E1F5EE' }}>
                <span className="text-sm font-medium" style={{ color: '#085041' }}>Valor do trecho</span>
                <span className="text-lg font-bold" style={{ color: '#0F6E56' }}>
                  R$ {valorTrechoRF.toFixed(2).replace('.', ',')}
                </span>
              </div>
            )}

            {formAg.embarque && formAg.desembarque && valorTrechoRF === null && (
              <div className="rounded-xl px-4 py-3 border"
                style={{ background: '#FCEBEB', borderColor: '#F5BCBC' }}>
                <p className="text-xs text-center" style={{ color: '#A32D2D' }}>
                  Trecho não disponível. Insira o valor manualmente.
                </p>
              </div>
            )}

            <Campo label="Valor (R$) *">
              <CampoValor value={formAg.valor}
                onChange={v => {
                  setFormAg(f => ({ ...f, valor: v }))
                  setValorTrechoRF(null)
                }} />
            </Campo>

            <Campo label="Nome do passageiro *">
              <div className="flex items-center gap-2">
                <input value={formAg.nome_passageiro}
                  onChange={e => setFormAg(f => ({ ...f, nome_passageiro: e.target.value }))}
                  placeholder="Nome completo" className="campo-input flex-1" />
                {contactsApi && (
                  <button type="button" onClick={selecionarContatoAg}
                    className="flex-shrink-0 flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs text-gray-500 hover:text-green-700 border border-gray-200 bg-white whitespace-nowrap"
                    title="Importar da agenda do celular">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" width="14" height="14">
                      <path d="M10 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.465 14.493a1.23 1.23 0 0 0 .41 1.412A9.957 9.957 0 0 0 10 18c2.31 0 4.438-.784 6.131-2.1.43-.333.604-.903.408-1.41a7.002 7.002 0 0 0-13.074.003Z" />
                    </svg>
                    <span>Buscar contato</span>
                  </button>
                )}
              </div>
            </Campo>

            <Campo label="Telefone">
              <input value={formAg.telefone_passageiro}
                onChange={e => setFormAg(f => ({ ...f, telefone_passageiro: e.target.value }))}
                placeholder="(XX) XXXXX-XXXX" type="tel" className="campo-input" />
            </Campo>

            <div className="rounded-2xl p-4 border border-gray-100 flex flex-col gap-3" style={{ background: '#f9fafb' }}>
              <p className="text-sm font-semibold text-gray-700">
                📍 Endereço de embarque{' '}
                <span className="text-xs font-normal text-gray-400">(opcional)</span>
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '70% 30%', gap: '8px' }}>
                <Campo label="Rua / Logradouro">
                  <input value={formAg.rua}
                    onChange={e => setFormAg(f => ({ ...f, rua: e.target.value }))}
                    placeholder="Ex: Rua das Flores" className="campo-input" />
                </Campo>
                <Campo label="Número">
                  <input value={formAg.numero}
                    onChange={e => setFormAg(f => ({ ...f, numero: e.target.value }))}
                    placeholder="123" className="campo-input" />
                </Campo>
              </div>
              <Campo label="Bairro">
                <input value={formAg.bairro}
                  onChange={e => setFormAg(f => ({ ...f, bairro: e.target.value }))}
                  placeholder="Ex: Centro" className="campo-input" />
              </Campo>
              <Campo label="Município">
                <input value={formAg.municipio}
                  onChange={e => setFormAg(f => ({ ...f, municipio: e.target.value }))}
                  placeholder="Ex: São Paulo" className="campo-input" />
              </Campo>
              <Campo label="CEP">
                <input value={formAg.cep}
                  onChange={e => setFormAg(f => ({ ...f, cep: e.target.value }))}
                  placeholder="00000-000" className="campo-input" />
              </Campo>
              <Campo label="Ponto de referência">
                <input value={formAg.referencia}
                  onChange={e => setFormAg(f => ({ ...f, referencia: e.target.value }))}
                  placeholder="Ex: Próximo ao mercado Boa Ideia" className="campo-input" />
              </Campo>
            </div>

            <Campo label="Data da viagem *">
              <input type="date" value={formAg.data_viagem}
                onChange={e => setFormAg(f => ({ ...f, data_viagem: e.target.value }))}
                className="campo-input" />
            </Campo>

            <Campo label="Turno">
              <div className="grid grid-cols-2 gap-2">
                {(['ida', 'volta'] as const).map(t => (
                  <button key={t} type="button"
                    onClick={() => setFormAg(f => ({ ...f, turno: t }))}
                    className="py-2.5 rounded-xl text-sm font-medium border transition-all"
                    style={formAg.turno === t
                      ? { background: '#0F6E56', color: '#fff', borderColor: '#0F6E56' }
                      : { background: '#fff', color: '#666', borderColor: '#e5e7eb' }}>
                    {t === 'ida' ? '↑ Ida' : '↓ Volta'}
                  </button>
                ))}
              </div>
            </Campo>

            <Campo label="Forma de pagamento">
              <select value={formAg.forma_pagamento}
                onChange={e => setFormAg(f => ({ ...f, forma_pagamento: e.target.value }))}
                className="campo-input">
                <option value="dinheiro">Dinheiro</option>
                <option value="pix">Pix</option>
                <option value="cartao">Cartão</option>
                <option value="fiado">Fiado</option>
                <option value="pendente">A cobrar na viagem</option>
              </select>
            </Campo>

            <Campo label="Motorista *">
              <select value={formAg.motorista_empresa_id}
                onChange={e => setFormAg(f => ({ ...f, motorista_empresa_id: e.target.value }))}
                className="campo-input">
                <option value="">Selecione um motorista...</option>
                {motoristasOpcoes.filter(m => m.user_id).map(m => (
                  <option key={m.id} value={m.id}>{m.nome}</option>
                ))}
              </select>
              {motoristasOpcoes.some(m => !m.user_id) && (
                <p className="text-xs text-gray-400 mt-1">
                  Motoristas sem conta vinculada não aparecem nesta lista.
                </p>
              )}
            </Campo>

            <Campo label="Observações">
              <textarea value={formAg.observacoes}
                onChange={e => setFormAg(f => ({ ...f, observacoes: e.target.value }))}
                placeholder="Informações adicionais..."
                className="campo-input"
                rows={3}
                style={{ resize: 'none' }} />
            </Campo>

            {erroAg && (
              <div className="rounded-xl px-4 py-3 text-sm border"
                style={{ background: '#FEF2F2', borderColor: '#FECACA', color: '#B91C1C' }}>
                ⚠️ {erroAg}
              </div>
            )}

            <button onClick={salvarAgPassageiro} disabled={salvandoAg}
              className="w-full py-3.5 rounded-xl text-white text-sm font-semibold mt-1 mb-6 disabled:opacity-40"
              style={{ background: '#1D9E75' }}>
              {salvandoAg ? 'Salvando...' : agEditando ? '✓ Salvar alterações' : '✓ Confirmar agendamento'}
            </button>
          </div>

          <style jsx>{`
            .campo-input {
              width: 100%; padding: 10px 12px; border-radius: 12px;
              border: 1px solid #e5e7eb; font-size: 16px; color: #222;
              background: #fff; outline: none;
            }
            .campo-input:focus { border-color: #1D9E75; }
          `}</style>
        </div>
      )}
    </div>
  )
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium text-gray-500 mb-1">{label}</p>
      {children}
    </div>
  )
}

// Substitui <input type="time"> pra evitar picker nativo travado em
// certos celulares (cliente reportou "nao seleciona o horario" no mobile).
// Dois dropdowns simples sempre funcionam. Formato interno mantido: "HH:MM".
function SelectHorario({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [h = '', m = ''] = (value || '').split(':')
  const horas = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
  const minutos = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'))
  function set(novaH: string, novoM: string) {
    if (novaH && novoM) onChange(`${novaH}:${novoM}`)
    else if (!novaH && !novoM) onChange('')
    else onChange(`${novaH || '00'}:${novoM || '00'}`)
  }
  return (
    <div className="flex items-center gap-1">
      <select value={h} onChange={e => set(e.target.value, m)}
        className="campo-input" style={{ flex: 1 }}>
        <option value="">Hora</option>
        {horas.map(x => <option key={x} value={x}>{x}</option>)}
      </select>
      <span className="text-gray-400 font-bold">:</span>
      <select value={m} onChange={e => set(h, e.target.value)}
        className="campo-input" style={{ flex: 1 }}>
        <option value="">Min</option>
        {minutos.map(x => <option key={x} value={x}>{x}</option>)}
      </select>
    </div>
  )
}

function formatarDataFiltro(str: string): string {
  const meses = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']
  const [, mes, dia] = str.split('-')
  return `${parseInt(dia)} de ${meses[parseInt(mes) - 1]}`
}
