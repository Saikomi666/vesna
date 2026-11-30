-- НОВЫЙ ГОРИЗОНТ / SQL SETUP
-- Запустите весь файл в Supabase SQL Editor.
create extension if not exists pgcrypto;

-- Профиль: нужен для отображения никнейма в чате и карточках улик.
create table if not exists public.nh_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null,
  created_at timestamptz not null default now()
);
alter table public.nh_profiles enable row level security;
drop policy if exists "profiles are public" on public.nh_profiles;
create policy "profiles are public" on public.nh_profiles for select using (true);
drop policy if exists "user inserts own profile" on public.nh_profiles;
create policy "user inserts own profile" on public.nh_profiles for insert with check (auth.uid() = id);
drop policy if exists "user updates own profile" on public.nh_profiles;
create policy "user updates own profile" on public.nh_profiles for update using (auth.uid() = id) with check (auth.uid() = id);

create or replace function public.nh_handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.nh_profiles(id,nickname)
  values(new.id, coalesce(new.raw_user_meta_data->>'nickname', split_part(new.email,'@',1)))
  on conflict(id) do nothing;
  return new;
end; $$;
drop trigger if exists nh_auth_user_created on auth.users;
create trigger nh_auth_user_created after insert on auth.users for each row execute procedure public.nh_handle_new_user();

