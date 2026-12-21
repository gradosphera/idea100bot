import { createContext, type ReactNode, useContext } from 'react'
import { TonConnectUIProvider as TONConnectUIProviderRaw } from '@tonconnect/ui-react'

const getManifestUrl = (): string => {
  if (import.meta.env.DEV) {
    return `${window.location.origin}${import.meta.env.BASE_URL}tonconnect-manifest.json`
  }
  return `${window.location.origin}${import.meta.env.BASE_URL}tonconnect-manifest.json`
}

interface TonConnectContextType {
  manifestUrl: string
}

const TonConnectContext = createContext<TonConnectContextType>({ manifestUrl: '' })

export function useTonConnectConfig(): TonConnectContextType {
  return useContext(TonConnectContext)
}

export function TonConnectUIProvider({ children }: { children: ReactNode }) {
  const manifestUrl = getManifestUrl()

  return (
    <TONConnectUIProviderRaw
      manifestUrl={manifestUrl}
      actionsConfiguration={{
        twaReturnUrl: 'https://t.me',
      }}
      analytics={{ mode: 'off' }}
    >
      <TonConnectContext.Provider value={{ manifestUrl }}>
        {children}
      </TonConnectContext.Provider>
    </TONConnectUIProviderRaw>
  )
}
