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
  upvotes_count?: number
  downvotes_count?: number
  comments_count?: number
  user_vote_value?: number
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
  author_photo_base64: string | null
  platform: string
  body: string
  is_official: boolean
  created_at: string
  reply_to?: {
    id: string
    author_name: string
    body: string
  } | null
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

const PAGE_SIZE = 10

export async function listInitiatives(
  track?: InitiativeTrack,
  _sort: 'rating' | 'newest' = 'rating',
  query = '',
  limit: number = PAGE_SIZE,
  offset: number = 0,
): Promise<{ items: Initiative[]; total: number; next_offset?: number }> {
  let queryBuilder = supabase
    .from('initiatives')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)
    .range(offset, offset + limit - 1)

  if (track) {
    queryBuilder = queryBuilder.eq('track', track)
  }

  // Показываем только одобренные инициативы
  queryBuilder = queryBuilder.eq('moderator_status', 'approved')

  if (query) {
    queryBuilder = queryBuilder.ilike('title', `%${query}%`)
  }

  const { data: initData, error } = await queryBuilder

  if (error) throw error

  const items = (initData || []) as Initiative[]

  // Get real total count with the same filters (no offset)
  let countBuilder = supabase
    .from('initiatives')
    .select('id', { count: 'exact' })

  if (track) {
    countBuilder = countBuilder.eq('track', track)
  }
  countBuilder = countBuilder.eq('moderator_status', 'approved')

  if (query) {
    countBuilder = countBuilder.ilike('title', `%${query}%`)
  }

  const { count, error: countError } = await countBuilder
  if (countError) {
    console.error('[listInitiatives] count query failed:', countError)
  }

  return {
    items,
    total: count ?? items.length,
    next_offset: items.length > 0 ? offset + items.length : undefined,
  }
}

// ============================================
// Идеи пользователя
// ============================================

export async function listUserInitiatives(
  userId: string,
  track?: InitiativeTrack,
): Promise<Initiative[]> {
  let queryBuilder = supabase
    .from('initiatives')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .neq('moderator_status', 'rejected')

  if (track) {
    queryBuilder = queryBuilder.eq('track', track)
  }

  const { data, error } = await queryBuilder

  if (error) throw error
  return (data || []) as Initiative[]
}

// ============================================
// Детальная информация
// ============================================

export async function getInitiative(
  id: number,
  voterKey?: string,
): Promise<InitiativeDetail> {
  // Use .select().eq() without .single() — proxy may return array
  const { data: initArr, error: initError } = await supabase
    .from('initiatives')
    .select('*')
    .eq('id', id)

  if (initError) throw initError

  let initiative = (initArr || [])[0]
  if (!initiative) {
    throw new Error('Инициатива не найдена')
  }

  // Fetch user's current vote if voterKey provided
  if (voterKey) {
    const { data: userVoteArr } = await supabase
      .from('initiative_votes')
      .select('vote_value')
      .eq('initiative_id', id)
      .eq('voter_key', voterKey)

    if (userVoteArr && userVoteArr.length > 0) {
      initiative.user_vote_value = (userVoteArr[0] as { vote_value: number }).vote_value
    } else {
      initiative.user_vote_value = 0
    }
  }

  // Fetch comments with parent comment data for replies (self-join)
  const { data: comments, error: commentsError } = await supabase
    .from('initiative_comments')
    .select(`
      *,
      reply_to_comment:reply_to_comment_id(
        author_name,
        body
      )
    `)
    .eq('initiative_id', id)
    .order('created_at', { ascending: true })

  if (commentsError) throw commentsError

  // Transform self-join result into reply_to structure
  const transformedComments = (comments || []).map((c: any) => ({
    ...c,
    reply_to: c.reply_to_comment
      ? {
          id: c.reply_to_comment_id,
          author_name: c.reply_to_comment.author_name,
          body: c.reply_to_comment.body,
        }
      : null,
  })) as InitiativeComment[]

  return {
    initiative: initiative as Initiative,
    comments: transformedComments,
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
      moderator_status: 'pending',
      external_uid: crypto.randomUUID(),
    })

  if (error) throw error
  return (inserted ?? [])[0] as Initiative
}

// ============================================
// Голосование (upvote/downvote)
// ============================================

