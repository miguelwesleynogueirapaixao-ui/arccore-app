// Recebe os avisos da Hotmart (Webhook versão 2) e libera ou bloqueia o que foi comprado.
//  - Produto de ACESSO (ARCCORE_HOTMART_ACESSO = id do produto; pode ser mais de um, separados por vírgula):
//    compra aprovada -> 12 meses de acesso para o e-mail do comprador (soma ao que faltava, se ainda estava ativo);
//    reembolso ou chargeback -> acesso bloqueado.
//  - Produto de CRÉDITOS da Engenharia Reversa (ARCCORE_HOTMART_CREDITOS = "id=quantidade", ex.: "123456=1,123457=5"):
//    compra aprovada -> +quantidade créditos; reembolso ou chargeback -> tira os créditos (o que ainda não foi usado).
// Segurança: a Hotmart manda o "hottok" no cabeçalho X-HOTMART-HOTTOK; ele tem que bater com HOTMART_HOTTOK.
import { rest, moverCreditos, temChaveSecreta } from './_servidor.js';

const APROVA = ['PURCHASE_APPROVED', 'PURCHASE_COMPLETE', 'APPROVED', 'COMPLETE'];
const DESFAZ = ['PURCHASE_REFUNDED', 'PURCHASE_CHARGEBACK', 'REFUNDED', 'CHARGEBACK'];
const MESES = Number(process.env.ARCCORE_MESES_ACESSO || 12);

const lista = (v) => String(v || '').split(/[\s,;]+/).filter(Boolean);
function creditosDoProduto(produto) {
  for (const par of lista(process.env.ARCCORE_HOTMART_CREDITOS)) {
    const [id, qtd] = par.split('=');
    if (id === produto) return Math.max(1, Number(qtd) || 1);
  }
  return 0;
}
function somarMeses(base, n) { const d = new Date(base); d.setMonth(d.getMonth() + n); return d.toISOString(); }

export async function processar(b) {
  const d = b.data || {};
  const evento = String(b.event || b.status || '').toUpperCase();
  const email = String(d.buyer?.email || b.email || '').trim().toLowerCase();
  const produto = String(d.product?.id ?? b.prod ?? '');
  const transacao = String(d.purchase?.transaction ?? b.transaction ?? '');
  if (!email || !transacao) return { email, produto, transacao, evento, resultado: 'ignorado: sem e-mail ou transação' };
  const ehAcesso = lista(process.env.ARCCORE_HOTMART_ACESSO).includes(produto);
  const creditos = creditosDoProduto(produto);
  const origem = 'hotmart:' + transacao;
  let resultado = 'ignorado: evento ' + evento;

  if (ehAcesso && APROVA.includes(evento)) {
    const [atual] = await rest(`acessos?email=eq.${encodeURIComponent(email)}&select=*`);
    if (atual?.papel === 'admin') resultado = 'acesso: dono, nada a fazer';
    else if (atual?.origem === origem && atual.ativo) resultado = 'acesso: transação já aplicada';
    else {
      const aindaValido = atual?.ativo && atual.validade && new Date(atual.validade) > new Date();
      const validade = somarMeses(aindaValido ? atual.validade : new Date(), MESES);
      await rest('acessos?on_conflict=email', { metodo: 'POST', prefer: 'resolution=merge-duplicates',
        corpo: { email, ativo: true, papel: atual?.papel || 'aluno', plano: `${MESES} meses`, validade, origem, atualizado: new Date().toISOString() } });
      resultado = 'acesso liberado até ' + validade.slice(0, 10);
    }
  } else if (ehAcesso && DESFAZ.includes(evento)) {
    const [atual] = await rest(`acessos?email=eq.${encodeURIComponent(email)}&select=*`);
    if (atual && atual.origem === origem && atual.papel !== 'admin') {
      await rest(`acessos?email=eq.${encodeURIComponent(email)}`, { metodo: 'PATCH', corpo: { ativo: false, atualizado: new Date().toISOString() } });
      resultado = 'acesso bloqueado (' + evento + ')';
    } else resultado = 'acesso: não era desta transação, nada a fazer';
  } else if (creditos && APROVA.includes(evento)) {
    const saldo = await moverCreditos(email, creditos, 'compra', transacao);
    resultado = saldo === null ? 'créditos: transação já aplicada' : `+${creditos} créditos (saldo ${saldo})`;
  } else if (creditos && DESFAZ.includes(evento)) {
    const ja = await rest(`movimentos?transacao=eq.${encodeURIComponent(transacao)}&motivo=eq.compra&select=id`);
    if (!ja.length) resultado = 'créditos: compra não encontrada';
    else {
      let s = await moverCreditos(email, -creditos, 'estorno', transacao);
      if (s === -1) { const [c] = await rest(`creditos?email=eq.${encodeURIComponent(email)}&select=saldo`); if (c?.saldo) s = await moverCreditos(email, -c.saldo, 'estorno', transacao); }
      resultado = `estorno de créditos (${evento}), saldo ${s}`;
    }
  } else if (!ehAcesso && !creditos) resultado = 'ignorado: produto ' + produto + ' não configurado';
  return { email, produto, transacao, evento, resultado };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ erro: 'metodo' }); return; }
  const tok = req.headers['x-hotmart-hottok'] || req.body?.hottok;
  if (!process.env.HOTMART_HOTTOK || tok !== process.env.HOTMART_HOTTOK) { res.status(401).json({ erro: 'hottok' }); return; }
  if (!temChaveSecreta()) { res.status(503).json({ erro: 'falta SUPABASE_SECRET_KEY' }); return; }
  const b = req.body || {};
  try {
    const r = await processar(b);
    await rest('vendas', { metodo: 'POST', corpo: { evento: r.evento, email: r.email, produto: r.produto, transacao: r.transacao, corpo: b, resultado: r.resultado } }).catch((e) => console.error('[hotmart] registro', e.message));
    console.log('[hotmart]', r.evento, r.produto, r.resultado);
    res.status(200).json({ ok: true, resultado: r.resultado });
  } catch (e) {
    console.error('[hotmart] falhou', e.message);
    res.status(500).json({ erro: 'falha', mensagem: e.message }); // a Hotmart tenta de novo
  }
}
