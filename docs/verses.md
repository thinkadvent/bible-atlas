# 经节范围与分节依据

`徒16:11-15`、`徒１６：１１～１５` 和 `《使徒行傳》第十六章第十一節至第十五節` 都表示使徒行传 16 章第 11 至 15 节，**包含两端**。目录和搜索共用 `parseQuery`：

```ts
{ book: 'acts', chapter: 16, verse: 11, through: 15 }
```

`book` 是 [书卷目录](../data/books.json) 的稳定 ID。查全卷不传章、节，查整章不传节，查单节不传 `through`。范围限同章；倒序、跨章、任一端越界、末节缺失或夹有无关内容时，查询无效，不截短或交换端点。`verseCount(book, chapter)` 接受书卷 ID 或目录别名，返回本章末节号，未知卷或非法章号返回 `0`。

故事按出处的每一段分别与查询求交，按故事 ID 所代表的记录去重。例如 `可4:1；4:35–41` 不命中 `可4:2-34`。出处仍可用分号分隔多段，同卷省略重复书名；读者一次只查一个连续范围。经文提及的人名从 `family.mentions` 按节序取出并按人物 ID 去重，不把相关故事中的所有人物当作本段点名的人。例如 `徒16:11-15` 与四则故事相交，提及索引仅列吕底亚、保罗。姓名提及也不等于到访。

## 节号依据

[轻量节数表](../data/verse-counts.json) 按 `书卷 ID → [第 1 章末节号, 第 2 章末节号, …]` 存储，不包含经文。正篇分节参考 eBible.org 的 **新标点和合本（简体，cmn-cu89s）**，所用资料与版本详见[来源说明](../public/licenses/cuv.txt)。检索、标记、资料校验和离线构建均无需下载译本。

- 旧约 39 卷 929 章、23,145 个节号；新约 27 卷 260 章、7,958 个节号。合计 **66 卷 1,189 章、31,103 个节号**。
- 合节保留所有编号。例如申 13:17–18、诗 116:18–19 合节至章末，不能用最后一段的起点作章末节号。合节地名按段关联，不能据此断言某个地名具体出现在哪一节。
- 另有 11 个节号仅在前节脚注提及：太 18:11、23:14；可 7:16、15:28；路 17:36、23:17；约 5:4；徒 8:37、15:34、24:7、28:29。这些号码可检索和标记，不移动后面的节号。

**与其他分节表的差异。** 对照同一固定版本的 [ChiUn](https://github.com/scrollmapper/bible_databases/blob/d15df503c89c10537166df5bac530abbb43d7749/formats/json/ChiUn.json) 和 [KJV](https://github.com/scrollmapper/bible_databases/blob/d15df503c89c10537166df5bac530abbb43d7749/formats/json/KJV.json)，本版约 7 止于 52，未列独立的 53 号；ChiUn 仍有 53 号记录。约叁 1 止于 15，启 12 止于 18，与 ChiUn 一致，KJV 则止于 14、17。这里校验的是所选版次的编号，不断言其他版本有误。

**历史背景另计。** 马加比一书不属于上述 66 卷，也不从和合本补入正文。16 章共 924 个节号，按 [KJVA 的 I Maccabees](https://github.com/scrollmapper/bible_databases/blob/d15df503c89c10537166df5bac530abbb43d7749/formats/json/KJVA.json) 逐章取连续节号上限，已核对本项目史源 USCCB 的[第 3 章](https://bible.usccb.org/bible/1maccabees/3)、[第 4 章](https://bible.usccb.org/bible/1maccabees/4) 和[第 12 章](https://bible.usccb.org/bible/1maccabees/12)。第 12 章按此体系止于 53；[ChiSB](https://github.com/scrollmapper/bible_databases/blob/d15df503c89c10537166df5bac530abbb43d7749/formats/json/ChiSB.json) 列至 54。

## 离线复核

运行 `node --test tests/references.test.mjs tests/ranges.test.mjs tests/export.test.mjs`，逐章检查首尾边界、编号总数、地名和人物 ID、故事出处、标记检索与旧查询兼容性。更换编号体系时若发现差异，应先复核相关故事和提及索引，不自动改写原始出处。
