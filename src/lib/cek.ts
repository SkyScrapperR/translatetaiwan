import type { Lang } from './types'

/**
 * Kata yang kalau hilang mengubah arti di tempat kerja: harinya, larangannya, dan bahan makanan pantangan.
 * Sengaja pendek, supaya peringatan hanya muncul saat memang patut dicurigai.
 */
const POLA: Record<Lang, RegExp>[] = [
  { id: /\blusa\b/i, en: /\bday after tomorrow\b/i, zh: /(?<!大)後天/ },
  { id: /\bbesok\b/i, en: /(?<!day after )\btomorrow\b/i, zh: /明[天日早晚]/ },
  { id: /\bkemarin\b(?! (lusa|dulu))/i, en: /(?<!day before )\byesterday\b/i, zh: /昨[天日晚]/ },
  { id: /\b(jangan|dilarang|tidak boleh|nggak boleh|gak boleh)\b/i, en: /\b(do not|don['’]?t|must ?n['’]?t|must not|can['’]?t|cannot|can not|never|not allowed|no \w+ing)\b/i, zh: /不要(?!緊)|別(?![人的處])|請?勿|禁止|不可以?(?![不能])|不能(?!不)|不准|不得(?!不)/ },
  { id: /\bsapi\b/i, en: /\b(beef|cow)\b/i, zh: /牛(?![奶仔油角軋排骨乳])|牛排|牛骨/ },
  { id: /\bbabi\b/i, en: /\b(pork|pig|ham|bacon|lard)\b/i, zh: /豬/ },
  { id: /\budang\b/i, en: /\b(shrimps?|prawns?)\b/i, zh: /蝦/ },
  { id: /\bkacang\b(?! (panjang|hijau|merah))/i, en: /\b(pea)?nuts?\b/i, zh: /花生|堅果/ },
  { id: /\b(alkohol|arak|miras|bir)\b/i, en: /\b(alcohol|wine|beer|liquor)\b/i, zh: /(?<!喝醉)酒(?![店精窩吧])|米酒/ },
]
// Sisi hasil dibuat longgar: bentuk apa pun yang masih menyampaikan maksudnya dianggap ada.
const LONGGAR: Record<Lang, RegExp>[] = [
  { id: /lusa|dua hari lagi|hari setelah besok/i, en: /day after tomorrow|two days/i, zh: /後天|兩天後|2天後/ },
  { id: /besok/i, en: /tomorrow/i, zh: /明[天日早晚]|隔天/ },
  { id: /kemarin|semalam|tadi malam/i, en: /yesterday|last night/i, zh: /昨/ },
  { id: /jangan|dilarang|tidak|tak|bukan|nggak|gak|tanpa|larang/i, en: /\bno\b|not|n['’]t|never|without|cannot|avoid|refrain|stay away|keep away|stop/i, zh: /[不別勿沒無禁免]|記得|小聲|安靜|困難|慢一?點|輕一?點|小心/ },
  { id: /sapi/i, en: /beef|cow|steak/i, zh: /牛/ },
  { id: /babi|sosis|bacon|ham\b/i, en: /pork|pig|boar|hog|ham|bacon|lard|sausage/i, zh: /豬|培根|火腿/ },
  { id: /udang|ebi/i, en: /shrimp|prawn/i, zh: /蝦/ },
  { id: /kacang/i, en: /nut/i, zh: /花生|堅果|豆|核桃|腰果|杏仁/ },
  { id: /alkohol|arak|anggur|bir\b|miras|minuman keras|mabuk|minum|sake|bersulang/i, en: /alcohol|wine|beer|liquor|drink|drunk|spirit/i, zh: /酒/ },
]

export function kataHilang(sumber: string, from: Lang, hasil: string, to: Lang): string[] {
  const out: string[] = []
  // "要不要", "能不能" adalah pertanyaan, bukan larangan.
  const s = from === 'zh' ? sumber.replace(/(.)不\1/gu, '$1') : sumber
  POLA.forEach((p, i) => {
    const m = s.match(p[from])
    if (m && !LONGGAR[i]![to].test(hasil)) out.push(m[0])
  })
  return out
}
