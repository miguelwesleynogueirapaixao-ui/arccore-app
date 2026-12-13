// Quem está pedindo e se o acesso dele está ativo. Usado por /api/banco e /api/ia.
// Usa o próprio login da pessoa (token do Supabase): a tabela "acessos" só mostra a linha do próprio e-mail.
export async function quemEsta(req) {
  const tok = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!tok) return null;
  const base = process.env.SUPABASE_URL, apikey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const h = { apikey, authorization: `Bearer ${tok}` };
  const u = await fetch(`${base}/auth/v1/user`, { headers: h });
  if (!u.ok) return null;
  const user = await u.json();
  if (!user?.email) return null;
  let acesso = null;
  const a = await fetch(`${base}/rest/v1/acessos?select=ativo,validade,papel,plano&limit=1`, { headers: h });
  if (a.ok) { const linhas = await a.json(); acesso = linhas[0] || null; }
  const ativo = !!acesso && acesso.ativo !== false && (!acesso.validade || new Date(acesso.validade) > new Date());
  return { email: String(user.email).toLowerCase(), acesso, ativo, admin: ativo && acesso.papel === 'admin' };
}