create table if not exists public.nh_news (
 id uuid primary key default gen_random_uuid(), author_id uuid not null references auth.users(id),
 title text not null, body text not null, excerpt text, image_urls text[] not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.nh_crew (
 id uuid primary key default gen_random_uuid(), name text not null, image_url text, height text, weight text, role text, song_url text, sort_order integer not null default 0, created_at timestamptz not null default now()
);
create table if not exists public.nh_pages (
 slug text primary key, title text not null, body text not null default '', updated_by uuid references auth.users(id), updated_at timestamptz not null default now()
);
create table if not exists public.nh_dossiers (
 id uuid primary key default gen_random_uuid(), title text not null, body text not null, unlocked_by uuid references auth.users(id), unlocked_by_nickname text, created_at timestamptz not null default now()
);
create table if not exists public.nh_clues (
 id uuid primary key default gen_random_uuid(), title text not null, body text not null, author_id uuid references auth.users(id), author_nickname text, dossier_id uuid references public.nh_dossiers(id) on delete cascade, created_at timestamptz not null default now()
);
create table if not exists public.nh_access_codes (
 id uuid primary key default gen_random_uuid(), code_hash text not null, title text not null, body text not null, is_active boolean not null default true, created_at timestamptz not null default now()
);

-- Admin определяется только по защищённому app_metadata.role, который нельзя назначить из браузера.
create or replace function public.nh_is_admin()
returns boolean language sql stable security definer set search_path=public as $$
 select coalesce((auth.jwt()->'app_metadata'->>'role') = 'admin', false);
$$;

alter table public.nh_news enable row level security;
drop policy if exists "public reads news" on public.nh_news;
create policy "public reads news" on public.nh_news for select using (true);
drop policy if exists "admin manages news" on public.nh_news;
create policy "admin manages news" on public.nh_news for all using (public.nh_is_admin()) with check (public.nh_is_admin());

alter table public.nh_crew enable row level security;
drop policy if exists "public reads crew" on public.nh_crew;
create policy "public reads crew" on public.nh_crew for select using (true);
drop policy if exists "admin manages crew" on public.nh_crew;
create policy "admin manages crew" on public.nh_crew for all using (public.nh_is_admin()) with check (public.nh_is_admin());

alter table public.nh_pages enable row level security;
drop policy if exists "public reads pages" on public.nh_pages;
create policy "public reads pages" on public.nh_pages for select using (true);
drop policy if exists "admin manages pages" on public.nh_pages;
create policy "admin manages pages" on public.nh_pages for all using (public.nh_is_admin()) with check (public.nh_is_admin());

alter table public.nh_dossiers enable row level security;
drop policy if exists "public reads dossiers" on public.nh_dossiers;
create policy "public reads dossiers" on public.nh_dossiers for select using (true);

alter table public.nh_clues enable row level security;
drop policy if exists "public reads clues" on public.nh_clues;
create policy "public reads clues" on public.nh_clues for select using (true);
drop policy if exists "authenticated adds clues" on public.nh_clues;
create policy "authenticated adds clues" on public.nh_clues for insert to authenticated with check (auth.uid() = author_id and dossier_id is null);

alter table public.nh_access_codes enable row level security;
drop policy if exists "admin reads access codes" on public.nh_access_codes;
create policy "admin reads access codes" on public.nh_access_codes for select using (public.nh_is_admin());
drop policy if exists "admin updates access codes" on public.nh_access_codes;
create policy "admin updates access codes" on public.nh_access_codes for update using (public.nh_is_admin()) with check (public.nh_is_admin());

-- Коды не выдаются клиенту. Проверка и публикация досье выполняются одной серверной транзакцией.
create or replace function public.nh_admin_create_code(p_code text, p_title text, p_body text)
returns jsonb language plpgsql security definer set search_path=public, extensions as $$
begin
 if not public.nh_is_admin() then raise exception 'admin only'; end if;
 if length(trim(coalesce(p_code,''))) < 3 or length(trim(coalesce(p_title,''))) < 1 or length(trim(coalesce(p_body,''))) < 1 then raise exception 'invalid input'; end if;
 insert into public.nh_access_codes(code_hash,title,body) values(crypt(trim(p_code),gen_salt('bf')),trim(p_title),trim(p_body));
 return jsonb_build_object('ok',true);
end; $$;
revoke all on function public.nh_admin_create_code(text,text,text) from public;
grant execute on function public.nh_admin_create_code(text,text,text) to authenticated;

create or replace function public.nh_redeem_code(p_code text)
returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare c public.nh_access_codes%rowtype; d public.nh_dossiers%rowtype; nick text;
begin
 if auth.uid() is null then return jsonb_build_object('ok',false); end if;
 select * into c from public.nh_access_codes where is_active and code_hash=crypt(trim(coalesce(p_code,'')),code_hash) limit 1;
 if c.id is null then return jsonb_build_object('ok',false); end if;
 select nickname into nick from public.nh_profiles where id=auth.uid();
 insert into public.nh_dossiers(title,body,unlocked_by,unlocked_by_nickname) values(c.title,c.body,auth.uid(),nick) returning * into d;
 insert into public.nh_clues(title,body,author_id,author_nickname,dossier_id) values(d.title,d.body,auth.uid(),coalesce(nick,'СИСТЕМА'),d.id);
 update public.nh_access_codes set is_active=false where id=c.id;
 return jsonb_build_object('ok',true,'dossier_id',d.id);
end; $$;
revoke all on function public.nh_redeem_code(text) from public;
grant execute on function public.nh_redeem_code(text) to authenticated;

-- Включаем realtime для обновлений улик, новостей, экипажа и чата.
do $$ begin
  alter publication supabase_realtime add table public.nh_news;
exception when duplicate_object then null; when others then null; end $$;
do $$ begin alter publication supabase_realtime add table public.nh_clues; exception when duplicate_object then null; when others then null; end $$;
do $$ begin alter publication supabase_realtime add table public.nh_crew; exception when duplicate_object then null; when others then null; end $$;
do $$ begin alter publication supabase_realtime add table public.nh_pages; exception when duplicate_object then null; when others then null; end $$;

-- ПОСЛЕ СОЗДАНИЯ АККАУНТА АДМИНИСТРАТОРА назначьте роль из SQL Editor:
-- update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data,'{}'::jsonb) || '{"role":"admin"}'::jsonb where email='ВАШ_EMAIL';
-- Затем выйдите и войдите в сайт заново.


