import { supabase } from './client'
import type { InitiativeTrack } from '../config/tracks'

// ============================================
// Типы
// ============================================

export type InitiativeStage = 'pre_forum' | 'forum_offline' | 'post_forum'
export type InitiativeModeratorStatus = 'pending' | 'approved' | 'rejected'
export type InitiativeRewardStatus = 'none' | 'eligible' | 'sent'
export type Platform = 'web' | 'telegram' | 'max'

export interface Initiative {
  id: number
  external_uid: string
  stage: InitiativeStage
  track: InitiativeTrack
  title: string
  location_audience: string
  expected_result: string | null
  target_quarter_start: number | null
  target_quarter_end: number | null
  moderator_status: InitiativeModeratorStatus
  ton_wallet: string | null
  reward_status: InitiativeRewardStatus
  platform: string
  author_name: string | null
  user_id: string | null
  votes_count?: number
  comments_count?: number
  created_at: string
}

export interface InitiativeVote {
  id: string
  initiative_id: number
  voter_key: string
  platform: string
  ton_wallet: string | null
  created_at: string
}

export interface InitiativeComment {
  id: string
  initiative_id: number
  author_key: string
  author_name: string
  platform: string
  body: string
  is_official: boolean
  created_at: string
}

export interface BotUser {
  user_key: string
  platform: string
  external_id: string
  first_name: string | null
  last_name: string | null
  username: string | null
  ton_wallet: string | null
  role: string
  updated_at: string
}

export interface InitiativeDetail {
  initiative: Initiative
  comments: InitiativeComment[]
}

// ============================================
// Список инициатив
// ============================================

const PAGE_SIZE = 20

export async function listInitiatives(
  track?: InitiativeTrack,
  _sort: 'rating' | 'newest' = 'rating',
  query = '',
  limit: number = PAGE_SIZE,
  cursor?: string,
): Promise<{ items: Initiative[]; total: number; next_cursor?: string }> {
  let queryBuilder = supabase
    .from('initiatives')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)

  if (cursor) {
    queryBuilder = queryBuilder.gte('created_at', cursor)
  }

  if (track) {
    queryBuilder = queryBuilder.eq('track', track)
  }

  // Фильтр по модерации — не показываем отклонённые
  queryBuilder = queryBuilder.neq('moderator_status', 'rejected')

  if (query) {
    queryBuilder = queryBuilder.ilike('title', `%${query}%`)
  }

  const { data: initData, error } = await queryBuilder

  if (error) throw error

  const items = (initData || []) as Initiative[]

  return {
    items,
    total: items.length,
    next_cursor: items.length > 0 ? items[items.length - 1].created_at : undefined,
  }
}

// ============================================
// Детальная информация
// ============================================

export async function getInitiative(id: number): Promise<InitiativeDetail> {
  // Use .select().eq() without .single() — proxy may return array
  const { data: initArr, error: initError } = await supabase
    .from('initiatives')
    .select('*')
    .eq('id', id)

  if (initError) throw initError

  const initiative = (initArr || [])[0]
  if (!initiative) {
    throw new Error('Инициатива не найдена')
  }

  const { data: comments, error: commentsError } = await supabase
    .from('initiative_comments')
    .select('*')
    .eq('initiative_id', id)
    .order('created_at', { ascending: true })

  if (commentsError) throw commentsError

  return {
    initiative: initiative as Initiative,
    comments: (comments || []) as InitiativeComment[],
  }
}

// ============================================
// Создание инициативы
// ============================================

export async function createInitiative(
  data: {
    track: InitiativeTrack
    title: string
    location_audience: string
    expected_result: string | null
    target_quarter_start: number | null
    target_quarter_end: number | null
  },
  userKey: string,
  platform: Platform,
  authorName?: string,
): Promise<Initiative> {
  const { data: inserted, error } = await supabase
    .from('initiatives')
    .insert({
      ...data,
      user_id: userKey,
      platform,
      author_name: authorName || null,
      stage: 'post_forum',
      moderator_status: 'approved',
      external_uid: crypto.randomUUID(),
    })
    .select()
    .single()

  if (error) throw error
  return inserted as Initiative
}

