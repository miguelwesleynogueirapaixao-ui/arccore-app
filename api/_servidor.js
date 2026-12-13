// Acesso do servidor ao Supabase com a chave SECRETA (SUPABASE_SECRET_KEY, só na Vercel).
// Usado para gravar acessos e créditos, que as pessoas logadas só podem ler.
export function temChaveSecreta() { return !!process.env.SUPABASE_SECRET_KEY; }

export async function rest(caminho, { metodo = 'GET', corpo, prefer } = {}) {
  const h = { apikey: process.env.SUPABASE_SECRET_KEY, 'content-type': 'application/json' };
  if (prefer) h.prefer = prefer;
  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${caminho}`, { method: metodo, headers: h, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  const txt = await r.text();
  if (!r.ok) throw Object.assign(new Error(`supabase ${r.status}: ${txt.slice(0, 200)}`), { status: r.status });
  return txt ? JSON.parse(txt) : null;
}

// +N ou -N créditos. Devolve o saldo novo, -1 se não havia saldo, ou null se essa transação já tinha sido aplicada.
export async function moverCreditos(email, delta, motivo, transacao = null) {
  return rest('rpc/mover_creditos', { metodo: 'POST', corpo: { p_email: email, p_delta: delta, p_motivo: motivo, p_transacao: transacao } });
}
