import data from '../data/cards.json'
import overrides from '../data/overrides.json'

export type CardType = 'キャラ' | 'イベント' | 'アイテム' | 'シーン' | 'ストーリー' | '主役' | 'トークン'

export interface Card {
  recordId: string
  id: string
  /** 枚数制限の単位となるカードナンバー（先頭の※を除いたもの） */
  cardNo: string
  name: string
  image: string
  series: string
  subSeries: string
  rarity: string
  type: CardType
  harmony: number | null
  idea: number | null
  keywords: string[]
  effect: string
  storyTitle?: string
  storyStage?: number | null
}

interface RecordFix {
  recordId: string
  official: Partial<Card>
  fix: Partial<Card>
}
const recordFixes = new Map((overrides.recordFixes as RecordFix[]).map((f) => [f.recordId, f]))

/**
 * 公式データの誤りを overrides.json の recordFixes で訂正する（カード画像の印字に合わせる）。
 * 公式データの値が official と違う場合は、公式側で直ったとみなしてそのまま使う。
 */
function applyFix(c: Card): Card {
  const f = recordFixes.get(c.recordId)
  if (!f || !Object.entries(f.official).every(([k, v]) => c[k as keyof Card] === v)) return c
  const fixed = { ...c, ...f.fix }
  return f.fix.id ? { ...fixed, cardNo: f.fix.id.replace(/^※/, '') } : fixed
}

export const cards = (data.cards as Card[]).map(applyFix)
export const fetchedAt = data.fetchedAt

export const cardById = new Map(cards.map((c) => [c.recordId, c]))

const dailyCardNos = new Set<string>(overrides.dailyCardNos)
/**
 * 「日常」タグを持つカード（同一カードナンバーの枚数制限なし。主にシーン）。
 * 公式データのキーワード「日常」で判定する。キーワードが欠けているカードは overrides.json の dailyCardNos で補う。
 */
export const isDaily = (c: Card) => c.keywords.includes('日常') || dailyCardNos.has(c.cardNo)

/** トークンはゲーム中に用意する目印で、デッキには入れられない（コアルール 第二節 7.1.0） */
export const isDeckCard = (c: Card) => c.type !== 'トークン'

export const CARD_TYPES: CardType[] = ['キャラ', 'イベント', 'アイテム', 'シーン', 'ストーリー', '主役', 'トークン']

const uniq = <T,>(xs: T[]) => [...new Set(xs)]
export const SUB_SERIES = uniq(cards.map((c) => c.subSeries))
export const RARITIES = uniq(cards.map((c) => c.rarity.replace('※', ''))).sort(
  (a, b) => rarityOrder(a) - rarityOrder(b),
)

function rarityOrder(r: string) {
  const order = ['C', 'U', 'SR', 'RR', 'ER', 'CR', 'GR', 'SPR', 'PR']
  const i = order.indexOf(r)
  return i < 0 ? order.length : i
}
