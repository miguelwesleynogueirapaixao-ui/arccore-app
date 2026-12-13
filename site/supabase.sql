-- ARCCORE: prepara o banco de dados no Supabase. Cole tudo no SQL Editor e clique em Run (uma vez só).
-- Cada documento do app (respostas, dias, notas, simulados...) vira uma linha de "docs".
-- Só o dono da conta lê e grava as próprias linhas (Row Level Security).

create table if not exists public.docs (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  colecao    text not null,
  id         text not null,
  dados      jsonb not null,
  atualizado timestamptz not null default now(),
  primary key (user_id, colecao, id)
);
create index if not exists docs_colecao on public.docs (user_id, colecao);

-- Projetos novos do Supabase podem não liberar tabelas novas para a API: liberar explicitamente.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.docs to authenticated;

alter table public.docs enable row level security;
drop policy if exists "dono le e grava" on public.docs;
create policy "dono le e grava" on public.docs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Arquivos (apostilas, PDFs do Quiz de PDF, prints da Engenharia Reversa).
-- O balde é público para leitura por link, mas os nomes são sorteados (UUID); só quem está logado envia.
insert into storage.buckets (id, name, public, file_size_limit)
values ('arquivos', 'arquivos', true, 52428800)
on conflict (id) do nothing;

drop policy if exists "arccore envia" on storage.objects;
create policy "arccore envia" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'arquivos');

drop policy if exists "arccore apaga" on storage.objects;
create policy "arccore apaga" on storage.objects
  for delete to authenticated
  using (bucket_id = 'arquivos' and owner_id = (select auth.uid())::text);

-- ---------------------------------------------------------------------------------------------
-- Parte 2 (venda de acesso): quem pode usar o app. Uma linha por e-mail comprador.
-- ativo=false bloqueia; validade vencida bloqueia; papel 'admin' é o dono.
-- Cada pessoa logada só enxerga a própria linha. Ninguém grava por aqui: quem grava é o dono
-- (Table Editor) ou, depois, a integração com a plataforma de pagamento (chave secreta no servidor).
create table if not exists public.acessos (
  email      text primary key check (email = lower(email)),
  ativo      boolean not null default true,
  papel      text not null default 'aluno',
  plano      text,
  validade   timestamptz,
  origem     text,
  criado     timestamptz not null default now(),
  atualizado timestamptz not null default now()
);
grant select on public.acessos to authenticated;
alter table public.acessos enable row level security;
drop policy if exists "ve o proprio acesso" on public.acessos;
create policy "ve o proprio acesso" on public.acessos
  for select to authenticated
  using (email = lower((select auth.jwt() ->> 'email')));
-- Troque pelo e-mail do dono antes de rodar:
-- insert into public.acessos (email, papel, origem) values (lower('SEU_EMAIL_AQUI'), 'admin', 'dono')
-- on conflict (email) do update set ativo = true, papel = 'admin';
