import { createClient } from '@supabase/supabase-js'
import { initialRating } from '../src/features/online/protocol.ts'
import type { MatchScore, PlayerSummary, RatingUpdate } from '../src/features/online/protocol.ts'

export type Identity = PlayerSummary & { id: string }
export type RankedResult = { id: string; white: string; black: string; score: MatchScore; pgn: string }

export interface OnlineStore {
  authenticate(token: string): Promise<Identity | null>
  leaderboard(): Promise<PlayerSummary[]>
  rate(match: RankedResult): Promise<RatingUpdate>
}

type ProfileRow = { display_name: string; rating: number; rated_games: number }
const columns = 'display_name,rating,rated_games'

function summarize(row: ProfileRow): PlayerSummary {
  return { name: row.display_name, rating: row.rating, played: row.rated_games }
}

export function createSupabaseStore(url: string, secretKey: string): OnlineStore {
  const supabase = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } })

  return {
    async authenticate(token) {
      const { data: { user }, error } = await supabase.auth.getUser(token)
      if (error || !user?.email_confirmed_at) return null

      const existing = await supabase.from('online_profiles').select(columns).eq('id', user.id).maybeSingle()
      if (existing.error) throw existing.error
      if (existing.data) return { id: user.id, ...summarize(existing.data) }

      const nickname: unknown = user.user_metadata?.nickname
      const cleaned = typeof nickname === 'string' ? nickname.trim().replace(/\s+/g, ' ') : ''
      const name = /^[\p{L}\p{N} _-]{3,24}$/u.test(cleaned) ? cleaned : `Jugador ${user.id.slice(0, 8)}`
      const created = await supabase.from('online_profiles').upsert(
        { id: user.id, display_name: name, rating: initialRating },
        { onConflict: 'id', ignoreDuplicates: true },
      )
      if (created.error) throw created.error
      const profile = await supabase.from('online_profiles').select(columns).eq('id', user.id).single()
      if (profile.error) throw profile.error
      return { id: user.id, ...summarize(profile.data) }
    },

    async leaderboard() {
      const { data, error } = await supabase.from('online_profiles').select(columns)
        .gt('rated_games', 0)
        .order('rating', { ascending: false })
        .order('rated_games', { ascending: false })
        .order('id')
        .limit(100)
      if (error) throw error
      return data.map(summarize)
    },

    async rate(match) {
      const { data, error } = await supabase.rpc('rate_online_game', {
        game_id: match.id,
        white_player: match.white,
        black_player: match.black,
        game_score: match.score,
        game_pgn: match.pgn,
      }).single<{
        white_rating: number
        black_rating: number
        white_change: number
        black_change: number
      }>()
      if (error) throw error
      return {
        w: { rating: data.white_rating, change: data.white_change },
        b: { rating: data.black_rating, change: data.black_change },
      }
    },
  }
}
