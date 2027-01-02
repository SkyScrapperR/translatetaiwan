import type { Lang } from '../lib/types'

/**
 * Jawaban satu dua kata. Paling sering dipakai saat ngobrol, tetapi model kecil justru sering meleset di sini karena
 * tidak ada kalimat lain untuk menebak maksudnya: 收到 menjadi "terima" dan 蛤 menjadi "kerang".
 */
const ISI: Record<'id-zh' | 'zh-id', string> = {
  'id-zh': `
iya|iya betul|ya|yes|yup|iyaa|iya iya=對
ya benar|benar|betul|benar sekali|betul sekali|iya benar=對，沒錯
tidak benar|salah|bukan begitu=不對
bukan|bukan itu=不是
tidak|tidak ah=不用
tidak mau|saya tidak mau=不要
mau|saya mau|mau mau=我要
boleh|boleh saja|boleh boleh=可以
tidak boleh=不可以
bisa|bisa saja=可以
tidak bisa|saya tidak bisa=沒辦法
ada=有
tidak ada=沒有
sudah|sudah kok=已經好了
belum|belum juga=還沒
oke|ok|oke oke|baik|baiklah|oke baik|okay=好
siap|oke siap|siap pak|siap bu|siap bos=好的，沒問題
sip|mantap sip=好的
tahu|saya tahu=我知道
tidak tahu|saya tidak tahu=我不知道
lupa|saya lupa=我忘記了
mungkin|mungkin saja=可能吧
nanti|nanti saja|nanti dulu=等一下再說
sekarang|sekarang juga=現在
cukup|sudah cukup=夠了
lagi|tambah lagi|lagi dong=再來一點
berhenti|stop|setop=停
jangan=不要
awas|hati-hati|awas hati-hati=小心
ayo|yuk|ayo ayo=走吧
apa|hah|apa tadi=什麼？
siapa=是誰？
kapan=什麼時候？
di mana=在哪裡？
ke mana=去哪裡？
kenapa|mengapa=為什麼？
berapa=多少？
bagaimana=怎麼樣？
yang mana=哪一個？
serius|beneran|masa|masa sih=真的嗎？
wah|wow|waduh=哇
sama|saya juga|aku juga=我也是
sama saja=一樣
ini=這個
itu=那個
di sini=在這裡
di sana=在那裡
sakit|sakit sekali|aduh sakit=好痛
saya sakit=我不舒服
lapar|saya lapar=我餓了
haus|saya haus=我口渴
ngantuk|mengantuk|saya ngantuk=我想睡覺
panas|panas sekali=好熱
dingin|dingin sekali=好冷
kacau=亂七八糟
maaf=對不起
permisi=不好意思`,
  'zh-id': `
好|好的|好啊|好喔|好哦|好吧|好啦|好滴|行=Baik
好了|弄好了|好了好了=Sudah selesai
嗯|嗯嗯|恩|是|是的|是啊=Ya
對|對啊|對對|對對對|沒錯|對呀=Benar
不對|錯了=Salah
不是|不是啦=Bukan
不要|我不要=Tidak mau, jangan
不用|不用不用|不必=Tidak usah
要|我要=Ya, saya mau
可以|可以啊|可以喔|可以的=Boleh
不行|不可以|不能=Tidak boleh
有|有啊|有的=Ada
沒有|沒有啊|沒有喔|沒=Tidak ada
還沒|還沒有|還沒好=Belum
收到|收到了|收到謝謝|了解|瞭解|明白|OK收到=Oke, sudah saya terima
沒問題=Tidak masalah
不知道|我不知道|不清楚=Tidak tahu
知道|知道了|我知道=Ya, sudah tahu
忘了|忘記了|我忘了=Lupa
可能|可能吧|應該吧|也許=Mungkin
等等|等一下|等下|稍等=Tunggu sebentar
馬上|馬上來|馬上好=Sebentar lagi
快點|快一點|趕快=Cepat
小心|小心喔=Hati-hati
走吧|走囉=Ayo
來|來來|過來|來一下|過來一下=Sini sebentar
什麼|蛤|啥|什麼啦|你說什麼=Hah, apa?
為什麼|幹嘛=Kenapa?
在哪|哪裡=Di mana?
多少=Berapa?
誰=Siapa?
什麼時候|何時=Kapan?
哪一個|哪個=Yang mana?
真的|真的嗎|真的假的=Serius?
我也是|一樣=Saya juga
這個=Yang ini
那個=Yang itu
這裡|這邊=Di sini
那裡|那邊=Di sana
停|停下來=Berhenti
夠了=Cukup
哇|哇塞=Wah
唉|哎=Haduh
哎呀|唉呦|哎喲=Aduh
加油|加油喔=Semangat
辛苦了=Terima kasih atas kerja kerasnya
晚點|晚點說=Nanti saja
隨便|都可以|都行=Terserah, yang mana saja boleh
算了=Sudahlah
休息=Istirahat
下班=Jam pulang kerja
開會=Rapat
在嗎|在不在=Ada di situ?
早點休息=Istirahat yang cukup, ya
好嗎|可以嗎|行嗎|好不好|可不可以=Boleh?
要嗎|要不要=Mau?
有嗎|有沒有=Ada?
對嗎|是嗎|是不是|對不對=Benar?
好了嗎|好了沒|好了沒有=Sudah selesai?
累嗎|累不累|會累嗎=Capek?
會嗎|會不會=Bisa?
痛嗎|會痛嗎=Sakit?
餓嗎|餓了嗎|會餓嗎=Lapar?
冷嗎|會冷嗎=Dingin?
吃了沒|吃飽沒|吃飯沒|吃飽了沒=Sudah makan?`,
}
/** Dengan tanda tanya artinya lain: "sudah?" berarti 好了嗎, bukan 已經好了. */
const TANYA = `
ada=有嗎？
tidak ada=沒有嗎？
sudah|sudah selesai|beres=好了嗎？
belum=還沒好嗎？
boleh|bisa=可以嗎？
benar|betul|begitu=對嗎？
mau=要嗎？
siap|sudah siap=準備好了嗎？
sakit=會痛嗎？
enak=好吃嗎？
pedas=會辣嗎？
lapar=你餓了嗎？
lelah=你累了嗎？
ini=是這個嗎？
itu=是那個嗎？
di sini=在這裡嗎？
di sana=在那裡嗎？
sekarang=現在嗎？
besok=明天嗎？
serius=真的嗎？
oke=好嗎？`

const baca = (s: string) => new Map(s.trim().split('\n').flatMap((b) => {
  const [kiri, kanan] = b.split('=') as [string, string]
  return kiri.split('|').map((k) => [k.toLowerCase(), kanan] as const)
}))
const TABEL_TANYA = baca(TANYA)
const TABEL = { 'id-zh': baca(ISI['id-zh']), 'zh-id': baca(ISI['zh-id']) }

/** Kunci harus sudah dibakukan dan tanpa tanda baca. */
export function jawabPendek(kunci: string, from: Lang, to: Lang, tanya: boolean): string | undefined {
  const t = TABEL[`${from}-${to}` as 'id-zh']?.get(kunci)
  if (from !== 'id' || to !== 'zh' || !tanya) return t
  // Kata tanya seperti "berapa" jawabannya sudah berbentuk pertanyaan.
  return TABEL_TANYA.get(kunci) ?? (t?.endsWith('？') ? t : undefined)
}
export const SEMUA_PENDEK = TABEL
