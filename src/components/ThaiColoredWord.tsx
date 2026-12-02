interface Token {
  text: string
  kind: 'cons' | 'vowel' | 'tone' | 'silent'
}

const SPACING_VOWELS = new Set(['เ', 'แ', 'โ', 'ไ', 'ใ', 'ะ', 'า', 'ำ', 'ฤ', 'ๅ'])
const COMBINING_MARKS = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/
const TONE_MARKS = /[\u0E48-\u0E4B]/

function tokenizeThaiWord(word: string): Token[] {
  const chars = [...word]
  const clusters: string[] = []
  for (const ch of chars) {
    if (COMBINING_MARKS.test(ch) && clusters.length > 0) {
      clusters[clusters.length - 1] += ch
    } else {
      clusters.push(ch)
    }
  }

  // Group 2-consonant silent clusters like ทร์, ตร์ when followed by ์
  const tokens: Token[] = []
  for (let i = 0; i < clusters.length; i += 1) {
    const cur = clusters[i]
    const next = clusters[i + 1] ?? ''
    if (cur.includes('์')) {
      tokens.push({ text: cur, kind: 'silent' })
    } else if (/^[ทตดน]$/.test(cur) && /^[รล]$/.test(next[0] ?? '') && next.includes('์')) {
      tokens.push({ text: cur + next, kind: 'silent' })
      i += 1
    } else if (SPACING_VOWELS.has(cur)) {
      tokens.push({ text: cur, kind: 'vowel' })
    } else if (TONE_MARKS.test(cur)) {
      tokens.push({ text: cur, kind: 'tone' })
    } else {
      tokens.push({ text: cur, kind: 'cons' })
    }
  }
  return tokens
}

export function ThaiColoredWord({ text, enabled }: { text: string; enabled: boolean }) {
  if (!enabled) return <>{text}</>
  const tokens = tokenizeThaiWord(text)
  return (
    <>
      {tokens.map((token, idx) => (
        <span key={idx} className={`thai-tok thai-tok--${token.kind}`}>
          {token.text}
        </span>
      ))}
    </>
  )
}
