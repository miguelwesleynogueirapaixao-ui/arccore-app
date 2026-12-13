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
