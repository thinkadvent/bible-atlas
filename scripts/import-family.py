"""Optional editorial rebuild: python3 scripts/import-family.py /path/to/csv-cache.

Normal use, web builds and Godot exports use the checked-in JSON, not this script.
Only IDs, sex, relationship categories and references are used, never quotations.
"""
import csv
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path
from urllib.request import urlretrieve

DATA = Path(__file__).resolve().parents[1] / "data"
EDIT = DATA / "kinship"
REVISION = "2c68de48644e326ca8f8d5c803a56e01ee870cb4"
CACHE = Path(sys.argv[1])
CACHE.mkdir(parents=True, exist_ok=True)


def table(name):
    path = CACHE / f"BibleData-{name}.csv"
    if not path.exists():
        urlretrieve(f"https://raw.githubusercontent.com/BradyStephenson/bible-data/{REVISION}/{path.name}", path)
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def read(path):
    return json.loads(path.read_text(encoding="utf8"))


books = read(DATA / "books.json")
order = {row["usx_code"]: int(row["book_id"]) - 1 for row in table("Reference")}
assert len(order) == 66


def reference(raw):
    book, number = raw.split()
    return books[order[book]]["name"] + " " + number


curated = read(EDIT / "curated.json")
corrections = read(EDIT / "mentions.json")
profiles = read(DATA / "atlas.json")["people"]
people = {p["id"]: p for p in profiles + curated["extra"]}
mapping = read(EDIT / "identities.json")
assert mapping.keys() == people.keys()
ids = {source: key for key, source in mapping.items() if source}
assert len(ids) == sum(bool(source) for source in mapping.values())
names = dict(csv.reader((EDIT / "names.tsv").read_text(encoding="utf8").splitlines(), delimiter="\t"))
first = {}
for label in table("PersonLabel"):
    first.setdefault(label["person_id"], label["label_reference_id"])

# Only references to Jesus in the Gospel family records use this shared source ID.
# Nonhuman entities and readings not present in the Chinese base are not relatives.
skip = {
    "YHVH_2", "Satan_1", "Gabriel_1", "Michael_9", "Legion_1", "Abaddon_1",
    "the angel of the LORD_1", "the captain of the host of the LORD_1",
    "Prince of the Kingdom of Persia_1", "Prince of Greece_1",
    "Admin_1", "Jucam_1", "Zaboud_1", "Rokeim_1", "Abdeel_2", "Reuel_4",
    "Tema_2", "Elishah_2", "Ezra_2",
}
# The CUV names Moses and his son Gershom in Judges 18:30. In 1 Chr 7:15
# Zelophehad is the Manassite with daughters (Num 26:33), not Machir's wife.
# Resolve both links and verse mentions without importing duplicate profiles.
same_person = {
    "Gershom_2": "Gershom_1", "Manasseh_2": "Moses_1",
    "Zelophehad_2": "Zelophehad_1",
}
female = set()
extra = list(curated["extra"])
for row in table("Person"):
    source = row["person_id"]
    if source in skip or source in same_person:
        continue
    if source not in ids:
        key = "bd-" + source.lower().replace(" ", "-")
        assert key not in people
        ids[source] = key
        person = dict(id=key, name=names[source], identity=reference(first[source]))
        people[key] = person
        extra.append(person)
    if row["sex"] == "female":
        female.add(ids[source])
for source, canonical in same_person.items():
    ids[source] = ids[canonical]

# Same spelling but distinct families in the Chinese text.
for key, name, note in [
    ("ishi-simeon", "以示", "西缅支派 · 历代志上 4:42"),
    ("hashabiah-return", "哈沙比雅", "归回后的利未人 · 尼希米记 11:15"),
    ("bered-ephraim", "比列", "书提拉的儿子 · 历代志上 7:20"),
    ("tahan-telah", "他罕", "他拉的儿子 · 历代志上 7:25"),
    *corrections["people"],
]:
    assert key not in people and key not in ids
    ids[key] = key
    people[key] = dict(id=key, name=name, identity=note)
    extra.append(people[key])

links = {}


