import { supabase } from './client'
import type { Post as PostType, Comment as CommentType } from './types'

export type Post = PostType
export type Comment = CommentType

const PAGE_SIZE = 20

// ---------- Посты ----------

export async function listPosts(
  type: 'all' | 'suggestion' | 'bug' | 'mine',
  sort: 'rating' | 'newest' = 'rating',
  query = '',
  limit: number = PAGE_SIZE,
  cursor?: string,
): Promise<{ items: Post[]; total: number; next_cursor?: string }> {
  let queryBuilder = supabase
    .from('posts')
    .select('*', { count: 'exact' })
    .order(sort === 'rating' ? 'votes_count' : 'created_at', { ascending: false })
    .limit(limit)

  if (cursor) {
    queryBuilder = queryBuilder.gte('created_at', cursor)
  }

  if (type !== 'all') {
    if (type === 'mine') {
      // Requires auth — skip for now
    } else {
      queryBuilder = queryBuilder.eq('type', type)
    }
  }

  if (query) {
    queryBuilder = queryBuilder.ilike('title', `%${query}%`)
  }

  const { data: postsData, error, count } = await queryBuilder

  if (error) throw error

  // Загружаем авторов
  const authorIds = [...new Set((postsData || []).map((p) => p.author_id))]
  let authors: Record<string, { first_name: string; username: string | null; photo_url: string | null }> = {}
  if (authorIds.length > 0) {
    const { data: authorData } = await supabase
      .from('users')
      .select('id, first_name, username, photo_url')
      .in('id', authorIds)
    if (authorData) {
      authors = Object.fromEntries(authorData.map((a) => [a.id, a]))
    }
  }

  const items = (postsData || []).map((p) => ({
    ...p,
    author: authors[p.author_id] || {
      first_name: 'Unknown',
      username: null,
      photo_url: null,
    },
  }))

  return {
    items,
    total: count || 0,
    next_cursor: items.length > 0 ? items[items.length - 1].created_at : undefined,
  }
}

export async function getPost(id: string): Promise<{ post: Post; comments: Comment[] }> {
  const { data: post, error: postError } = await supabase
    .from('posts')
    .select(`
      *,
      author:author_id (id, first_name, username, photo_url)
    `)
    .eq('id', id)
    .single()

  if (postError) throw postError

  const { data: comments, error: commentsError } = await supabase
    .from('comments')
    .select(`
      *,
      author:author_id (id, first_name, username, photo_url)
    `)
    .eq('post_id', id)
    .order('created_at', { ascending: true })

  if (commentsError) throw commentsError

  return { post, comments: comments || [] }
}

export async function createPost(
  type: 'suggestion' | 'bug',
  title: string,
  description: string,
  authorId: string,
): Promise<Post> {
  const { data, error } = await supabase
    .from('posts')
    .insert({ type, title, description, author_id: authorId })
    .select()
    .single()

  if (error) throw error
  return data
}

export async function updatePostStatus(
  postId: string,
  status: 'open' | 'in_progress' | 'done' | 'declined',
): Promise<Post> {
  const { data, error } = await supabase
    .from('posts')
    .update({ status })
    .eq('id', postId)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function updateBlagoReward(postId: string, sent: boolean): Promise<Post> {
  const { data, error } = await supabase
    .from('posts')
    .update({ blago_reward_sent: sent })
    .eq('id', postId)
    .select()
    .single()

  if (error) throw error
  return data
}

// ---------- Голоса ----------

export async function votePost(postId: string, userId: string, value: -1 | 0 | 1): Promise<void> {
  if (value === 0) {
    await supabase.from('votes').delete().eq('post_id', postId).eq('user_id', userId)
  } else {
    await supabase
      .from('votes')
      .upsert({ post_id: postId, user_id: userId, value }, { onConflict: 'post_id,user_id' })
  }
}

// ---------- Комментарии ----------

export async function createComment(
  postId: string,
  authorId: string,
  body: string,
  isOfficial = false,
): Promise<Comment> {
  const { data, error } = await supabase
    .from('comments')
    .insert({ post_id: postId, author_id: authorId, body, is_official: isOfficial })
    .select()
    .single()

  if (error) throw error
  return data
}

export async function deleteComment(commentId: string): Promise<void> {
  const { error } = await supabase.from('comments').delete().eq('id', commentId)
  if (error) throw error
}
