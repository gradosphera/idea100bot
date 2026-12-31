import { supabase } from './client'
import type { SupabaseUser as SupabaseUserType } from './types'

export type SupabaseUser = SupabaseUserType

export async function getProfile(userId: string): Promise<SupabaseUser> {
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('id', userId)
    .single()

  if (error) throw error
  return data
}

export async function updateProfile(
  userId: string,
  updates: Partial<Pick<SupabaseUser, 'first_name' | 'last_name' | 'username'>>,
): Promise<SupabaseUser> {
  const { data, error } = await supabase
    .from('users')
    .update(updates)
    .eq('id', userId)
    .select()
    .single()

  if (error) throw error
  return data
}
