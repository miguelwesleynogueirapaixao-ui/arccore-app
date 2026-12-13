// /_blob/<id> -> arquivo guardado no Storage do Supabase (apostilas, PDFs do Quiz de PDF, prints da Engenharia Reversa).
// Os nomes são sorteados (UUID), então só quem tem o link chega ao arquivo.
export default function handler(req, res) {
  const id = String(req.query.id || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) { res.status(404).end(); return; }
  res.setHeader('cache-control', 'private, max-age=3600');
  res.redirect(302, `${process.env.SUPABASE_URL}/storage/v1/object/public/arquivos/${id}`);
}
