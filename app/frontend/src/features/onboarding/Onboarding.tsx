import { useState } from 'react'
import { Button, Typography } from '@maxhub/max-ui'
import { haptic } from '../../platform/platformBridge'

interface OnboardingProps {
  onDone: () => void
}

const slides = [
  {
    icon: '💡',
    title: 'Добро пожаловать в Идеи 100-летия!',
    text: 'Платформа для идей и предложений по р100-летию города Комсомольск-на-Амуре.',
  },
  {
    icon: '🗳️',
    title: 'Голосуйте',
    text: 'Поддерживайте идеи, которые вам нравятся, и помогайте лучшим становиться реальностью.',
  },
  {
    icon: '🐛',
    title: 'Сообщайте о проблемах',
    text: 'Нашли баг? Расскажите нам — мы исправим!',
  },
  {
    icon: '🔗',
    title: 'Кошелёк',
    text: 'Подключите кошелёк для получения вознаграждений в токенах «Благо».',
  },
]

export function Onboarding({ onDone }: OnboardingProps) {
  const [current, setCurrent] = useState(0)
  const isLast = current === slides.length - 1

  const handleNext = () => {
    haptic.selection()
    if (isLast) {
      onDone()
    } else {
      setCurrent((c) => c + 1)
    }
  }

  const slide = slides[current]

  return (
    <div className="onboarding">
      <div className="onboarding__content">
        <div className="onboarding__icon">{slide.icon}</div>
        <Typography.Headline className="onboarding__title">{slide.title}</Typography.Headline>
        <Typography.Body className="onboarding__text">{slide.text}</Typography.Body>
      </div>

      <div className="onboarding__footer">
        <div className="onboarding__dots">
          {slides.map((_, i) => (
            <span
              key={i}
              className={`onboarding__dot ${i === current ? 'onboarding__dot--active' : ''}`}
            />
          ))}
        </div>

        <Button
          className="onboarding__btn"
          onClick={handleNext}
          size="large"
        >
          {isLast ? 'Начать' : 'Далее'}
        </Button>
      </div>
    </div>
  )
}
