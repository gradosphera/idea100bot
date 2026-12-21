// ============================================
// Старые типы (для обратной совместимости)
// ============================================

export type Platform = 'web' | 'telegram' | 'max'

export type LegacyPlatform = 'telegram' | 'max'

export type UserRole = 'user' | 'admin'

export type PostStatus = 'open' | 'in_progress' | 'done' | 'declined'

export type PostType = 'suggestion' | 'bug'

export interface SupabaseUser {
  id: string
  platform: LegacyPlatform
  external_id: string
  username: string | null
  first_name: string
  last_name: string | null
  photo_url: string | null
  ton_wallet_address: string | null
  ton_wallet_raw: string | null
  wallet_linked_at: string | null
  role: UserRole
  created_at: string
}

export interface Post {
  id: string
  author_id: string
  type: PostType
  status: PostStatus
  title: string
  description: string
  votes_count: number
  comments_count: number
  blago_reward_sent: boolean
  created_at: string
  author?: {
    id: string
    first_name: string
    username: string | null
    photo_url: string | null
  }
}

export interface Vote {
  post_id: string
  user_id: string
  created_at: string
}

export interface Comment {
  id: string
  post_id: string
  author_id: string
  body: string
  is_official: boolean
  created_at: string
  author?: {
    id: string
    first_name: string
    username: string | null
    photo_url: string | null
  }
}

// ============================================
// Новые типы для initiatives
// ============================================

export type InitiativeTrack = 'routes' | 'blagoustroystvo' | 'events' | 'infopolicy'
export type InitiativePlatform = 'web' | 'telegram' | 'max'

export interface AuthResponse {
  user_id: string
  external_id: string
  platform: LegacyPlatform
  username: string | null
  first_name: string
  last_name: string | null
  photo_url: string | null
  is_admin: boolean
  start_param: string | undefined
  mini_app_url: string
}
