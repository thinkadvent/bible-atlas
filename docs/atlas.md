# 圣经历史地图集 · 编辑说明

[`data/atlas.json`](../data/atlas.json) 是网页与 Godot 共用的简体中文资料，格式版本为 `1`。全书按叙事分为 12 个时期，收录 90 位人物、92 个地点、334 则故事与导读和 19 条行程。113 个行程站次各有独立故事；另有 221 则故事或导读。人物和地点均按 ID 关联，同名不合并。

[`data/books.json`](../data/books.json) 按和合本目录收录旧约 39 卷、新约 27 卷，共 1,189 章。[节号索引](verses.md)覆盖这 66 卷；历史背景另计。每卷至少两则选读，故事出处覆盖其中 261 章，不能据此推断全章都有注释。故事索引只取 `ref`，不将人物别名的依据、地名出处也当成故事。经节查询表示命中一则故事的引用范围，而非断言故事中每个人和地点都出现在这一节。

[`data/topics.json`](../data/topics.json) 是有顺序的专题列表，每条以 `stories` 存储故事 ID。专题从故事取得地点和时期，不生成 `journeys` 或道路。例如《启示录》1:9–11 先记拔摩岛，2–3 章对七座城的教会说话；图中八点并不构成一条航线。《使徒行传》16:14 称吕底亚是推雅推喇人，故事的场景却在腓立比。按节查图时同时标出两地，进入具体故事只标出该故事关联的地点。

地名档案的别称、摘要、出处由 [`data/place-notes.json`](../data/place-notes.json) 单独维护。附近地点按区域参考点的大圆距离排列，不考虑陆路、水路和同期是否有人居住。诗歌比喻、书信对象、异象和行程计划不会自动生成旅程。无法确定地点或人物时，对应数组允许为空。

[`data/place-mentions.json`](../data/place-mentions.json) 是网页的稀疏地名索引，按「卷 ID:章 → 节号 → 地点 ID 列表」记录 594 章中 2,020 个节号的 30 种地点。它沿用原图集选取的特定地名匹配结果，不是完整地名表，匹配到人群称呼中的地名也不等于事件发生在那里。未命中不表示该地没有出现。故事中的 `places` 由人工选取，可能包括上下文所指的地域。只有地名索引、没有对应故事时，使用本卷导读的时期底图，不生成事件或站次。只改地名关联时必须核对出处、节号与地点 ID，不收录正文。

## 怎样读这张地图

一站对应一段叙事或一次经过。连线只说明先后与方向，不表示古道、船迹、实际里程或持续时间。例如从吾珥至哈兰的连线，不主张亚伯拉罕一家直穿沙漠；《使徒行传》20:15 说船行至基阿对面，不表示保罗登岛。若故事关联多个地点或人物，也不意味着每个人都到访了每座城，例如耶利米从耶路撒冷写信给巴比伦的被掳者。

`date` 是导读用的宽泛年代。时期可以重叠：犹大居民分批被掳，初期教会和保罗活动也有交集。远古没有可靠的绝对年表；先祖和出埃及的绝对年代存在争议。创世记 8:4 的地名只支持亚拉腊山地这一层级，故远古仅设故事，不绘制方舟航线，也不以某一山峰为确切停靠点。

