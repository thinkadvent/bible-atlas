import catalog from '../../data/books.json' with { type: 'json' }
import verseCounts from '../../data/verse-counts.json' with { type: 'json' }

export type Book = {
  id: string
  name: string
  short: string
  aliases: string[]
  group: string
  testament: '旧约' | '新约' | '历史背景'
  chapters: number
}

export const books = catalog as Book[]

type Passage = { book: string; chapter: number; from: number; to: number }
export type Query = { book: string; chapter?: number; verse?: number; through?: number }

function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/\s/g, '')
    .replace(/(^|;)《([^《》;]+)》/g, '$1$2').replace(/節/g, '节').replace(/兩/g, '两')
}

const names = new Map<string, Book>()
for (const book of books) {
  for (const name of [book.name, book.short, ...book.aliases, book.id, book.id.replaceAll('-', ' ')]) {
    names.set(normalize(name), book)
  }
}
const nameLengths = [...new Set([...names.keys()].map(name => name.length))].sort((a, b) => b - a)

// Chapter numbers are one-based. The lightweight index is independent of the
// installed verse text and of how much of the chapter has a mapped story.
const counts: Record<string, number[]> = verseCounts
export function verseCount(book: string, chapter: number): number {
  if (typeof book !== 'string' || !Number.isInteger(chapter) || chapter < 1) return 0
  const volume = names.get(normalize(book))
  return volume ? counts[volume.id]?.[chapter - 1] ?? 0 : 0
}

export function validSelection({ book, chapter, verse, through }: Query): boolean {
  if (!Object.hasOwn(counts, book)) return false
  if (chapter === undefined) return verse === undefined && through === undefined
  const last = verseCount(book, chapter)
  if (verse === undefined) return last > 0 && through === undefined
  const end = through === undefined ? verse : through
  return Number.isInteger(verse) && Number.isInteger(end) && verse >= 1 && verse <= end && end <= last
}

const separator = '[-‐‑‒–—−~〜至到]'
const citation = new RegExp(`^(.*?)([0-9]{1,3}):([0-9]{1,3})(?:${separator}([0-9]{1,3}))?$`)

// The atlas uses semicolons between passages, omitting the book until it changes.
export function passages(ref: string): Passage[] {
  const result: Passage[] = []
  let book: Book | undefined
  for (const part of normalize(ref).split(';')) {
    const match = citation.exec(part)
    if (!match) return []
    const [, name, chapterText, start, end = start] = match
    if (name) book = names.get(name)
    const chapter = Number(chapterText)
    const from = Number(start)
    const to = Number(end)
    if (!book || !validSelection({ book: book.id, chapter, verse: from, through: to })) return []
    result.push({ book: book.id, chapter, from, to })
  }
  return result
}

function numberOf(text: string): number {
  const digits = text.replace(/[〇零一二两三四五六七八九]/g, char =>
    char === '〇' ? '0' : char === '两' ? '2' : String('零一二三四五六七八九'.indexOf(char)),
  )
  if (/^\d{1,3}$/.test(digits)) return Number(digits)
  const match = /^(?:([1-9])百(?:0(?=[1-9]$))?)?(?:([1-9]?)十)?([1-9])?$/.exec(digits)
  if (!match) return 0
  const [, hundreds, tens, ones] = match
  return Number(hundreds ?? 0) * 100 + Number(tens === '' ? 1 : tens ?? 0) * 10 + Number(ones ?? 0)
}

const numeral = '(?:[0-9]{1,3}|[〇零一二两三四五六七八九十百]+)'
const location = new RegExp(
  `^第?(${numeral})(?:[章篇]|(?:[章篇]:?|:)第?(${numeral})节?(?:${separator}第?(${numeral})节?)?)?$`,
)

export function parseQuery(query: string): Query | undefined {
  const text = normalize(query)
  // Prefer complete names (约翰一书) over shorter prefixes (约翰、约).
  for (const length of nameLengths) {
    if (length > text.length) continue
    const name = text.slice(0, length)
    const book = names.get(name)
    if (!book) continue
    const suffix = text.slice(length)
    if (!suffix) return { book: book.id }
    // 约二十章 is John 20, not chapter 10 of 约二 (2 John).
    if (/^[约約][一二三]$/.test(name) && suffix.startsWith('十')) continue
    const match = location.exec(suffix)
    if (!match) continue
    const target: Query = { book: book.id, chapter: numberOf(match[1]) }
    if (match[2]) target.verse = numberOf(match[2])
    if (match[3]) target.through = numberOf(match[3])
    return validSelection(target) ? target : undefined
  }
  return undefined
}

// Intersect each cited segment separately; gaps between them are not references.
export function overlaps({ book, chapter, from, to }: Passage, target: Query): boolean {
  return book === target.book &&
    (target.chapter === undefined || target.chapter === chapter) &&
    (target.verse === undefined || (from <= (target.through ?? target.verse) && target.verse <= to))
}

export function matchesRef(ref: string, query: string): boolean {
  const target = parseQuery(query)
  if (!target) return false
  return passages(ref).some(passage => overlaps(passage, target))
}
