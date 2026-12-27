import { useEffect, useState } from 'react'
import { fetchAvatar } from '../api/index'

type Props = {
  name: string
  className?: string
  path?: string
  photoURL?: string
  photoBase64?: string
}

export function Avatar({ name, className, path, photoURL, photoBase64 }: Props) {
  const [failed, setFailed] = useState(false)
  const [objectURL, setObjectURL] = useState('')
  const [failedPhotoURL, setFailedPhotoURL] = useState('')
  const directURL = verifiedPhotoURL(photoURL)
  const showDirect = !!directURL && failedPhotoURL !== directURL
  const initial = (name.trim().charAt(0) || '?').toUpperCase()

  useEffect(() => {
    let cancelled = false
    let currentObjectURL = ''
    setFailed(false)
    setObjectURL('')
    if (showDirect) return
    // Не запрашиваем серверный аватар если нет photoURL — сразу показываем инициалы
    if (!path) {
      setFailed(true)
      return
    }
    void fetchAvatar(path)
      .then((blob) => {
        currentObjectURL = URL.createObjectURL(blob)
        if (cancelled) {
          URL.revokeObjectURL(currentObjectURL)
          return
        }
        setObjectURL(currentObjectURL)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
      if (currentObjectURL) URL.revokeObjectURL(currentObjectURL)
    }
  }, [path, showDirect])

  // Приоритет: photoBase64 > direct URL > objectURL > fallback
  if (photoBase64) {
    return (
      <img
        className={className}
        src={photoBase64}
        alt={name}
        referrerPolicy="no-referrer"
      />
    )
  }

  if (showDirect) {
    return (
      <img
        className={className}
        src={directURL}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailedPhotoURL(directURL)}
      />
    )
  }

  if (failed || !objectURL) {
    return (
      <span className={`${className ?? ''} avatar--fallback`} aria-hidden="true">
        {initial}
      </span>
    )
  }

  return (
    <img
      className={className}
      src={objectURL}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  )
}

export function verifiedPhotoURL(value?: string): string {
  if (!value) return ''
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
      ? url.href
      : ''
  } catch {
    return ''
  }
}