export async function toggleVote(
  initiativeId: number,
  voterKey: string,
  platform: Platform,
  voteValue: 1 | -1 = 1,
  tonWallet?: string,
): Promise<void> {
  console.log('[toggleVote] checking existing vote:', { initiativeId, voterKey, voteValue })

  // 1. Читаем ТОЛЬКО голос текущего пользователя
  const { data: userVoteArr, error } = await supabase
    .from('initiative_votes')
    .select('id, vote_value')
    .eq('initiative_id', initiativeId)
    .eq('voter_key', voterKey)

  if (error) {
    console.error('[toggleVote] query error:', error)
    throw error
  }

  const existing = userVoteArr && userVoteArr.length > 0 ? userVoteArr[0] : null
  console.log('[toggleVote] existing:', existing)

  if (existing) {
    const existingValue = (existing as { vote_value: number }).vote_value ?? 1

    if (existingValue === voteValue) {
      // Убираем голос (клик по тому же)
      console.log('[toggleVote] removing vote id=', existing.id)
      const { error: deleteError } = await supabase
        .from('initiative_votes')
        .delete()
        .eq('id', existing.id)
      if (deleteError) {
        console.error('[toggleVote] delete error:', deleteError)
        throw deleteError
      }
      console.log('[toggleVote] vote removed OK')
    } else {
      // Меняем голос: удаляем старый и создаём новый (избегаем PATCH)
      console.log('[toggleVote] changing vote from', existingValue, 'to', voteValue, 'id=', existing.id)
      const { error: deleteError } = await supabase
        .from('initiative_votes')
        .delete()
        .eq('id', existing.id)
      if (deleteError) {
        console.error('[toggleVote] delete error:', deleteError)
        throw deleteError
      }
      const { error: insertError } = await supabase
        .from('initiative_votes')
        .insert({
          initiative_id: initiativeId,
          voter_key: voterKey,
          platform,
          vote_value: voteValue,
          ton_wallet: tonWallet || null,
        })
      if (insertError) {
        console.error('[toggleVote] insert error:', insertError)
        throw insertError
      }
      console.log('[toggleVote] vote changed OK')
    }
  } else {
    // Новый голос
    console.log('[toggleVote] creating new vote value=', voteValue)
    const { error: insertError } = await supabase
      .from('initiative_votes')
      .insert({
        initiative_id: initiativeId,
        voter_key: voterKey,
        platform,
        vote_value: voteValue,
        ton_wallet: tonWallet || null,
      })
    if (insertError) {
      console.error('[toggleVote] insert error:', insertError)
      throw insertError
    }
    console.log('[toggleVote] vote created OK')
  }
}

// ============================================
// Утилиты для аватаров
// ============================================

const AVATAR_PROXY_URL = import.meta.env.VITE_AVATAR_PROXY_URL || ''

/**
 * Конвертирует URL изображения в base64 data URL.
 * Использует Cloudflare Workers proxy для обхода CORS Telegram.
 * Используется кэш в localStorage для избежания повторных загрузок.
 */
export async function urlToBase64(url: string, maxBytes = 50_000): Promise<string | null> {
  console.log('[urlToBase64] called with url:', url)
  if (!url) {
    console.log('[urlToBase64] no url, returning null')
    return null
  }

  const cacheKey = `avatar_b64_${url}`
  const cached = localStorage.getItem(cacheKey)
  if (cached) {
    console.log('[urlToBase64] cache hit, length:', cached.length)
    return cached
  }
  console.log('[urlToBase64] cache miss, trying proxy...')

  // 1. Пробуем через Cloudflare Workers proxy (обход CORS)
  if (AVATAR_PROXY_URL) {
    try {
      const resp = await fetch(AVATAR_PROXY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageUrl: url }),
        signal: AbortSignal.timeout(10000),
      })
      console.log('[urlToBase64] proxy response status:', resp.status)
      if (resp.ok) {
        const data = await resp.json()
        console.log('[urlToBase64] proxy data:', { hasBase64: !!data.base64, length: data.base64?.length })
        if (data.base64) {
          localStorage.setItem(cacheKey, data.base64)
          return data.base64
        }
      } else {
        const errText = await resp.text()
        console.warn('[urlToBase64] proxy error:', errText)
      }
    } catch (proxyErr: any) {
      console.warn('[urlToBase64] proxy failed:', proxyErr.message)
    }
  } else {
    console.warn('[urlToBase64] no AVATAR_PROXY_URL configured')
  }

  // 2. Прямой fetch (для MAX и других платформ с CORS)
  console.log('[urlToBase64] trying direct fetch...')
  try {
    const resp = await fetch(url, { mode: 'cors' })
    console.log('[urlToBase64] direct fetch status:', resp.status)
    if (!resp.ok) return null
    const blob = await resp.blob()
    if (blob.size > maxBytes) {
      // Сжимаем через canvas
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image()
        i.crossOrigin = 'anonymous'
        i.onload = () => resolve(i)
        i.onerror = () => reject(new Error('img fail'))
        i.src = URL.createObjectURL(blob)
      })
      const size = 128
      canvas.width = size
      canvas.height = size
      ctx.drawImage(img, 0, 0, size, size)
      URL.revokeObjectURL(img.src)
      const compressed = canvas.toDataURL('image/jpeg', 0.7)
      localStorage.setItem(cacheKey, compressed)
      return compressed
    }
    const reader = new FileReader()
    const b64 = await new Promise<string>((resolve, reject) => {
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
    localStorage.setItem(cacheKey, b64)
    return b64
  } catch {
    return null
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
  photoBase64: string | null = null,
  isOfficial = false,
  replyToCommentId?: string,
): Promise<InitiativeComment> {
  console.log('[addComment] params:', { initiativeId, authorKey, authorName, platform, photoBase64Length: photoBase64?.length ?? 0 })

  const insertData = {
    initiative_id: initiativeId,
    author_key: authorKey,
    author_name: authorName,
    author_photo_base64: photoBase64,
    platform,
    body,
    is_official: isOfficial,
    ...(replyToCommentId ? { reply_to_comment_id: replyToCommentId } : {}),
  }
  console.log('[addComment] insert data:', { ...insertData, photoBase64Preview: photoBase64 ? photoBase64.substring(0, 50) + '...' : 'NULL' })

  const { data, error } = await supabase
    .from('initiative_comments')
    .insert(insertData)

  if (error) {
    console.error('[addComment] Supabase error:', error)
    throw error
  }

  console.log('[addComment] inserted successfully')
  return (data ?? [])[0] as InitiativeComment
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

  if (error) throw error
  return (inserted ?? [])[0] as BotUser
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
