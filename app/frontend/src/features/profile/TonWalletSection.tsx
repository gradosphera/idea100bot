import { useCallback, useEffect, useState } from 'react'
import { useTonConnectUI, useTonWallet } from '@tonconnect/ui-react'
import { connectTonWallet, disconnectTonWallet, type SupabaseUser } from '../../supabase/profile'
import { haptic } from '../../platform/platformBridge'

interface TonWalletSectionProps {
  userId: string
  user: SupabaseUser
  onWalletConnected?: (updatedUser: SupabaseUser) => void
}

export function TonWalletSection({ userId, user, onWalletConnected }: TonWalletSectionProps) {
  const wallet = useTonWallet()
  const [tonConnectUi] = useTonConnectUI()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [maskedAddress, setMaskedAddress] = useState<string | null>(null)

  // Отображаем привязанный адрес
  useEffect(() => {
    if (user.ton_wallet_address) {
      setMaskedAddress(maskAddress(user.ton_wallet_address))
    } else {
      setMaskedAddress(null)
    }
  }, [user.ton_wallet_address])

  const handleConnect = useCallback(async () => {
    if (!tonConnectUi) return
    setLoading(true)
    setError('')
    try {
      // TON Connect UI сам откроет модальное окно для подключения кошелька
    } catch (err) {
      setError('Не удалось подключить кошелёк')
    } finally {
      setLoading(false)
    }
  }, [tonConnectUi])

  // Отслеживаем подключение кошелька через TON Connect UI
  useEffect(() => {
    if (!wallet || !userId) return

    const connectWallet = async () => {
      // wallet.account.address is a string in @tonconnect/ui-react
      const rawAddress = wallet.account.address

      try {
        setLoading(true)
        setError('')
        const updatedUser = await connectTonWallet(userId, rawAddress, rawAddress)
        setMaskedAddress(maskAddress(rawAddress))
        onWalletConnected?.(updatedUser)
        haptic.notification('success')
      } catch {
        setError('Не удалось сохранить кошелёк')
        haptic.notification('error')
      } finally {
        setLoading(false)
      }
    }

    connectWallet()
  }, [wallet, userId, onWalletConnected])

  const handleDisconnect = useCallback(async () => {
    if (!tonConnectUi) return
    try {
      setLoading(true)
      setError('')
      await disconnectTonWallet(userId)
      setMaskedAddress(null)
      tonConnectUi.disconnect()
      haptic.notification('success')
    } catch {
      setError('Не удалось отвязать кошелёк')
      haptic.notification('error')
    } finally {
      setLoading(false)
    }
  }, [tonConnectUi, userId])

  if (!maskedAddress && !wallet) {
    return (
      <div className="ton-wallet-section">
        <h3>Кошелёк для токенов Благо</h3>
        <p className="ton-wallet-hint">
          Подключите TON-кошелёк для получения вознаграждений в токенах «Благо»
        </p>
        <button
          type="button"
          className="ton-wallet-button"
          onClick={handleConnect}
          disabled={loading}
        >
          {loading ? 'Подключение...' : 'Подключить кошелёк'}
        </button>
      </div>
    )
  }

  return (
    <div className="ton-wallet-section">
      <h3>Кошелёк для токенов Благо</h3>
      <div className="ton-wallet-connected">
        <p className="ton-wallet-address">
          {maskedAddress}
        </p>
        <p className="ton-wallet-label">
          Кошелёк привязан для получения вознаграждений в токенах Благо
        </p>
        {error && <p className="ton-wallet-error">{error}</p>}
        <div className="ton-wallet-actions">
          <button
            type="button"
            className="ton-wallet-button ton-wallet-button--secondary"
            onClick={handleDisconnect}
            disabled={loading}
          >
            {loading ? 'Отвязываю...' : 'Отвязать кошелёк'}
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * Маскирует адрес: UQx7...9kL2
 */
function maskAddress(address: string): string {
  if (!address || address.length < 10) return address
  return `${address.slice(0, 6)}...${address.slice(-4)}`
}