-- Публичное чтение файлов сайта, загрузка/удаление — только администратору.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('nh-media','nh-media',true,15728640,array['image/png','image/jpeg','image/webp','image/gif','audio/mpeg','audio/mp3','audio/wav','audio/ogg','audio/mp4','audio/aac'])
on conflict(id) do update set public=true,file_size_limit=15728640;
drop policy if exists "nh media public read" on storage.objects;
create policy "nh media public read" on storage.objects for select using (bucket_id='nh-media');
drop policy if exists "nh media admin upload" on storage.objects;
create policy "nh media admin upload" on storage.objects for insert to authenticated with check (bucket_id='nh-media' and public.nh_is_admin());
drop policy if exists "nh media admin update" on storage.objects;
create policy "nh media admin update" on storage.objects for update to authenticated using (bucket_id='nh-media' and public.nh_is_admin()) with check (bucket_id='nh-media' and public.nh_is_admin());
drop policy if exists "nh media admin delete" on storage.objects;
create policy "nh media admin delete" on storage.objects for delete to authenticated using (bucket_id='nh-media' and public.nh_is_admin());

-- Дополнительная схема для сохранения ПОЛНОГО исходного функционала сайта:
-- личные профили, публикации, Paint Chat с рисованием/стикерами, друзья и личные сообщения.
alter table public.nh_profiles add column if not exists avatar_url text;
alter table public.nh_profiles add column if not exists bio text not null default '';

