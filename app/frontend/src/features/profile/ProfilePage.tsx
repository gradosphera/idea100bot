import { useState } from 'react'
import { Button, Typography } from '@maxhub/max-ui'
import type { AuthResponse, SupabaseUser } from '../../supabase/types'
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

  if (termsOpen) {
    return <TermsScreen onClose={() => setTermsOpen(false)} />
  }

  const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ')

  return (
    <div className="profile">
      <header className="profile__head">
        <Avatar
          name={user.first_name}
          photoBase64={user.photo_base64 ?? undefined}
          className="profile-avatar"
        />
        <Typography.Title className="profile__name">{fullName}</Typography.Title>
        {user.username && (
          <Typography.Label className="profile__handle">@{user.username}</Typography.Label>
        )}
      </header>

      {/* Показываем "Эксперименты" только в светлой теме */}
      {document.documentElement.dataset.theme !== 'dark' && (
        <section className="section-card">
          <div className="nav-row" onClick={() => setSheet('experimental')}>
            <span className="nav-row__label">Эксперименты</span>
            <span className="nav-row__chevron">›</span>
          </div>
        </section>
      )}

      <section className="section-card">
        <div className="nav-row" onClick={() => window.open('https://t.me/idea100app', '_blank')}>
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
        userId={user.user_id}
        user={user as unknown as SupabaseUser}
        onWalletConnected={() => {}}
      />

      <section className="section-card profile__links">
        <div className="nav-row nav-row--link" onClick={() => setTermsOpen(true)}>
          <span className="nav-row__label">Условия использования</span>
          <span className="nav-row__chevron">›</span>
        </div>
        <div className="nav-row nav-row--link" onClick={() => window.open('https://t.me/idea100app', '_blank')}>
          <span className="nav-row__label">Поддержка</span>
          <span className="nav-row__chevron">›</span>
        </div>
      </section>

      {sheet === 'experimental' && (
        <div className="sheet-overlay" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <Typography.Title style={{ margin: '0 0 12px', fontSize: '18px' }}>Эксперименты</Typography.Title>
            <Typography.Label className="sheet__hint">Здесь будут экспериментальные функции</Typography.Label>
            <Button className="sheet__close" onClick={() => setSheet(null)} size="large">
              Закрыть
            </Button>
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
          <Typography.Title style={{ margin: 0, fontSize: '18px' }}>Условия использования</Typography.Title>
          <button className="terms-screen__close" onClick={onClose} type="button">
            ✕
          </button>
        </div>
        <article className="terms-policy">
          <header>
            <Typography.Label className="terms-policy__product">Идеи 100-летия — Градосфера</Typography.Label>
            <Typography.Label className="terms-policy__updated">
              Последнее обновление: 21 декабря 2026 г.
            </Typography.Label>
          </header>

          <section>
            <Typography.Title style={{ margin: '24px 0 8px', fontSize: '18px' }}>Общие положения</Typography.Title>
            <Typography.Text>
              Используя приложение «Идеи 100-летия — Градосфера», вы соглашаетесь с настоящими условиями.
              Если вы не согласны, пожалуйста, не используйте приложение.
            </Typography.Text>
          </section>

          <section>
            <Typography.Title style={{ margin: '24px 0 8px', fontSize: '18px' }}>Контент</Typography.Title>
            <Typography.Text>
              Пользователи могут публиковать предложения и сообщения об ошибках.
              Администрация оставляет за собой право удалять контент, нарушающий правила.
            </Typography.Text>
          </section>

          <section>
            <Typography.Title style={{ margin: '24px 0 8px', fontSize: '18px' }}>Конфиденциальность</Typography.Title>
            <Typography.Text>
              Мы собираем только необходимые данные для работы приложения:
              идентификатор пользователя, имя и фото из Telegram или MAX.
              TON-адреса кошельков хранятся в зашифрованном виде.
            </Typography.Text>
          </section>

          <section>
            <Typography.Title style={{ margin: '24px 0 8px', fontSize: '18px' }}>Контакты</Typography.Title>
            <Typography.Text>
              По вопросам обращайтесь в поддержку через Telegram.
            </Typography.Text>
          </section>
        </article>
      </div>
    </div>
  )
}
