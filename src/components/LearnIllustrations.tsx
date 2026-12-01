export function LearnHeroIllustration() {
  return (
    <img
      className="learn-hero-img"
      src="/images/learn-hero.jpg"
      alt="ภาพประกอบโหมดเรียนรู้"
    />
  )
}

export function LevelIllustration({ index }: { index: number }) {
  const variant = (index % 3) + 1
  return (
    <img
      className="learn-level__img"
      src={`/images/level-${variant}.jpg`}
      alt=""
      aria-hidden="true"
    />
  )
}

export function SummaryCelebrationIllustration() {
  return (
    <img
      className="learn-summary-img"
      src="/images/learn-celebration.jpg"
      alt="สรุปผลการฝึกอ่าน"
    />
  )
}
