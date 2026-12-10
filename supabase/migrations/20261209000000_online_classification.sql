create table public.online_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 3 and 24),
  rating integer not null default 1200 check (rating >= 0),
  rated_games integer not null default 0 check (rated_games >= 0)
);

create index online_profiles_ranking_idx
  on public.online_profiles (rating desc, rated_games desc, id) where rated_games > 0;

create table public.online_rated_games (
  id uuid primary key,
  white_id uuid not null references public.online_profiles(id) on delete cascade,
  black_id uuid not null references public.online_profiles(id) on delete cascade,
  score text not null check (score in ('w', 'b', 'draw')),
  pgn text not null,
  white_rating integer not null,
  black_rating integer not null,
  white_change integer not null,
  black_change integer not null,
  played_at timestamptz not null default now(),
  check (white_id <> black_id)
);

alter table public.online_profiles enable row level security;
alter table public.online_rated_games enable row level security;

revoke all on public.online_profiles, public.online_rated_games from anon, authenticated;
grant select, insert, update on public.online_profiles to service_role;
grant select, insert on public.online_rated_games to service_role;

create function public.rate_online_game(
  game_id uuid,
  white_player uuid,
  black_player uuid,
  game_score text,
  game_pgn text
) returns table (white_rating integer, black_rating integer, white_change integer, black_change integer)
language plpgsql
set search_path = ''
as $$
declare
  prior_white integer;
  prior_black integer;
  new_white integer;
  new_black integer;
  actual numeric;
  delta integer;
  existing public.online_rated_games%rowtype;
begin
  if white_player is null or black_player is null or white_player = black_player
    or game_score is null or game_score not in ('w', 'b', 'draw') then
    raise exception 'Resultado inválido';
  end if;

  perform p.id from public.online_profiles p
    where p.id in (white_player, black_player)
    order by p.id for update;

  select g.* into existing from public.online_rated_games g where g.id = game_id;
  if found then
    if existing.white_id <> white_player or existing.black_id <> black_player or existing.score <> game_score then
      raise exception 'La partida ya tiene un resultado distinto';
    end if;
    return query select existing.white_rating, existing.black_rating, existing.white_change, existing.black_change;
    return;
  end if;

  select p.rating into prior_white from public.online_profiles p where p.id = white_player;
  select p.rating into prior_black from public.online_profiles p where p.id = black_player;
  if prior_white is null or prior_black is null then
    raise exception 'Falta un perfil';
  end if;

  actual := case game_score when 'w' then 1 when 'b' then 0 else 0.5 end;
  delta := round(32 * (actual - 1 / (1 + power(10::numeric, (prior_black - prior_white) / 400.0))));
  new_white := greatest(0, prior_white + delta);
  new_black := greatest(0, prior_black - delta);

  insert into public.online_rated_games
    (id, white_id, black_id, score, pgn, white_rating, black_rating, white_change, black_change)
  values (game_id, white_player, black_player, game_score, game_pgn,
    new_white, new_black, new_white - prior_white, new_black - prior_black);

  update public.online_profiles
    set rating = new_white, rated_games = rated_games + 1 where id = white_player;
  update public.online_profiles
    set rating = new_black, rated_games = rated_games + 1 where id = black_player;

  return query select new_white, new_black, new_white - prior_white, new_black - prior_black;
end;
$$;

revoke all on function public.rate_online_game(uuid, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.rate_online_game(uuid, uuid, uuid, text, text) to service_role;