def add(a, b, kind, ref, basis, note="", role=None, inverse=None):
    pair = tuple(sorted((a, b)))
    # Retain the hand-edited interpretation over a matching imported pair.
    if pair in links:
        return
    assert a != b and a in people and b in people
    role = role or {
        "parent": "母亲" if a in female else "父亲",
        "sibling": "姐妹" if a in female else "兄弟",
        "spouse": "配偶",
        "guardian": "照管人",
        "lineage": "先祖" if basis == "curated" else "族系上代",
    }[kind]
    inverse = inverse or {
        "parent": "女儿" if b in female else "儿子",
        "sibling": "姐妹" if b in female else "兄弟",
        "spouse": "配偶",
        "guardian": "受照管者",
        "lineage": "后裔" if basis == "curated" else "族系后人",
    }[kind]
    if not note:
        x, y = people[a]["name"], people[b]["name"]
        if kind == "lineage":
            note = f"{y}与{x}的家族或支派有关，不表示直接亲子。"
        elif kind == "sibling":
            note = f"{x}与{y}为兄弟姐妹。"
        elif kind == "spouse":
            note = f"{x}与{y}有婚配关系。"
        else:
            note = f"{x}是{y}的{role}。"
        if basis == "inferred":
            note = "据上下文推定：" + note
    links[pair] = {"from": a, "to": b, "kind": kind, "ref": ref, "note": note,
                   "role": role, "inverse": inverse, "basis": basis}


for edge in curated["links"]:
    add(edge["from"], edge["to"], edge["kind"], edge["ref"], "curated", edge["note"])

add("gershom", ids["Jonathan_1"], "parent", reference("JDG 18:30"), "curated",
    "约拿单是革舜的儿子、摩西的孙子，在但支派作祭司。")
add(ids["Maacah_3"], ids["Asa_1"], "lineage", reference("1KI 15:10"), "curated",
    "玛迦是亚比央的母亲、亚撒的祖母。列王纪上 15:2、8、10 分别记载这三代人的关系。", "祖母", "孙子")
add(ids["Nebuchadnezzar_1"], ids["Belshazzar_1"], "lineage", reference("DAN 5:2"), "curated",
    "经文称尼布甲尼撒为伯沙撒的「父」。这里保留王室称谓，不据此认定为生父。",
    "王室前辈", "王室后辈")
add("manasseh", ids["Zelophehad_1"], "lineage", reference("1CH 7:15"), "curated",
    "本节称西罗非哈为玛拿西的次子；民数记 27:1 详列世代，记他是希弗的儿子、玛拿西的玄孙。")
add("rehoboam", ids["Abihail_4"], "spouse", reference("2CH 11:18"), "curated")
add("rehoboam", ids["Maacah_3"], "spouse", reference("2CH 11:20"), "curated")

for a, b, ref in [
    ("Shuthelah_1", "bered-ephraim", "1CH 7:20"),
    ("bered-ephraim", "Tahath_2", "1CH 7:20"),
    ("Tahath_3", "Zabad_2", "1CH 7:21"),
    ("Telah_1", "tahan-telah", "1CH 7:25"),
    ("tahan-telah", "Ladan_1", "1CH 7:26"),
    ("Elishama_1", "Nun_1", "1CH 7:27"),
    ("Ram_1", "Amminadab_1", "RUT 4:19"),
]:
    add(ids[a], ids[b], "parent", reference(ref), "curated")

# Matthew 1 and Luke 3 are readings, not two biological fathers for Joseph.
for a, b, ref, note in [
    ("Eli_2", "Joseph_6", "LUK 3:23", "路加在约瑟上列希里，马太列雅各。这里分别保留两种家谱记载。"),
    ("Arpachshad_1", "Cainan_1", "LUK 3:36", "路加在亚法撒与沙拉之间列该南，创世记 10:24 未列此名。"),
    ("Cainan_1", "Shelah_1", "LUK 3:36", "路加在沙拉上列该南；不要与以挪士的儿子该南混为一人。"),
]:
    add(ids[a], ids[b], "lineage", reference(ref), "curated", note, "路加谱上代")

