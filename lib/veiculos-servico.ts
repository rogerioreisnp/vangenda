import { lerValor } from '@/lib/valor'
import { ehVanCargo } from '@/lib/tipo-veiculo'

/** Veículo a mais no formulário. O que fica em branco segue o primeiro veículo. */
export type VeiculoExtra = {
  veiculo: string; motorista_id: string
  preco: string; preco_volta: string
  repasse: string; repasse_volta: string
  horario: string; horario_volta: string
  origem: string; destino: string
  passageiro_nome: string; passageiro_telefone: string
  carga: string
}
export const VEICULO_EXTRA_VAZIO: VeiculoExtra = {
  veiculo: '', motorista_id: '', preco: '', preco_volta: '', repasse: '', repasse_volta: '',
  horario: '', horario_volta: '', origem: '', destino: '', passageiro_nome: '', passageiro_telefone: '', carga: '',
}

const num = (t: string) => { const n = lerValor(t); return isNaN(n) ? 0 : n }
const ENDERECO = ['rua', 'numero', 'bairro', 'municipio', 'cep', 'referencia', 'complemento']
const limpar = (sufixo: string) => Object.fromEntries(ENDERECO.map(k => [k + sufixo, null]))
const igual = (a: unknown, b: unknown) => String(a ?? '').trim() === String(b ?? '').trim()

/** Preço de cada linha do veículo: [ida] ou [ida, volta]. Na Viagem o valor fica todo na ida. */
export function valoresDoExtra(e: VeiculoExtra, temVolta: boolean, valorUnico: boolean): number[] {
  const ida = num(e.preco)
  return !temVolta ? [ida] : [ida, valorUnico ? 0 : e.preco_volta.trim() ? num(e.preco_volta) : ida]
}

/**
 * Linhas de um veículo a mais, copiadas das do primeiro (`base`: ida e, se
 * houver, volta), trocando só o que é próprio de cada veículo.
 */
export function linhasDoExtra(base: Record<string, any>[], e: VeiculoExtra, o: {
  parId: string | null; valorUnico: boolean; pctRepasse: number | null; porTempo: boolean; veiculo: string | null
  passageiroPadrao: { nome: string | null; telefone: string | null }
}): Record<string, any>[] {
  const valores = valoresDoExtra(e, base.length > 1, o.valorUnico)
  const origem = e.origem.trim(), destino = o.porTempo ? '' : e.destino.trim()
  const carga = ehVanCargo(o.veiculo)
  const nome = e.passageiro_nome.trim(), telefone = e.passageiro_telefone.trim()
  // Repasse em branco: vale a porcentagem combinada no cadastro do motorista.
  const pct = (v: number) => o.pctRepasse && v > 0 ? Math.round(v * o.pctRepasse) / 100 : null
  const repasses = e.repasse.trim()
    ? [num(e.repasse) || null, num(e.repasse) || null]
    : valores.map(pct)
  if (e.repasse_volta.trim()) repasses[1] = num(e.repasse_volta) || null
  const [ida] = base
  return base.map((b, i) => {
    const volta = i === 1
    const l: Record<string, any> = {
      ...b,
      par_id: o.parId,
      motorista_id: e.motorista_id || null,
      veiculo_atribuido: o.veiculo,
      valor: valores[i],
      valor_repasse_motorista: e.motorista_id ? repasses[i] : null,
      motorista2_id: null, valor_repasse_motorista2: null,
      passageiro1_nome: nome || (carga ? null : o.passageiroPadrao.nome),
      passageiro1_telefone: telefone || (carga || nome ? null : o.passageiroPadrao.telefone),
      carga_descricao: e.carga.trim() || null,
      numero_voo: null, passageiros_adicionais: null, paradas_atendimento: null,
      km_inicial: null, km_final: null,
    }
    const hora = volta ? e.horario_volta : e.horario
    if (hora) l.data_hora = `${b.data_hora.slice(0, 10)}T${hora}:00`
    // Em Diária e Disposição a origem é o nome do serviço: o local vai no endereço.
    // A volta nasce com o endereço da ida copiado; se o local mudou, ele não vale.
    if (volta && origem && igual(b.rua, ida.rua)) Object.assign(l, limpar(''))
    if (volta && destino && igual(b.rua_desembarque, ida.rua_desembarque)) Object.assign(l, limpar('_desembarque'))
    if (origem && o.porTempo) Object.assign(l, limpar(''), { rua: origem })
    else {
      // Na volta, o veículo devolve no mesmo lugar em que buscou.
      if (origem && !volta) Object.assign(l, limpar(''), { origem, rota_id: null })
      if (origem && volta && igual(b.destino, ida.origem)) Object.assign(l, limpar('_desembarque'), { destino: origem, rota_id: null })
      if (destino && !volta) Object.assign(l, limpar('_desembarque'), { destino, rota_id: null })
      if (destino && volta && igual(b.origem, ida.destino)) Object.assign(l, limpar(''), { origem: destino, rota_id: null })
      if (origem) Object.assign(l, limpar('_retorno_desembarque'))
      if (destino) Object.assign(l, limpar('_retorno_embarque'))
    }
    return l
  })
}

/** Erro em português, ou null. `numero` é como o gestor vê o veículo (2, 3...). */
export function erroNoExtra(e: VeiculoExtra, numero: number | null, temVolta: boolean, valorUnico: boolean): string | null {
  const campos: [string, string, boolean][] = [
    ['o preço', e.preco, true], ['o preço da volta', temVolta && !valorUnico ? e.preco_volta : '', false],
    ['o repasse', e.motorista_id ? e.repasse : '', false], ['o repasse da volta', e.motorista_id && temVolta ? e.repasse_volta : '', false],
  ]
  for (const [nome, valor, obrigatorio] of campos) {
    if (!valor.trim() && !obrigatorio) continue
    const n = lerValor(valor)
    if (isNaN(n) || n < 0) return `${numero ? `Veículo ${numero}: confira` : 'Confira'} ${nome}. Exemplo: 1.200,00`
  }
  return null
}

/** Junta na primeira posição os cartões do mesmo serviço, sem mudar a ordem dos demais. */
export function juntarPorGrupo<T>(itens: T[], grupoDe: (i: T) => string | null | undefined): { grupo: string | null; itens: T[] }[] {
  const saida: { grupo: string | null; itens: T[] }[] = []
  for (const i of itens) {
    const g = grupoDe(i) || null
    const ja = g && saida.find(x => x.grupo === g)
    if (ja) ja.itens.push(i)
    else saida.push({ grupo: g, itens: [i] })
  }
  return saida
}