历史播放依次展示代表故事和[时期图层](regions.md)，不会在缺少证据的年份间推算国界。前 597 年的迁徙与前 587/586 年的毁殿分开处理，参[巴比伦编年史泥板](https://www.britishmuseum.org/collection/object/W_1896-0409-51)与[圣殿毁坏和重建](https://www.bibleodyssey.org/articles/the-destruction-and-reconstruction-of-the-temple/)。两约之间的重献叙事早于图上的西门时期，参[马加比一书 14 章](https://bible.usccb.org/bible/1maccabees/14)。林后 11:30–33 和加 1:15–18 是保罗的早年回忆，按所述事件归入初期教会，不把书信写作时间直接当作事件年代（参徒 9:23–30、13:1–4）。智慧文学按主题选读，不以时期标签断定作者。

## 来源、署名与使用范围

- **地名资料：**[OpenBible.info · Bible Geocoding](https://www.openbible.info/geo/)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。各地点 `source` 指向具体古地名条目，可核对经文、各候选址及其依据。本站对原资料进行了中文命名、地点筛选、坐标取整、区域示意和置信分级；并非原作者的逐条判定。再发布时请保留来源、许可链接和上述修改说明。
- **上游地理资料：**OpenBible.info 标明部分位置资料来自 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，适用 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。本文件没有打包原站的经文译文、照片、卫星影像、瓦片或多边形；其各自许可不由地名资料授权替代。
- **经文：**故事以中文和合本常用人名、地名和章节目次为索引，正文为自行撰写的简述，不是逐字经文。`ref` 用中文书名与章:节，分号分隔多段，同卷可省略重复的书名。旧约主线选自《创世记》至归回时期的历史书及相关先知书；新约主线取自四福音书和《使徒行传》。读者可按出处查阅上下文。故事所述的宗教经验和事件属于文本叙事，地理定位不构成独立的历史证明。
- **两约之间：**“两约之间”是本图集采用的分期，不表示所有传统的正典范围相同。此期仅作历史背景，以《马加比一书》[3:42–60](https://bible.usccb.org/bible/1maccabees/3) 与 [4:26–59](https://bible.usccb.org/bible/1maccabees/4) 为史源，概述米斯巴集会、伯夙战事和公元前 164 年重献圣殿。三幕跨不同战役，不是一趟连续行军；没有把这段记载标成四福音书或希伯来圣经的经文。

## 地点的可信度

经度 `lon` 在前、纬度 `lat` 在后，单位为十进制度，东经和北纬为正。城市通常取约两位小数，区域点可更粗。精度仅为制图需要，不是考古测量误差。`certainty` 评价**所选点与叙事地名的对应关系**，不评价人物、神迹、战事或年代。

| 分级 | 数量 | 含义与例子 |
| --- | ---: | --- |
| 较确定 | 69 | 城址或地理实体辨认较稳定，例如哈兰、示剑、腓立比。城内具体房屋、祭坛等仍可能不详。 |
| 传统 | 16 | 采用常见辨认或传统候选址，仍有其他主张。例如迦勒底的吾珥采用两河流域南部说，西奈山采用穆萨山传统，何烈山沿用同一点。 |
| 推测 | 7 | 候选址争议较大，或以单点示意大范围地域。包括亚拉腊山地、南地、埃及、兰塞、什亭、摩押地和洗革拉。 |

特别注意：

- 南地和摩押不是单座城。埃及统一以东经 31°、北纬 30.8° 的尼罗河三角洲示意，不据此确定亚伯拉罕、约瑟或耶稣一家的居所。出埃及行程不指定过海处。
- 叙利亚的安提阿与彼西底的安提阿采用不同 ID；约书亚时期与福音书时期的耶利哥分别标注。加利利海的点表示整座湖。地图上的现代海岸不必然与古代海岸重合。
- 耶稣生平综合多卷福音书选段，不把叙事差异强行合为逐日年表。保罗第二次行程末段的《使徒行传》18:22 未明确写出问候教会的城市，因此未额外插入一站。第三次行程省略仅笼统提及的区域，不表示保罗由以弗所直达腓立比。

## 数据验收

按集合分别检查英文短标识 `id` 的唯一性；不同集合允许使用相同标识，但共用旧书签空间的故事和旅程例外。`journeys[].stops` 按数组下标导航，不对 `place` 去重。每站的故事须属于该行程的时期，且故事的 `people` 包含主角、`places` 包含该站地点。所有人物和地点均可反查到故事。用 `npm run audit:data` 运行与[独立编辑器](editor.md)相同的[自动检查](audit.md)；来源链接和地理判断需单独复核，离线浏览不依赖外站。

重点回归：

1. 默认 `abraham` 标题为“亚伯拉罕的旅程”。从吾珥、哈兰、示剑、伯特利、南地到埃及恰好六站，逐站摘要含标点分别为 61、63、64、61、66、65 字。
2. `paul-2` 第 4–7 站依次为特罗亚、撒摩特喇、尼亚波利、腓立比。四个独立故事覆盖《使徒行传》16:11–15，首站从 16:8 起补充异象背景。
3. `naomi` 在第 1 和第 3 站分别讲离乡与归乡，地点都是伯利恒。`paul-1` 在特庇折返后重访路司得、以哥念和彼西底的安提阿，去程和回程的故事不同。
4. 12 个时期均有故事，除远古外均有逐站行程。`intertestament` 显示历史背景与史源；无路线不应回退到不相干的时期。

在项目根目录执行以下只读检查，可复验核心数据关系：

```sh
python3 - <<'PY'
import json, re
from pathlib import Path

d = json.loads(Path('data/atlas.json').read_text(encoding='utf-8'))
assert d['version'] == 1
tables = {}
for key in ('periods', 'people', 'places', 'stories', 'journeys'):
    tables[key] = {row['id']: row for row in d[key]}
    assert len(tables[key]) == len(d[key])
    assert all(re.fullmatch(r'[a-z][a-z0-9]*(?:-[a-z0-9]+)*', i) for i in tables[key])
periods, people, places, stories, journeys = tables.values()
assert list(periods) == 'origins patriarchs exodus judges united divided exile return intertestament jesus church paul'.split()
assert len(people) >= 20 and len(stories) >= 40
assert set(periods) == {s['period'] for s in stories.values()}
assert set(periods) - {'origins'} == {j['period'] for j in journeys.values()}
assert all(isinstance(s[k], list) for s in stories.values() for k in ('people', 'places'))
for key in ('people', 'places'):
    assert set(tables[key]) == {i for s in stories.values() for i in s[key]}
for p in places.values():
    assert p['certainty'] in ('较确定', '传统', '推测')
    assert -180 <= p['lon'] <= 180 and -90 <= p['lat'] <= 90
    assert p['source'].startswith('https://www.openbible.info/geo/ancient/')
for j in journeys.values():
    assert len(j['stops']) >= 2
    assert len({x['story'] for x in j['stops']}) == len(j['stops'])
    for stop in j['stops']:
        s = stories[stop['story']]
        assert s['period'] == j['period'] and j['person'] in s['people']
        assert stop['place'] in s['places']
def route(i):
    return [x['place'] for x in journeys[i]['stops']]
assert route('abraham') == 'ur haran shechem bethel negev egypt'.split()
assert route('paul-2')[3:7] == 'troas samothrace neapolis philippi'.split()
assert route('naomi') == ['bethlehem', 'moab', 'bethlehem']
print({k: len(v) for k, v in tables.items()})
PY
```