# Row numbers are fixed by REVISION. Correct the *pair* before indexing either
# end: several source rows have a correct son entry but an incorrect father.
omit = {
    847,  # Judah and Tamar are parents of twins, not spouses
    1375,  # Judges 18:30 reverses the already recorded Moses → Gershom
    1747, 3369,  # neighbours in lists, not family
    2739, 2915, 2921, 2939,  # skip-level readings, restored above or in 1 Sam 1
    2887,  # Machir's wife is Maacah, not Zelophehad
    3833, 3837, 3841, 3845,  # CUV lists Mahalath and Abihail as two wives
    4201,  # Ezra 3:2 does not assign Shealtiel to Levi
    4293, 4295,  # Ezra 8:33: use local identities, not distant namesakes
    4765,  # Neh 11:5 does not name Ahijah as Zechariah's ancestor
    5107, 5127,  # Jer 36:26 and 38:6 read Hammelech, not a named reigning king
    5277, 5279, 5281, 5283,  # Matt 13:55 does not name each brother's mother
    5285,  # Matt 14:1 is not a genealogy
}
replace_first = {
    **dict.fromkeys([2185, 2187, 2189], "Hebron_2"),
    **dict.fromkeys([2583, 2585, 2587, 2589], "ishi-simeon"),
    2933: "Beriah_2", 2935: "Beriah_2", 2937: "Resheph_1", 2941: "Ladan_1",
    3313: "hashabiah-return", 3753: "Zichri_6", 4609: "Tobiah_2",
    4929: "Joshua_4",  # Neh 12:26: Jeshua, son of Jozadak (Ezra 3:2; Hag 1:1)
}
replace_second = {1759: "Shimei_3", 3315: "hashabiah-return", 4833: "hashabiah-return"}
replace_ref = {
    57: "GEN 5:12",
    3745: "1CH 26:22", 3747: "1CH 26:22", 4833: "NEH 11:15", 4835: "NEH 11:15",
    5349: "LUK 3:26", 5359: "LUK 3:27", 5369: "LUK 3:28",
}
types = {
    "father": "parent", "mother": "parent", "ancestor": "lineage",
    "grandfather": "lineage", "grandmother": "lineage", "husband": "spouse",
    "concubinator": "spouse", "brother": "sibling", "sister": "sibling",
    "half-brother": "sibling", "half-sister": "sibling",
}
rows = table("PersonRelationship")
assert len(rows) == 5450
for left, right in zip(rows[::2], rows[1::2]):
    n = int(left["person_relationship_sequence"])
    if n in omit:
        continue
    raw = left["relationship_type"]
    a = replace_first.get(n, left["person_id_1"])
    b = replace_second.get(n, left["person_id_2"])
    if raw in ("wife", "descendant") or n in (3769, 4839):
        a, b = b, a
        raw = right["relationship_type"] if raw != "ancestor" else raw
    if raw not in types or a in skip or b in skip:
        continue
    if "YHVH_1" in (a, b) and n not in (5269, 5271, 5273, 5275):
        continue
    ref = replace_ref.get(n, left["reference_id"])
    basis = "explicit" if "explicit" in (left["relationship_category"], right["relationship_category"]) else "inferred"
    if n in replace_first or n in replace_second or n in replace_ref:
        basis = "curated"
    role = "亲长" if n == 3367 else None
    if ref == "PSA 7:0":
        people[ids[b]]["identity"] = "便雅悯人 · 诗篇第 7 篇篇题"
        add(ids[a], ids[b], "lineage", reference("PSA 7:1"), "curated",
            "第 7 篇篇题称古实为便雅悯人；从首节进入本篇。", "所属支派先祖")
    else:
        add(ids[a], ids[b], types[raw], reference(ref), basis, role=role)

add("phinehas-eleazar", ids["Eleazar_6"], "parent", "以斯拉记 8:33", "curated")
add("jeshua-jozabad", ids["Jozabad_5"], "parent", "以斯拉记 8:33", "curated")

# Keep the attested fathers first for the identity labels below. The pronoun
# in 2 Chr 11:19 suggests Abihail but does not name the mother outright.
add(ids["Maacah_5"], ids["Peresh_1"], "parent", reference("1CH 7:16"), "curated")
for son in ("Jeush_5", "Shemariah_2", "Zaham_1"):
    add(ids["Abihail_4"], ids[son], "parent", "历代志下 11:18–19", "inferred",
        f"据第 18 节末提到的亚比孩，推定第 19 节的「她」指亚比孩，即{people[ids[son]]['name']}的母亲。")

