/**
 * Bacaan baku Taiwan (教育部國語辭典) yang berbeda dari bacaan Tiongkok daratan.
 * Dipakai menimpa hasil pinyin-pro, yang mengikuti Putonghua.
 */
export const TW_CHAR: Record<string, string> = {
  期: 'qí', 企: 'qì', 究: 'jiù', 質: 'zhí', 危: 'wéi', 微: 'wéi', 惜: 'xí', 亞: 'yà', 擊: 'jí', 息: 'xí', 液: 'yì',
  暫: 'zhàn', 擁: 'yǒng', 突: 'tú', 績: 'jī', 帆: 'fán', 攜: 'xī', 識: 'shì', 夕: 'xì', 叔: 'shú', 淑: 'shú', 播: 'bò',
  昔: 'xí', 寂: 'jí', 跌: 'dié', 蹟: 'jī', 勝: 'shèng', 髮: 'fǎ', 垃: 'lè', 圾: 'sè', 峇: 'bā', 誰: 'shéi', 妳: 'nǐ', 您: 'nín', 載: 'zài',
}

/** Kata yang di Taiwan dibaca dengan nada penuh, atau yang rawan salah baca. */
export const TW_WORD: Record<string, string> = {
  阿嬤: 'ā mà',
  早上: 'zǎo shàng', 晚上: 'wǎn shàng', 衣服: 'yī fú', 客氣: 'kè qì', 便宜: 'pián yí', 知道: 'zhī dào', 告訴: 'gào sù',
  清楚: 'qīng chǔ', 舒服: 'shū fú', 時候: 'shí hòu', 地方: 'dì fāng', 喜歡: 'xǐ huān', 名字: 'míng zì', 朋友: 'péng yǒu',
  漂亮: 'piào liàng', 先生: 'xiān shēng', 學生: 'xué shēng', 認識: 'rèn shì', 消息: 'xiāo xí', 休息: 'xiū xí',
  打算: 'dǎ suàn', 明白: 'míng bái', 關係: 'guān xì', 鑰匙: 'yào shi', 護照: 'hù zhào', 峇里島: 'bā lǐ dǎo',
  哪裡: 'nǎ lǐ', 這裡: 'zhè lǐ', 那裡: 'nà lǐ', 場長: 'chǎng zhǎng', 店長: 'diàn zhǎng', 廚師: 'chú shī', 主角: 'zhǔ jué',
  會計: 'kuài jì', 角落: 'jiǎo luò', 調整: 'tiáo zhěng', 調味: 'tiáo wèi', 空調: 'kōng tiáo', 載具: 'zài jù', 下載: 'xià zài',
  得來速: 'dé lái sù', 長得: 'zhǎng de', 謝謝: 'xiè xie', 感謝: 'gǎn xiè', 睡覺: 'shuì jiào', 悠遊卡: 'yōu yóu kǎ', 沒收: 'mò shōu', 意思: 'yì si', 不好意思: 'bù hǎo yì si',
  對著: 'duì zhe', 跟著: 'gēn zhe', 拿著: 'ná zhe', 聽得懂: 'tīng de dǒng', 看得懂: 'kàn de dǒng', 行李: 'xíng lǐ', 咳嗽: 'ké sòu',
  路上: 'lù shàng', 教我: 'jiāo wǒ', 教你: 'jiāo nǐ', 袋子: 'dài zi', 肚子: 'dù zi', 孩子: 'hái zi', 帽子: 'mào zi', 筷子: 'kuài zi', 樣子: 'yàng zi',
  掰掰: 'bāi bāi', 好吃: 'hǎo chī', 薪水: 'xīn shuǐ', 晒: 'shài', 曬: 'shài', 倒垃圾: 'dào lè sè', 乾淨: 'gān jìng', 餅乾: 'bǐng gān',
}
