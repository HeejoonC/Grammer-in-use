-- Grammar in Use 학습 도우미: 기기 간 동기화용 저장소
-- 앱은 테이블에 직접 접근하지 못하고(RLS, 정책 없음) giu_sync 함수로만 읽고 쓴다.
-- 데이터는 동기화 코드의 해시(space)로 구분되므로, 코드를 아는 기기만 자기 데이터를 볼 수 있다.

create table if not exists public.giu_units (
  space text not null,
  id text not null,
  title text not null default '',
  ord double precision not null default 0,
  sentences jsonb not null default '[]'::jsonb,
  deleted boolean not null default false,
  updated_at bigint not null default 0,
  server_at timestamptz not null default now(),
  primary key (space, id)
);

create table if not exists public.giu_progress (
  space text not null,
  sid text not null,
  star boolean not null default false,
  box integer not null default 0,
  due integer not null default 0,
  updated_at bigint not null default 0,
  server_at timestamptz not null default now(),
  primary key (space, sid)
);

create index if not exists giu_units_pull on public.giu_units (space, server_at);
create index if not exists giu_progress_pull on public.giu_progress (space, server_at);

alter table public.giu_units enable row level security;
alter table public.giu_progress enable row level security;

create or replace function public.giu_sync(
  p_code text,
  p_since timestamptz default null,
  p_units jsonb default '[]'::jsonb,
  p_progress jsonb default '[]'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_space text;
  v_now timestamptz := clock_timestamp();
  v_units jsonb := coalesce(p_units, '[]'::jsonb);
  v_progress jsonb := coalesce(p_progress, '[]'::jsonb);
begin
  if p_code is null or length(p_code) < 16 or length(p_code) > 64 then
    raise exception 'invalid sync code';
  end if;
  if jsonb_typeof(v_units) <> 'array' or jsonb_typeof(v_progress) <> 'array' then
    raise exception 'invalid payload';
  end if;
  if jsonb_array_length(v_units) > 300 or jsonb_array_length(v_progress) > 5000 then
    raise exception 'too many rows';
  end if;

  v_space := encode(sha256(convert_to(p_code, 'UTF8')), 'hex');

  -- 올라온 유닛: 더 최근에 고친 것만 반영
  insert into public.giu_units as t (space, id, title, ord, sentences, deleted, updated_at, server_at)
  select
    v_space,
    u->>'id',
    left(coalesce(u->>'title', ''), 300),
    coalesce((u->>'order')::double precision, 0),
    case when jsonb_typeof(u->'sentences') = 'array' then u->'sentences' else '[]'::jsonb end,
    coalesce((u->>'deleted')::boolean, false),
    coalesce((u->>'updatedAt')::bigint, 0),
    v_now
  from jsonb_array_elements(v_units) as u
  where length(u->>'id') between 1 and 64
    and length(u::text) < 300000
  on conflict (space, id) do update
    set title = excluded.title,
        ord = excluded.ord,
        sentences = excluded.sentences,
        deleted = excluded.deleted,
        updated_at = excluded.updated_at,
        server_at = excluded.server_at
    where excluded.updated_at > t.updated_at;

  -- 올라온 학습 기록
  insert into public.giu_progress as t (space, sid, star, box, due, updated_at, server_at)
  select
    v_space,
    p->>'sid',
    coalesce((p->>'star')::boolean, false),
    coalesce((p->>'box')::integer, 0),
    coalesce((p->>'due')::integer, 0),
    coalesce((p->>'updatedAt')::bigint, 0),
    v_now
  from jsonb_array_elements(v_progress) as p
  where length(p->>'sid') between 1 and 64
  on conflict (space, sid) do update
    set star = excluded.star,
        box = excluded.box,
        due = excluded.due,
        updated_at = excluded.updated_at,
        server_at = excluded.server_at
    where excluded.updated_at > t.updated_at;

  -- 지난 동기화 이후 다른 기기가 바꾼 것만 돌려준다
  return jsonb_build_object(
    'now', v_now,
    'units', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'title', title, 'order', ord, 'sentences', sentences,
        'deleted', deleted, 'updatedAt', updated_at))
      from public.giu_units
      where space = v_space and server_at <> v_now and (p_since is null or server_at > p_since)
    ), '[]'::jsonb),
    'progress', coalesce((
      select jsonb_agg(jsonb_build_object(
        'sid', sid, 'star', star, 'box', box, 'due', due, 'updatedAt', updated_at))
      from public.giu_progress
      where space = v_space and server_at <> v_now and (p_since is null or server_at > p_since)
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.giu_sync(text, timestamptz, jsonb, jsonb) from public;
grant execute on function public.giu_sync(text, timestamptz, jsonb, jsonb) to anon, authenticated;
