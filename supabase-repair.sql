-- БЕЗОПАСНОЕ ВОССТАНОВЛЕНИЕ ПРАВ ДЛЯ НОВОГО ГОРИЗОНТА
-- Не удаляет таблицы, аккаунты, сообщения или файлы. Можно выполнять повторно.

grant usage on schema public to anon, authenticated;

-- Доступ к таблицам выдаётся ролям Supabase, а фактические строки
-- по-прежнему ограничиваются включёнными выше RLS-политиками.
grant select on public.nh_profiles, public.nh_news, public.nh_crew, public.nh_pages,
  public.nh_dossiers, public.nh_clues, public.nh_articles, public.nh_community_moods,
  public.nh_paint_messages to anon, authenticated;

grant insert, update, delete on public.nh_profiles, public.nh_articles,
  public.nh_community_moods, public.nh_paint_messages, public.nh_friendships,
  public.nh_friend_requests, public.nh_private_messages, public.nh_clues,
  public.nh_news, public.nh_crew, public.nh_pages, public.nh_admin_notifications
  to authenticated;

grant insert, update on public.nh_profiles to authenticated;

grant select on public.nh_friendships, public.nh_friend_requests,
  public.nh_private_messages, public.nh_admin_notifications to authenticated;

grant usage, select on all sequences in schema public to authenticated;

-- Проверяем, что основные таблицы и колонки для профиля/чата существуют.
do $$
begin
  if to_regclass('public.nh_profiles') is null then raise exception 'Не найдена таблица public.nh_profiles. Выполните сначала supabase-setup.sql'; end if;
  if to_regclass('public.nh_paint_messages') is null then raise exception 'Не найдена таблица public.nh_paint_messages. Выполните сначала supabase-setup.sql'; end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='nh_profiles' and column_name='bio') then
    alter table public.nh_profiles add column bio text not null default '';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='nh_profiles' and column_name='avatar_url') then
    alter table public.nh_profiles add column avatar_url text;
  end if;
end $$;

-- Проверяем/создаём нужные Storage buckets для чата и аватаров.
insert into storage.buckets(id,name,public,file_size_limit) values
 ('nh-paint-uploads','nh-paint-uploads',true,8388608),
 ('nh-avatars','nh-avatars',true,5242880),
 ('nh-article-media','nh-article-media',true,15728640)
on conflict (id) do update set public=true;

-- Публичное чтение файлов; загрузка доступна только в личную папку
-- авторизованного пользователя.
drop policy if exists "nh uploads public read" on storage.objects;
create policy "nh uploads public read" on storage.objects for select
  using (bucket_id in ('nh-paint-uploads','nh-avatars','nh-article-media'));
drop policy if exists "nh users upload own media" on storage.objects;
create policy "nh users upload own media" on storage.objects for insert to authenticated
  with check (bucket_id in ('nh-paint-uploads','nh-avatars','nh-article-media')
  and (storage.foldername(name))[1]=auth.uid()::text);
