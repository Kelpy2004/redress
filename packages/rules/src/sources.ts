const plain = (text: string) => text.replace(/\s+/g, ' ').toLowerCase()

export function missingPhrases(html: string, phrases: string[]): string[] {
  const text = plain(
    html
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|&#160;/g, ' '),
  )
  // whole words only, "8 weeks" isnt in "18 weeks"
  return phrases.filter((phrase) => !new RegExp(`\\b${RegExp.escape(plain(phrase))}\\b`).test(text))
}
