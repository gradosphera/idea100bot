import { useState } from 'react'
import { useTonWallet } from '@tonconnect/ui-react'
import type { AuthResponse } from '../../supabase/types'
import { TonWalletSection } from './TonWalletSection'
import { Avatar } from '../../components/Avatar'
import './ProfilePage.css'

export function ProfilePage({
  user,
  miniAppURL,
}: {
  user: AuthResponse
  miniAppURL: string
  isAdmin?: boolean
  experimentalFeaturesUnlocked?: boolean
  onStartGuideTour?: () => void
}) {
  const [sheet, setSheet] = useState<'experimental' | null>(null)
  const [termsOpen, setTermsOpen] = useState(false)
  const wallet = useTonWallet()
  const [updatedUser, setUpdatedUser] = useState<AuthResponse>(user)

  if (termsOpen) {
    return <TermsScreen onClose={() => setTermsOpen(false)} />
  }

  const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ')

  return (
    <div className="profile">
      <header className="profile__head">
        <Avatar
          name={user.first_name}
          photoURL={user.photo_url ?? undefined}
          className="profile-avatar"
        />
        <h1 className="profile__name">{fullName}</h1>
        {user.username && <p className="profile__handle">@{user.username}</p>}
      </header>

      <section className="section-card">
        <div className="nav-row" onClick={() => setSheet('experimental')}>
          <span className="nav-row__label">Эксперименты</span>
          <span className="nav-row__chevron">›</span>
        </div>
      </section>

      <section className="section-card">
        <div className="nav-row" onClick={() => window.open('https://t.me/', '_blank')}>
          <span className="nav-row__icon nav-row__icon--blue">📢</span>
          <span className="nav-row__label">Канал</span>
          <span className="nav-row__chevron">›</span>
        </div>
        <div className="nav-row" onClick={() => {
          const text = 'Присоединяйтесь к Градосфере!'
          const link = miniAppURL
          if (navigator.share) {
            navigator.share({ text, url: link })
          } else {
            navigator.clipboard.writeText(link)
          }
        }}>
          <span className="nav-row__icon nav-row__icon--blue">👥</span>
          <span className="nav-row__label">Пригласить друзей</span>
          <span className="nav-row__chevron">›</span>
        </div>
      </section>

      <TonWalletSection
        userId={updatedUser.user_id}
        user={updatedUser as any}
        onWalletConnected={(u) => setUpdatedUser(u as AuthResponse)}
      />

      <section className="section-card profile__links">
        <div className="nav-row nav-row--link" onClick={() => setTermsOpen(true)}>
          <span className="nav-row__label">Условия использования</span>
          <span className="nav-row__chevron">›</span>
        </div>
        <div className="nav-row nav-row--link" onClick={() => window.open('https://t.me/', '_blank')}>
          <span className="nav-row__label">Поддержка</span>
          <span className="nav-row__chevron">›</span>
        </div>
      </section>

      {sheet === 'experimental' && (
        <div className="sheet-overlay" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h3>Эксперименты</h3>
            <p className="sheet__hint">Здесь будут экспериментальные функции</p>
            <button className="sheet__close" onClick={() => setSheet(null)} type="button">
              Закрыть
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function TermsScreen({ onClose }: { onClose: () => void }) {
  return (
    <div className="terms-screen">
      <div className="terms-screen__scroll">
        <div className="terms-screen__topbar">
          <h1>Условия использования</h1>
          <button className="terms-screen__close" onClick={onClose} type="button">
            ✕
          </button>
        </div>
        <article className="terms-policy">
          <header>
            <p className="terms-policy__product">Идеи 100-летия — Градосфера</p>
            <p className="terms-policy__updated">
              Последнее обновление: 21 декабря 2026 г.
            </p>
          </header>

          <section>
            <h2>Общие положения</h2>
            <p>
              Используя приложение «Идеи 100-летия — Градосфера», вы соглашаетесь с настоящими условиями.
              Если вы не согласны, пожалуйста, не используйте приложение.
            </p>
          </section>

          <section>
            <h2>Контент</h2>
            <p>
              Пользователи могут публиковать предложения и сообщения об ошибках.
              Администрация оставляет за собой право удалять контент, нарушающий правила.
            </p>
          </section>

          <section>
            <h2>Конфиденциальность</h2>
            <p>
              Мы собираем только необходимые данные для работы приложения:
              идентификатор пользователя, имя и фото из Telegram или MAX.
              TON-адреса кошельков хранятся в зашифрованном виде.
            </p>
          </section>

          <section>
            <h2>Контакты</h2>
            <p>
              По вопросам обращайтесь в поддержку через Telegram.
            </p>
          </section>
        </article>
      </div>
    </div>
  )
}