create table if not exists public.nh_articles (
 id uuid primary key default gen_random_uuid(), author_id uuid not null references auth.users(id) on delete cascade,
 author_nickname text, section text, title text not null, body text not null, excerpt text,
 excerpt_limit integer default 140, image_urls text[] not null default '{}', cover_image_url text, audio_url text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.nh_community_moods (
 user_id uuid primary key references auth.users(id) on delete cascade, mood_level integer not null check(mood_level between 1 and 6), updated_at timestamptz not null default now()
);
create table if not exists public.nh_paint_messages (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 nickname text, content text not null, message_type text not null default 'text', color text,
 formatting jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create table if not exists public.nh_friendships (
 user_id uuid not null references auth.users(id) on delete cascade,
 friend_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(), primary key(user_id,friend_id), check(user_id<>friend_id)
);
create table if not exists public.nh_friend_requests (
 id uuid primary key default gen_random_uuid(), sender_id uuid not null references auth.users(id) on delete cascade,
 receiver_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','accepted','rejected')),
 created_at timestamptz not null default now(), unique(sender_id,receiver_id), check(sender_id<>receiver_id)
);
create table if not exists public.nh_private_messages (
 id uuid primary key default gen_random_uuid(), sender_id uuid not null references auth.users(id) on delete cascade,
 receiver_id uuid not null references auth.users(id) on delete cascade, content text not null,
 is_read boolean not null default false, created_at timestamptz not null default now()
);
create table if not exists public.nh_admin_notifications (
 id uuid primary key default gen_random_uuid(), title text not null, body text not null,
 author_id uuid references auth.users(id) on delete set null, created_at timestamptz not null default now()
);

alter table public.nh_articles enable row level security;
drop policy if exists "nh articles public read" on public.nh_articles;
create policy "nh articles public read" on public.nh_articles for select using (true);
drop policy if exists "nh articles own insert" on public.nh_articles;
create policy "nh articles own insert" on public.nh_articles for insert to authenticated with check (auth.uid()=author_id);
drop policy if exists "nh articles own update" on public.nh_articles;
create policy "nh articles own update" on public.nh_articles for update to authenticated using (auth.uid()=author_id or public.nh_is_admin()) with check (auth.uid()=author_id or public.nh_is_admin());
drop policy if exists "nh articles own delete" on public.nh_articles;
create policy "nh articles own delete" on public.nh_articles for delete to authenticated using (auth.uid()=author_id or public.nh_is_admin());

alter table public.nh_community_moods enable row level security;
drop policy if exists "nh moods public read" on public.nh_community_moods;
create policy "nh moods public read" on public.nh_community_moods for select using (true);
drop policy if exists "nh moods own write" on public.nh_community_moods;
create policy "nh moods own write" on public.nh_community_moods for all to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);

alter table public.nh_paint_messages enable row level security;
drop policy if exists "nh paint public read" on public.nh_paint_messages;
create policy "nh paint public read" on public.nh_paint_messages for select using (true);
drop policy if exists "nh paint own insert" on public.nh_paint_messages;
create policy "nh paint own insert" on public.nh_paint_messages for insert to authenticated with check (auth.uid()=user_id);
drop policy if exists "nh paint own update" on public.nh_paint_messages;
create policy "nh paint own update" on public.nh_paint_messages for update to authenticated using (auth.uid()=user_id or public.nh_is_admin()) with check (auth.uid()=user_id or public.nh_is_admin());
drop policy if exists "nh paint own delete" on public.nh_paint_messages;
create policy "nh paint own delete" on public.nh_paint_messages for delete to authenticated using (auth.uid()=user_id or public.nh_is_admin());

alter table public.nh_friendships enable row level security;
drop policy if exists "nh friendships own read" on public.nh_friendships;
create policy "nh friendships own read" on public.nh_friendships for select to authenticated using (auth.uid()=user_id or auth.uid()=friend_id);
drop policy if exists "nh friendships own insert" on public.nh_friendships;
create policy "nh friendships own insert" on public.nh_friendships for insert to authenticated with check (auth.uid()=user_id);
drop policy if exists "nh friendships own delete" on public.nh_friendships;
create policy "nh friendships own delete" on public.nh_friendships for delete to authenticated using (auth.uid()=user_id);

alter table public.nh_friend_requests enable row level security;
drop policy if exists "nh requests participant read" on public.nh_friend_requests;
create policy "nh requests participant read" on public.nh_friend_requests for select to authenticated using (auth.uid()=sender_id or auth.uid()=receiver_id);
drop policy if exists "nh requests sender insert" on public.nh_friend_requests;
create policy "nh requests sender insert" on public.nh_friend_requests for insert to authenticated with check (auth.uid()=sender_id);
drop policy if exists "nh requests receiver update" on public.nh_friend_requests;
create policy "nh requests receiver update" on public.nh_friend_requests for update to authenticated using (auth.uid()=receiver_id) with check (auth.uid()=receiver_id);

create or replace function public.nh_accept_friend_request()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.status='accepted' and old.status is distinct from new.status then
  insert into public.nh_friendships(user_id,friend_id) values(new.sender_id,new.receiver_id) on conflict do nothing;
  insert into public.nh_friendships(user_id,friend_id) values(new.receiver_id,new.sender_id) on conflict do nothing;
 end if;
 return new;
end; $$;
drop trigger if exists nh_friend_request_accepted on public.nh_friend_requests;
create trigger nh_friend_request_accepted after update of status on public.nh_friend_requests for each row execute function public.nh_accept_friend_request();

alter table public.nh_private_messages enable row level security;
drop policy if exists "nh private messages participants read" on public.nh_private_messages;
create policy "nh private messages participants read" on public.nh_private_messages for select to authenticated using (auth.uid()=sender_id or auth.uid()=receiver_id);
drop policy if exists "nh private messages sender insert" on public.nh_private_messages;
create policy "nh private messages sender insert" on public.nh_private_messages for insert to authenticated with check (auth.uid()=sender_id);
drop policy if exists "nh private messages receiver update" on public.nh_private_messages;
create policy "nh private messages receiver update" on public.nh_private_messages for update to authenticated using (auth.uid()=receiver_id) with check (auth.uid()=receiver_id);

alter table public.nh_admin_notifications enable row level security;
drop policy if exists "nh notices public read" on public.nh_admin_notifications;
create policy "nh notices public read" on public.nh_admin_notifications for select to authenticated using (true);
drop policy if exists "nh notices admin insert" on public.nh_admin_notifications;
create policy "nh notices admin insert" on public.nh_admin_notifications for insert to authenticated with check (public.nh_is_admin());

-- Собственные хранилища для аватаров, медиа статей и Paint Chat.
insert into storage.buckets(id,name,public,file_size_limit) values
 ('nh-paint-uploads','nh-paint-uploads',true,8388608),
 ('nh-avatars','nh-avatars',true,5242880),
 ('nh-article-media','nh-article-media',true,15728640)
on conflict(id) do update set public=true;
drop policy if exists "nh uploads public read" on storage.objects;
create policy "nh uploads public read" on storage.objects for select using (bucket_id in ('nh-paint-uploads','nh-avatars','nh-article-media'));
drop policy if exists "nh users upload own media" on storage.objects;
create policy "nh users upload own media" on storage.objects for insert to authenticated with check (bucket_id in ('nh-paint-uploads','nh-avatars','nh-article-media') and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "nh users update own media" on storage.objects;
create policy "nh users update own media" on storage.objects for update to authenticated using (bucket_id in ('nh-paint-uploads','nh-avatars','nh-article-media') and ((storage.foldername(name))[1]=auth.uid()::text or public.nh_is_admin())) with check (bucket_id in ('nh-paint-uploads','nh-avatars','nh-article-media') and ((storage.foldername(name))[1]=auth.uid()::text or public.nh_is_admin()));
drop policy if exists "nh users delete own media" on storage.objects;
create policy "nh users delete own media" on storage.objects for delete to authenticated using (bucket_id in ('nh-paint-uploads','nh-avatars','nh-article-media') and ((storage.foldername(name))[1]=auth.uid()::text or public.nh_is_admin()));

-- Realtime для живого Paint Chat, личных сообщений и настроений.
do $$ begin alter publication supabase_realtime add table public.nh_paint_messages; exception when duplicate_object then null; when others then null; end $$;
do $$ begin alter publication supabase_realtime add table public.nh_private_messages; exception when duplicate_object then null; when others then null; end $$;
do $$ begin alter publication supabase_realtime add table public.nh_friend_requests; exception when duplicate_object then null; when others then null; end $$;
do $$ begin alter publication supabase_realtime add table public.nh_community_moods; exception when duplicate_object then null; when others then null; end $$;

-- НОВЫЙ ГОРИЗОНТ: дополнительные поля и строгие права.
alter table public.nh_pages add column if not exists image_urls text[] not null default '{}';

-- Новости создаёт и редактирует только администратор.
drop policy if exists "nh articles own insert" on public.nh_articles;
drop policy if exists "nh articles own update" on public.nh_articles;
drop policy if exists "nh articles own delete" on public.nh_articles;
drop policy if exists "nh admin manages articles" on public.nh_articles;
create policy "nh admin manages articles" on public.nh_articles
for all to authenticated using (public.nh_is_admin()) with check (public.nh_is_admin());

-- Улики доступны для чтения всем, добавление — только вошедшим участникам.
drop policy if exists "authenticated adds clues" on public.nh_clues;
drop policy if exists "nh authenticated adds clues" on public.nh_clues;
create policy "nh authenticated adds clues" on public.nh_clues
for insert to authenticated with check (auth.uid() = author_id and dossier_id is null);

do $$ begin alter publication supabase_realtime add table public.nh_dossiers; exception when duplicate_object then null; when others then null; end $$;

-- Безопасное одноразовое погашение кода: блокируем строку на время транзакции.
create or replace function public.nh_redeem_code(p_code text)
returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare
  c public.nh_access_codes%rowtype;
  d public.nh_dossiers%rowtype;
  nick text;
begin
  if auth.uid() is null then return jsonb_build_object('ok',false); end if;
  select * into c
  from public.nh_access_codes
  where is_active and code_hash=crypt(trim(coalesce(p_code,'')),code_hash)
  limit 1
  for update;
  if c.id is null then return jsonb_build_object('ok',false); end if;

  update public.nh_access_codes set is_active=false where id=c.id and is_active;
  if not found then return jsonb_build_object('ok',false); end if;

  select nickname into nick from public.nh_profiles where id=auth.uid();
  insert into public.nh_dossiers(title,body,unlocked_by,unlocked_by_nickname)
  values(c.title,c.body,auth.uid(),nick) returning * into d;
  insert into public.nh_clues(title,body,author_id,author_nickname,dossier_id)
  values(d.title,d.body,auth.uid(),coalesce(nick,'СИСТЕМА'),d.id);
  return jsonb_build_object('ok',true,'dossier_id',d.id);
end;
$$;
revoke all on function public.nh_redeem_code(text) from public;
grant execute on function public.nh_redeem_code(text) to authenticated;
