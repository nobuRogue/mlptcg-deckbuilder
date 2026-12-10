// 公式カードリストページの __NEXT_DATA__ からカードデータを抽出し、src/data/cards.json に保存する。
// 使い方: npm run fetch-cards
import { readFile, writeFile, mkdir } from 'node:fs/promises'

const SOURCE_URL = 'https://www.mlptcg-jp.com/cardlist'
const OUT_FILE = new URL('../src/data/cards.json', import.meta.url)

const res = await fetch(SOURCE_URL)
if (!res.ok) throw new Error(`取得失敗: ${res.status} ${res.statusText}`)
const html = await res.text()

const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s)
if (!m) throw new Error('__NEXT_DATA__ が見つかりません。公式サイトの構造が変わった可能性があります。')
const raw = JSON.parse(m[1])?.props?.pageProps?.site?.cards
if (!Array.isArray(raw)) throw new Error('cards 配列が見つかりません。')

const toNum = (v) => (v === '' || v == null ? null : Number(v))
const overrides = JSON.parse(await readFile(new URL('../src/data/overrides.json', import.meta.url), 'utf8'))

// キーワードの区切りは「/」（第3弾まで）・改行・全角スペース（第4弾から）。
// 第4弾では、キーワードの無いカードに「名前 種別 シリーズ 収録」の検索用文字列（名前は表記揺れあり）が入っているので空として扱う。
function parseKeywords(c) {
  if (!c.keyword || c.keyword.endsWith(` ${c.type} ${c.series} ${c.subSeries}`)) return []
  return c.keyword.split(/[/\r\n　]+/).map((s) => s.trim()).filter(Boolean)
}

const cards = raw
  .filter((c) => c.published)
  .map((c) => {
    const card = {
      recordId: c.recordId,
      id: c.id,
      cardNo: c.id.replace(/^※/, ''),
      name: c.name,
      image: c.image,
      series: c.series,
      subSeries: c.subSeries,
      rarity: c.rarity,
      type: c.type,
      harmony: toNum(c.harmony),
      idea: toNum(c.idea),
      keywords: parseKeywords(c),
      effect: (c.effect ?? '').replace(/\r\n?/g, '\n'),
    }
    if (c.type === 'ストーリー') {
      card.storyTitle = c.name.split('——')[0].trim()
      // 第4弾から公式データにステージマークが無いので、画像で確認した overrides.json の storyStages で補う
      const stage = c.keyword.match(/ステージマーク\s*(\d)/)
      card.storyStage = stage ? Number(stage[1]) : (overrides.storyStages[card.cardNo] ?? null)
    }
    return card
  })
  .sort((a, b) => Number(a.recordId) - Number(b.recordId))

const ids = new Set(cards.map((c) => c.recordId))
if (ids.size !== cards.length) throw new Error('recordId が重複しています。')

// 日常マークの確認漏れ検出: 公式キーワードにも overrides にも無いシーンは、画像で日常マークを確認して
// overrides.json の dailyCardNos（日常）か nonDailyCardNos（日常でない）に登録する
const known = new Set([...overrides.dailyCardNos, ...overrides.nonDailyCardNos])
const unchecked = [
  ...new Set(
    cards.filter((c) => c.type === 'シーン' && !c.keywords.includes('日常') && !known.has(c.cardNo)).map((c) => c.cardNo),
  ),
]
if (unchecked.length) {
  console.warn(`⚠ 日常マーク未確認のシーン（画像を確認して overrides.json に登録してください）: ${unchecked.join(', ')}`)
}

const noStage = cards.filter((c) => c.type === 'ストーリー' && c.storyStage == null).map((c) => c.id)
if (noStage.length) {
  console.warn(`⚠ ステージ不明のストーリー（画像を確認して overrides.json の storyStages に登録してください）: ${noStage.join(', ')}`)
}

// 誤り訂正（recordFixes）の対象レコードが公式側で変わっていないか確認する
const byRecord = new Map(cards.map((c) => [c.recordId, c]))
const staleFixes = overrides.recordFixes.filter((f) => {
  const c = byRecord.get(f.recordId)
  return !c || Object.entries(f.official).some(([k, v]) => c[k] !== v)
})
if (staleFixes.length) {
  console.warn(
    `⚠ 公式データが変わったため適用されない recordFixes（公式側で直ったなら overrides.json から削除してください）: recordId ${staleFixes
      .map((f) => f.recordId)
      .join(', ')}`,
  )
}

await mkdir(new URL('.', OUT_FILE), { recursive: true })
await writeFile(
  OUT_FILE,
  JSON.stringify({ fetchedAt: new Date().toISOString(), source: SOURCE_URL, cards }, null, 1) + '\n',
)
console.log(`${cards.length} 件のカードを保存しました: ${OUT_FILE.pathname}`)
