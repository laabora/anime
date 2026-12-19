"""يبني فهرس المكتبة المُجزّأ من داتاسيت ODbL.

المصدر: manami-project/anime-offline-database (ODbL 1.0 + DbCL 1.0).
المخرجات في library/:
  core.json   — أفضل 600 عنوان (بحث فوري + بداية سريعة)
  sec.json    — أقسام محسوبة مسبقًا (الأعلى تقييمًا، الأطول، جديد، مستمر، مكتمل، أفضل 100)
  <letter>.json — حزمة لكل حرف (a..z + _other) بأعمدة مضغوطة
كل الملفات قاعدة بيانات مشتقة تحت ODbL 1.0 (انظر DATA.md).
"""
import json
import os
import sys
import urllib.request

BUILD_REV = "2026-12-18b"
URL = ("https://github.com/manami-project/anime-offline-database/releases/latest/download/"
       "anime-offline-database-minified.json")
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
LIB = os.path.join(ROOT, "library")
CACHE = os.path.join(HERE, ".cache-db.json")


def load_dataset():
    if os.path.exists(CACHE):
        with open(CACHE, encoding="utf-8") as f:
            return json.load(f)
    req = urllib.request.Request(URL, headers={"User-Agent": "anime-plus-build/1.0"})
    with urllib.request.urlopen(req, timeout=180) as r:
        raw = r.read()
    data = json.loads(raw)
    try:
        with open(CACHE, "wb") as f:
            f.write(raw)
    except Exception:
        pass
    return data


def row(i, e):
    y = (e.get("animeSeason") or {}).get("year") or 0
    raw = e.get("score")
    sc = 0.0
    if isinstance(raw, dict):
        sc = float(raw.get("median") or raw.get("arithmeticMean") or 0)
    elif isinstance(raw, (int, float)):
        sc = float(raw)
    pic = e.get("picture") or e.get("thumbnail") or ""
    thumb = e.get("thumbnail") or pic
    syn = [s for s in (e.get("synonyms") or []) if s][:3]
    tags = (e.get("tags") or [])[:8]
    return [i, (e.get("title") or "").strip(), e.get("type") or "UNKNOWN", e.get("episodes") or 0,
            e.get("status") or "UNKNOWN", int(y) if isinstance(y, (int, float)) else 0, sc,
            "|".join(tags), pic, thumb, "|".join(syn)]


def letter_of(title):
    t = (title or "").strip().lower()
    if not t:
        return "_other"
    c = t[0]
    if "a" <= c <= "z":
        return c
    return "_other"


def main():
    d = load_dataset()
    data = d.get("data") or []
    rows = [row(i + 1, e) for i, e in enumerate(data)]
    rows = [r for r in rows if r[1]]
    os.makedirs(LIB, exist_ok=True)

    shards = {}
    for r in rows:
        shards.setdefault(letter_of(r[1]), []).append(r)

    # امسح الحزم القديمة
    for name in os.listdir(LIB):
        if name.endswith(".json") and (len(name) == 6 or name == "_other.json"):
            os.remove(os.path.join(LIB, name))

    for k, rs in shards.items():
        rs.sort(key=lambda r: r[1].lower())
        with open(os.path.join(LIB, k + ".json"), "w", encoding="utf-8") as f:
            json.dump(rs, f, ensure_ascii=False, separators=(",", ":"))

    rated = [r for r in rows if r[6] > 0 and r[4] != "UPCOMING"]
    by_score = sorted(rated, key=lambda r: -r[6])
    core = by_score[:600]
    with open(os.path.join(LIB, "core.json"), "w", encoding="utf-8") as f:
        json.dump(core, f, ensure_ascii=False, separators=(",", ":"))

    def slim(r):
        return r[:10]

    # «الأعلى تقييمًا» لعناوين أنمي حقيقية بتقييمات موثوقة:
    # مكتملة، ٦ حلقات على الأقل، سنة ≥ ١٩٨٠، وتقييم أقل من ١٠
    # (التقييمات ١٠.٠ في المصدر بتتكرر على عناوين لسه ما اتعرضتش أو بأصوات قليلة)
    solid = [r for r in rows if r[4] == "FINISHED" and (r[3] or 0) >= 6 and (r[5] or 0) >= 1980 and 0 < r[6] < 10]
    by_solid = sorted(solid, key=lambda r: (-r[6], -(r[3] or 0)))
    longest = sorted(rows, key=lambda r: -(r[3] or 0))[:20]
    newest = sorted([r for r in rows if r[5] >= 2024 and r[4] != "UPCOMING"], key=lambda r: (-r[5], -r[6]))[:20]
    ongoing = sorted([r for r in rows if r[4] == "ONGOING"], key=lambda r: (-r[5], -r[6]))[:20]
    finished = sorted([r for r in solid if r[6] >= 7.5], key=lambda r: (-r[5], -r[6]))[:20]
    top100 = by_solid[:100]
    sec = {"top_rated": [slim(r) for r in by_solid[:20]], "longest": [slim(r) for r in longest],
           "newest": [slim(r) for r in newest], "ongoing": [slim(r) for r in ongoing],
           "finished": [slim(r) for r in finished], "top100": [slim(r) for r in top100],
           "total": len(rows), "source": "anime-offline-database", "license": "ODbL-1.0",
           "lastUpdate": d.get("lastUpdate")}
    with open(os.path.join(LIB, "sec.json"), "w", encoding="utf-8") as f:
        json.dump(sec, f, ensure_ascii=False, separators=(",", ":"))

    print("rows", len(rows), "shards", len(shards), "core", len(core))


if __name__ == "__main__":
    main()
