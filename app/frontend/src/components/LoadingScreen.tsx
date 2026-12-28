export function LoadingScreen() {
  return (
    <div className="loading-screen">
      <div className="loading-screen__spinner" />
      <p className="loading-screen__text">Загрузка...</p>
      <p className="loading-screen__subtext">Подготовка приложения</p>
    </div>
  )
}
