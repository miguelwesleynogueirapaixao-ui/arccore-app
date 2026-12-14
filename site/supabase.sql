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

-- ---------------------------------------------------------------------------------------------
-- Parte 3 (Hotmart e créditos da Engenharia Reversa). Só o servidor (chave secreta) grava aqui.
-- creditos: saldo de cada e-mail. movimentos: cada entrada (+N na compra) e saída (-1 por uso),
-- com a transação da Hotmart para não creditar duas vezes. vendas: registro de cada aviso da Hotmart.
create table if not exists public.creditos (
  email      text primary key check (email = lower(email)),
  saldo      integer not null default 0 check (saldo >= 0),
  atualizado timestamptz not null default now()
);
create table if not exists public.movimentos (
  id        bigint generated always as identity primary key,
  email     text not null,
  delta     integer not null,
  motivo    text not null,
  transacao text,
  em        timestamptz not null default now(),
  unique (transacao, motivo)
);
create index if not exists movimentos_email on public.movimentos (email, em desc);
create table if not exists public.vendas (
  id        bigint generated always as identity primary key,
  evento    text,
  email     text,
  produto   text,
  transacao text,
  corpo     jsonb,
  resultado text,
  em        timestamptz not null default now()
);
alter table public.creditos enable row level security;
alter table public.movimentos enable row level security;
alter table public.vendas enable row level security;
drop policy if exists "ve o proprio saldo" on public.creditos;
create policy "ve o proprio saldo" on public.creditos
  for select to authenticated
  using (email = lower((select auth.jwt() ->> 'email')));
grant select on public.creditos to authenticated;
grant all on public.acessos, public.creditos, public.movimentos, public.vendas to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Movimenta créditos de uma vez só (sem corrida entre dois usos ao mesmo tempo).
-- Devolve o saldo novo, ou -1 se não havia saldo para gastar, ou null se a transação já tinha sido aplicada.
create or replace function public.mover_creditos(p_email text, p_delta integer, p_motivo text, p_transacao text default null)
returns integer language plpgsql security definer set search_path = public as $$
declare novo integer;
begin
  if p_transacao is not null and exists (select 1 from movimentos where transacao = p_transacao and motivo = p_motivo) then
    return null;
  end if;
  insert into creditos (email, saldo) values (lower(p_email), 0) on conflict (email) do nothing;
  update creditos set saldo = saldo + p_delta, atualizado = now()
   where email = lower(p_email) and saldo + p_delta >= 0
   returning saldo into novo;
  if novo is null then return -1; end if;
  insert into movimentos (email, delta, motivo, transacao) values (lower(p_email), p_delta, p_motivo, p_transacao);
  return novo;
end $$;
revoke all on function public.mover_creditos(text, integer, text, text) from public, anon, authenticated;
grant execute on function public.mover_creditos(text, integer, text, text) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Parte 4 (painel do gestor): turmas, alunos de cada turma e quem pode ver os relatórios.
-- O dono (papel 'admin' em acessos) vê todas as turmas e todos os assinantes e monta as turmas pelo /painel.
-- O gestor (e-mail em turma_gestores) vê só as turmas dele. Só o servidor (chave secreta) lê e grava aqui.
create table if not exists public.turmas (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  instituicao text,
  criado      timestamptz not null default now()
);
create table if not exists public.turma_alunos (
  turma_id uuid not null references public.turmas (id) on delete cascade,
  email    text not null check (email = lower(email)),
  criado   timestamptz not null default now(),
  primary key (turma_id, email)
);
create table if not exists public.turma_gestores (
  turma_id uuid not null references public.turmas (id) on delete cascade,
  email    text not null check (email = lower(email)),
  criado   timestamptz not null default now(),
  primary key (turma_id, email)
);
create index if not exists turma_gestores_email on public.turma_gestores (email);
alter table public.turmas enable row level security;
alter table public.turma_alunos enable row level security;
alter table public.turma_gestores enable row level security;
grant all on public.turmas, public.turma_alunos, public.turma_gestores to service_role;

-- Respostas e dias de estudo dos alunos pedidos (por e-mail), em linhas enxutas, para os relatórios.
-- Só o servidor chama (a página /painel pede ao servidor, que confere se quem pede é dono ou gestor da turma).
create or replace function public.painel_docs(p_emails text[], p_desde timestamptz default null)
returns table (email text, colecao text, id text, dados jsonb)
language sql stable security definer set search_path = public as $$
  select lower(u.email)::text, d.colecao, d.id,
         case when d.colecao = 'respostas'
              then jsonb_build_object('banco', d.dados->'banco', 'n', d.dados->'n', 'tema', d.dados->'tema', 'acertou', d.dados->'acertou',
                                      'primeira', d.dados->'primeira', 'tentativas', d.dados->'tentativas', 'em', d.dados->'em', 'dominada', d.dados->'dominada')
              else jsonb_build_object('feitas', d.dados->'feitas', 'certas', d.dados->'certas', 'uso', d.dados->'uso', 'porBanco', d.dados->'porBanco') end
    from docs d join auth.users u on u.id = d.user_id
   where lower(u.email) = any (p_emails)
     and d.colecao in ('respostas', 'dias')
     and (p_desde is null or (d.colecao = 'respostas' and d.dados->>'em' >= to_char(p_desde at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS'))
                          or (d.colecao = 'dias' and d.id >= to_char(p_desde, 'YYYY-MM-DD')))
   order by 1, 2, 3
$$;
revoke all on function public.painel_docs(text[], timestamptz) from public, anon, authenticated;
grant execute on function public.painel_docs(text[], timestamptz) to service_role;

-- Quando cada aluno criou a conta e entrou pela última vez (para o painel).
create or replace function public.painel_contas(p_emails text[])
returns table (email text, criado timestamptz, ultimo_login timestamptz)
language sql stable security definer set search_path = public as $$
  select lower(u.email)::text, u.created_at, u.last_sign_in_at from auth.users u where lower(u.email) = any (p_emails)
$$;
revoke all on function public.painel_contas(text[]) from public, anon, authenticated;
grant execute on function public.painel_contas(text[]) to service_role;
