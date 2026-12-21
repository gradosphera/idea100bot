export * from './types'

/**
 * Generates a deterministic avatar path for a given name.
 */
export function avatarPath(name?: string): string {
  return `/avatar/${encodeURIComponent(name || 'default')}.webp`
}

/**
 * Fetches an avatar image and returns it as a Blob.
 */
export async function fetchAvatar(path: string): Promise<Blob> {
  const response = await fetch(path)
  if (!response.ok) throw new Error(`Avatar fetch failed: ${response.status}`)
  return response.blob()
}
