import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { criarLoginMotorista, desfazerLoginMotorista } from '@/lib/login-motorista'

export async function POST(req: NextRequest) {
  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
  let motoristaId: string | null = null

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const token = authHeader.slice(7)
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token)
    if (authError || !user) {
      return NextResponse.json({ error: 'Sessão inválida' }, { status: 401 })
    }

    const { data: gestor } = await supabaseAdmin
      .from('gestores')
      .select('empresa_id')
      .eq('user_id', user.id)
      .single()

    if (!gestor) {
      return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
    }

    const { nome, email, senha, telefone, veiculo, placa, cor, veiculos, cnhNumero, cnhVencimento, idiomas, modoRepasse, percentualRepasse } = await req.json()

    // `veiculos` (array) é o formato novo (múltiplos veículos). Se não vier,
    // cai pro formato antigo (veiculo/placa/cor únicos) por compatibilidade.
    const listaVeiculos: { veiculo?: string; tipo?: string; placa?: string; cor?: string }[] =
      Array.isArray(veiculos) && veiculos.length > 0
        ? veiculos
        : (veiculo || placa || cor) ? [{ veiculo, placa, cor }] : []

    if (!nome?.trim()) {
      return NextResponse.json({ error: 'Nome é obrigatório' }, { status: 400 })
    }
    const modo = modoRepasse === 'percentual' || modoRepasse === 'valor_fixo' ? modoRepasse : null
    const pct = modo === 'percentual' && percentualRepasse != null ? Number(percentualRepasse) : null
    if (pct !== null && !(pct >= 0 && pct <= 100)) {
      return NextResponse.json({ error: 'Percentual de repasse deve estar entre 0 e 100' }, { status: 400 })
    }

    // ── Passos 1 e 2: login no aplicativo (opcional no transfer) ─────────────
    // Na rota fixa o login é obrigatório: os passageiros agendados ficam
    // ligados à conta do motorista.
    if (email?.trim() || senha) {
      if (!email?.trim() || !senha) {
        return NextResponse.json({ error: 'Para dar acesso ao aplicativo, preencha o e-mail e a senha' }, { status: 400 })
      }
      const login = await criarLoginMotorista(supabaseAdmin, {
        nome: nome.trim(), email, senha: String(senha), telefone: telefone?.trim() || null, emailGestor: user.email,
      })
      if ('erro' in login) return NextResponse.json({ error: login.erro }, { status: login.status })
      motoristaId = login.id
    } else {
      const { data: empresa } = await supabaseAdmin
        .from('empresas').select('tipo_operacao').eq('id', gestor.empresa_id).single()
      if (!empresa || empresa.tipo_operacao === 'rota_fixa') {
        return NextResponse.json({ error: 'Nome, e-mail e senha são obrigatórios' }, { status: 400 })
      }
    }

    // ── Passo 3: inserir em motoristas_empresa ────────────────────────────────
    // Colunas legadas veiculo/placa/cor guardam o "veículo principal" (o
    // primeiro da lista) — mantém compatibilidade com todo lugar que ainda
    // lê essas colunas direto (mensagem de WhatsApp, tela do motorista).
    const principal = listaVeiculos[0]
    const { data: motEmpCriado, error: errMotEmp } = await supabaseAdmin
      .from('motoristas_empresa')
      .insert({
        empresa_id: gestor.empresa_id,
        user_id: motoristaId,
        nome: nome.trim(),
        telefone: telefone?.trim() || null,
        veiculo: principal?.veiculo?.trim() || null,
        placa: principal?.placa?.trim() || null,
        cor: principal?.cor?.trim() || null,
        status: 'ativo',
        modo_repasse: modo,
        percentual_repasse: pct,
        cnh_numero: cnhNumero?.trim() || null,
        cnh_vencimento: cnhVencimento || null,
        idiomas: Array.isArray(idiomas) && idiomas.length > 0
          ? idiomas.filter((x: unknown) => typeof x === 'string' && (x as string).trim())
          : null,
      })
      .select('id')
      .single()

    if (errMotEmp) {
      console.error('[criar-motorista] Erro no insert motoristas_empresa:', errMotEmp.message)
      if (motoristaId) await desfazerLoginMotorista(supabaseAdmin, motoristaId)
      throw errMotEmp
    }

    // ── Passo 4: inserir todos os veículos em veiculos_motorista ──────────────
    if (listaVeiculos.length > 0 && motEmpCriado) {
      const registros = listaVeiculos
        .filter(v => v.veiculo?.trim() || v.placa?.trim() || v.cor?.trim())
        .map((v, i) => ({
          motorista_empresa_id: motEmpCriado.id,
          veiculo: v.veiculo?.trim() || null,
          ...(typeof v.tipo === 'string' && v.tipo.trim() ? { tipo: v.tipo.trim().slice(0, 40) } : {}),
          placa: v.placa?.trim() || null,
          cor: v.cor?.trim() || null,
          ordem: i,
        }))
      if (registros.length > 0) {
        const { error: errVeiculos } = await supabaseAdmin.from('veiculos_motorista').insert(registros)
        if (errVeiculos) {
          // Não faz rollback total por causa disso — motorista e veículo
          // principal já foram criados com sucesso. Só loga o problema.
          console.error('[criar-motorista] Erro ao inserir veiculos_motorista:', errVeiculos.message)
        }
      }
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Erro ao criar motorista' },
      { status: 500 }
    )
  }
}