// ============================================
// Голосование
// ============================================

export async function toggleVote(
  initiativeId: number,
  voterKey: string,
  platform: Platform,
  tonWallet?: string,
): Promise<void> {
  console.log('[toggleVote] checking existing vote:', { initiativeId, voterKey })

  // Проверяем, есть ли уже голос — используем .select().filter() вместо .single()
  // т.к. maybeSingle может не работать через прокси
  const { data: existingArr, error } = await supabase
    .from('initiative_votes')
    .select('id')
    .eq('initiative_id', initiativeId)
    .eq('voter_key', voterKey)

  if (error) {
    console.error('[toggleVote] query error:', error)
    throw error
  }

  const existing = existingArr && existingArr.length > 0 ? existingArr[0] : null
  console.log('[toggleVote] existing vote:', existing)

  if (existing) {
    // Удаляем существующий голос (отмена)
    const { error: deleteError } = await supabase
      .from('initiative_votes')
      .delete()
      .eq('id', existing.id)
    if (deleteError) {
      console.error('[toggleVote] delete error:', deleteError)
      throw deleteError
    }
    console.log('[toggleVote] vote removed')
  } else {
    // Создаём новый голос
    const { error: insertError } = await supabase
      .from('initiative_votes')
      .insert({
        initiative_id: initiativeId,
        voter_key: voterKey,
        platform,
        ton_wallet: tonWallet || null,
      })
    if (insertError) {
      console.error('[toggleVote] insert error:', insertError)
      throw insertError
    }
    console.log('[toggleVote] vote created')
  }
}

// ============================================
// Комментарии
// ============================================

export async function addComment(
  initiativeId: number,
  authorKey: string,
  authorName: string,
  body: string,
  platform: Platform,
  isOfficial = false,
): Promise<InitiativeComment> {
  const { data, error } = await supabase
    .from('initiative_comments')
    .insert({
      initiative_id: initiativeId,
      author_key: authorKey,
      author_name: authorName,
      platform,
      body,
      is_official: isOfficial,
    })
    .select()
    .single()

  if (error) throw error
  return data as InitiativeComment
}

// ============================================
// Поиск дублей
// ============================================

export async function checkDuplicate(title: string): Promise<Initiative[]> {
  if (title.length < 4) return []

  const words = title.match(/\w{4,}/g)
  if (!words || words.length === 0) return []

  const { data, error } = await supabase
    .from('initiatives')
    .select('*')
    .neq('moderator_status', 'rejected')
    .limit(5)

  if (error) return []

  const items = (data || []) as Initiative[]
  return items.filter((init) =>
    words.some((word) => init.title.toLowerCase().includes(word.toLowerCase()))
  )
}

// ============================================
// Bot Users
// ============================================

export async function upsertBotUser(
  userKey: string,
  platform: Platform,
  data: {
    external_id: string
    first_name?: string
    last_name?: string
    username?: string
  },
): Promise<BotUser> {
  const { data: inserted, error } = await supabase
    .from('bot_users')
    .upsert(
      {
        user_key: userKey,
        platform,
        ...data,
      },
      { onConflict: 'user_key' }
    )
    .select()
    .single()

  if (error) throw error
  return inserted as BotUser
}

// ============================================
// Привязка кошелька
// ============================================

export async function linkWallet(
  userKey: string,
  walletAddress: string,
): Promise<void> {
  // Обновляем кошелёк в bot_users
  await supabase
    .from('bot_users')
    .update({ ton_wallet: walletAddress })
    .eq('user_key', userKey)

  // Обновляем кошелёк во всех инициативах этого пользователя
  await supabase
    .from('initiatives')
    .update({
      ton_wallet: walletAddress,
      reward_status: 'eligible',
    })
    .eq('user_id', userKey)
}