# Names do not identify a person. Include the distinguishing family and verse
# in the reader's search results, including records without known relatives.
parents = defaultdict(list)
for edge in links.values():
    if edge["kind"] == "parent":
        parents[edge["to"]].append(edge)
for p in extra:
    if p["id"].startswith("bd-") and parents[p["id"]]:
        edge = parents[p["id"]][0]
        p["identity"] = f'{people[edge["from"]]["name"]}的{edge["inverse"]} · {edge["ref"]}'

people[ids["Jesus_1"]].update(identity="又称犹士都 · 歌罗西书 4:11", aliases=["犹士都"])
people[ids["Ram_1"]]["aliases"] = ["亚兰"]
people[ids["Abijam_1"]]["aliases"] = ["亚比雅"]
people["jehozadak"]["aliases"] = ["约萨达", "约撒达"]
repeated = Counter((p["name"], p["identity"]) for p in people.values())
ordinal = Counter()
for p in extra:
    group = p["name"], p["identity"]
    if repeated[group] > 1:
        ordinal[group] += 1
        p["identity"] += f" · 同名记录 {ordinal[group]}"

# Keep a verse index separate from the relationship edges: co-occurrence
# is a reading aid and never implies kinship. Do not include any verse text.
mentions = defaultdict(dict)
for row in table("PersonVerse"):
    source = row["person_id"]
    if source not in ids:
        continue
    code, numbers = row["reference_id"].split()
    ch, verse = numbers.split(":")
    book = books[order[code]]
    if source == "YHVH_1" and (book["testament"] != "新约" or not any(
        name in row["person_label"] for name in ("Jesus", "Christ")
    )):
        continue
    if int(ch) > book["chapters"] or not int(verse):
        continue
    key = ids[source]
    if source == "Hashabiah_2" and (code == "NEH" or (code == "1CH" and ch == "9")):
        key = "hashabiah-return"
    if source == "Ishi_2" and row["reference_id"] == "1CH 4:42":
        key = "ishi-simeon"
    if source == "Shimei_4" and row["reference_id"] == "1KI 4:18":
        key = ids["Shimei_3"]
    entries = mentions[f'{book["id"]}:{ch}'].setdefault(verse, [])
    if key not in entries:
        entries.append(key)
mentions["1-chronicles:7"]["20"].append("bered-ephraim")
mentions["1-chronicles:7"]["25"].append("tahan-telah")
mentions["1-chronicles:7"]["15"].append("manasseh")

# Apply only to reviewed references. Fail loudly if a future upstream revision
# has already changed an identity. Never redirect every occurrence of a name.
for refs, old, new in corrections["changes"]:
    assert old or new
    assert not new or new in people, new
    for ref in refs.split():
        chapter, numbers = ref.rsplit(":", 1)
        for n in numbers.split(","):
            entries = mentions[chapter].setdefault(n, [])
            assert not old or old in entries, (ref, old)
            assert not new or new not in entries, (ref, new)
            index = entries.index(old) if old else len(entries)
            if old:
                entries.pop(index)
            if new:
                entries.insert(index, new)

for chapter, verses in list(mentions.items()):
    ordered = sorted(verses, key=int)
    mentions[chapter] = {n: verses[n] for n in ordered if verses[n]}
    if not mentions[chapter]:
        del mentions[chapter]

source = {"author": "Brady Stephenson", "title": "BibleData", "revision": REVISION,
          "url": "https://github.com/BradyStephenson/bible-data",
          "license": "https://creativecommons.org/licenses/by/4.0/",
          "changes": "筛选亲属记录，补充中文译名，合并双向关系并依经文分辨同名与谱系。"}
with (DATA / "family.json").open("w", encoding="utf8") as out:
    def dump(row):
        return json.dumps(row, ensure_ascii=False, separators=(",", ":"))
    out.write('{\n  "source": ' + dump(source))
    for name, entries in [("extra", extra), ("links", links.values())]:
        out.write(f',\n  "{name}": [\n    ' + ",\n    ".join(map(dump, entries)) + "\n  ]")
    out.write(',\n  "mentions": {\n    ' + ",\n    ".join(
        dump(key) + ": " + dump(rows) for key, rows in mentions.items()
    ) + "\n  }\n}\n")
print(f"{len(people)} 个索引条目，{len(links)} 组关系，{len({i for pair in links for i in pair})} 人有关联")
