"""يبني ملخصات القصص من ويكيبيديا (عربي أولًا، وإنجليزي كبديل).

- بيستخدم MediaWiki API بس (search + extracts + categories)، مفيش سحب لصفحات HTML.
- النص بيتخزن حرفيًا (اقتباس) مع رابط المقال وترخيص CC BY-SA 4.0.
- لو مفيش مقال مطابق: مفيش إدخال، والتطبيق بيعرض «غير متاح».
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

CONTACT = os.environ.get("CONTACT_EMAIL", "s8ioxh@mail.instinct.com").strip()
UA = "anime-plus-library/1.0 (https://laabora.github.io/anime/; %s)" % CONTACT
LICENCE = "CC BY-SA 4.0"
MAXLAG = "5"
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
LIB = os.path.join(ROOT, "library")

AR_HINT = ("أنمي", "انمي", "مانغا", "مانجا")
EN_HINT = ("anime", "manga", "animated")


def api(lang, params, tries=4):
    """نداء MediaWiki مع maxlag وbackoff (429 / 503 / maxlag)."""
    params = dict(params)
    params.update({"format": "json", "formatversion": "2"})
    host = lang if "." in lang else lang + ".wikipedia.org"
    # maxlag على ويكيبيديا بس: ويكيداتا بترجّع maxlag بتاع queryservice (لاج ٣٠+ ثانية)
    # وده مش لاج الـAPI، وكان بيوقف الاستدعاء ٣٠ ثانية كل مرة.
    if host.endswith("wikipedia.org"):
        params["maxlag"] = MAXLAG
    url = "https://%s/w/api.php?%s" % (host, urllib.parse.urlencode(params))
    delay = 2.0
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "identity"})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.loads(r.read().decode("utf-8"))
            if isinstance(data, dict) and (data.get("error") or {}).get("code") == "maxlag":
                time.sleep(delay)
                delay *= 2
                continue
            return data
        except urllib.error.HTTPError as e:
            if e.code in (429, 503):
                ra = e.headers.get("Retry-After")
                try:
                    wait = float(ra) if ra else delay
                except Exception:
                    wait = delay
                time.sleep(min(wait, 60))
                delay = min(delay * 2, 60)
                continue
            if e.code == 404:
                return None
            time.sleep(delay)
            delay *= 2
        except Exception:
            time.sleep(delay)
            delay *= 2
    return None


def norm_words(t):
    t = re.sub(r"\([^)]*\)", " ", str(t or "").lower())
    t = re.sub(r"[^\w\s]+", " ", t, flags=re.UNICODE)
    return [w for w in t.split() if w]


def title_matches(query, article):
    q = norm_words(query)
    a = norm_words(article)
    if not q or not a:
        return False
    qs = " ".join(q)
    as_ = " ".join(a)
    # عنوان من كلمة واحدة (أو عنوان قصير جدًا): لازم تطابق تام بعد شيل الأقواس،
    # عشان «Monster» متتجابش «Monster Energy» ولا «Berserk» تجيب «Berserk of Gluttony».
    if len(q) <= 2:
        if as_ == qs:
            return True
        # فرق حرف واحد في آخر الكلمة (Haikyuu/Haikyu) مسموح، مش أي زيادة في العنوان
        if len(qs) >= 4 and len(as_) >= 4:
            if as_.startswith(qs) and len(as_) - len(qs) <= 1:
                return True
            if qs.startswith(as_) and len(qs) - len(as_) <= 1:
                return True
        return False
    if qs in as_ or as_ in qs:
        return True
    common = set(q) & set(a)
    return len(common) / float(len(set(q))) >= 0.8


def clean(txt, limit=700):
    if not txt:
        return ""
    txt = re.sub(r"\s+", " ", txt).strip()
    if len(txt) <= limit:
        return txt
    cut = txt[:limit]
    for sep in (". ", "。", "؟ ", "! "):
        i = cut.rfind(sep)
        if i > limit * 0.55:
            return cut[: i + len(sep)].strip()
    return cut.rsplit(" ", 1)[0].strip() + "…"


def api_pages(lang, title, hints, limit=10, exact=True):
    q = 'intitle:"%s"' % title.replace('"', "") if exact else ('"%s" anime' % title.replace('"', "") if lang == "en" else '"%s" أنمي' % title.replace('"', ""))
    data = api(lang, {"action": "query", "generator": "search", "gsrsearch": q, "gsrnamespace": 0,
                      "gsrlimit": limit, "prop": "extracts|categories|pageprops", "exintro": 1,
                      "explaintext": 1, "cllimit": "max", "redirects": 1})
    if not data:
        return []
    out = []
    for p in ((data.get("query") or {}).get("pages") or []):
        extract = p.get("extract") or ""
        cats = " ".join(c.get("title", "") for c in (p.get("categories") or []))
        blob = (cats + " " + extract[:300]).lower()
        if not extract or len(extract) < 60:
            continue
        low = (p.get("title") or "").lower()
        bad = ("list of", "(disambiguation)", "قائمة", "compilation", "film series", "season ", "episode list")
        if any(b in low for b in bad):
            continue
        # مش عايزين مقالات أغاني/ألبومات/سينجلز تتحسب ملخص أنمي
        catlow = " ".join(c.get("title", "") for c in (p.get("categories") or [])).lower()
        if any(k in low for k in ("(song", "(single", "(album", "(soundtrack")):
            continue
        if any(k in catlow for k in ("songs", "singles", "albums", "soundtracks")) and not any(
                k in catlow for k in ("anime", "أنمي")):
            continue
        if not title_matches(title, p.get("title") or ""):
            continue
        if not any(h.lower() in blob for h in hints):
            continue
        # نفضّل مقالة الأنمي/المسلسل على مقالة المانجا أو العمل الأصلي
        score = 0
        cl = blob
        if any(k in cl for k in ("anime", "أنمي", "animated", "animation", "ova", "ona")):
            score += 3
        if any(k in low for k in ("(anime", "(tv series", "(television", "anime", "(ova", "(ona")):
            score += 2
        if "manga" in cl or "مانغا" in cl:
            score += 1
        out.append({"title": p.get("title", ""), "extract": extract,
                    "item": (p.get("pageprops") or {}).get("wikibase_item"), "score": score})
    out.sort(key=lambda x: -x["score"])
    return out


def ar_title_for(item):
    if not item:
        return None
    d = api("www.wikidata.org", {"action": "wbgetentities", "ids": item, "props": "sitelinks",
                                 "sitefilter": "arwiki"})
    if not d:
        return None
    ents = d.get("entities")
    ent = None
    if isinstance(ents, dict):
        ent = ents.get(item)
    elif isinstance(ents, list) and ents:
        ent = ents[0]
    if not ent:
        return None
    return ((ent.get("sitelinks") or {}).get("arwiki") or {}).get("title")


def extract_of(lang, title):
    d = api(lang, {"action": "query", "titles": title, "prop": "extracts|categories", "exintro": 1,
                   "explaintext": 1, "cllimit": "max", "redirects": 1})
    if not d:
        return None
    for p in ((d.get("query") or {}).get("pages") or []):
        ex = p.get("extract") or ""
        cats = " ".join(c.get("title", "") for c in (p.get("categories") or []))
        if len(ex) < 60:
            continue
        hints = AR_HINT if lang == "ar" else EN_HINT
        if not any(h.lower() in (cats + " " + ex[:300]).lower() for h in hints):
            continue
        return {"t": clean(ex), "l": lang, "ti": p.get("title", ""),
                "u": "https://%s.wikipedia.org/wiki/%s" % (lang, urllib.parse.quote(p.get("title", "").replace(" ", "_")))}
    return None


def find_one(lang, title, hints):
    hits = api_pages(lang, title, hints)
    if not hits:
        # بحث حر كبديل لما intitle ميفيدش (عناوين فيها علامات ترقيم أو أرقام زي Haikyuu!! و 86)
        hits = api_pages(lang, title, hints, limit=8, exact=False)
    if not hits:
        return None
    best = hits[0]
    if lang == "en":
        art = ar_title_for(best.get("item"))
        if art:
            got = extract_of("ar", art)
            if got:
                return got
    return {"t": clean(best["extract"]), "l": lang, "ti": best["title"],
            "u": "https://%s.wikipedia.org/wiki/%s" % (lang, urllib.parse.quote(best["title"].replace(" ", "_")))}


def lookup(row):
    _id, title = row[0], row[1]
    got = find_one("en", title, EN_HINT)
    return _id, title, got


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else 400
    letters = sys.argv[2] if len(sys.argv) > 2 else None
    rows = []
    for name in os.listdir(LIB):
        if re.fullmatch(r"[a-z]|_other", name.replace(".json", "")) and name.endswith(".json"):
            if letters and name[0] not in letters:
                continue
            with open(os.path.join(LIB, name), encoding="utf-8") as f:
                rows.extend(json.load(f))
    # ترتيب بالأشهر أولًا: عدد المصادر في الداتاسيت وكيل شعبية (الأعمال المعروفة عندها مصادر أكتر)
    pop = {}
    dbp = os.environ.get("ODB_JSON", "/tmp/odbl/db.json")
    if os.path.exists(dbp):
        with open(dbp, encoding="utf-8") as f:
            for i, e in enumerate(json.load(f).get("data") or []):
                pop[i + 1] = len(e.get("sources") or [])
    rows.sort(key=lambda r: (-(r[6] or 0), -pop.get(r[0], 0)))
    have = {}
    _sp = os.path.join(LIB, "syn.json")
    if os.path.exists(_sp):
        with open(_sp, encoding="utf-8") as f:
            have = json.load(f)
    rows = [r for r in rows if str(r[0]) not in have]
    rows = rows[:limit]
    print("titles to look up:", len(rows), flush=True)

    out = {}
    done = 0
    t0 = time.time()
    with ThreadPoolExecutor(max_workers=5) as ex:
        for _id, title, got in ex.map(lookup, rows):
            done += 1
            if got:
                out[_id] = [got["t"], got["l"], got["u"], got["ti"], LICENCE]
            if done % 100 == 0:
                print("%d/%d  hits=%d  %.0fs" % (done, len(rows), len(out), time.time() - t0), flush=True)

    path = os.path.join(LIB, "syn.json")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            prev = json.load(f)
        for k, v in out.items():
            old = prev.get(k)
            if old is None or (v[1] == "ar" and old[1] != "ar"):
                prev[k] = v
        out = prev
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    ar = sum(1 for v in out.values() if v[1] == "ar")
    print("saved", len(out), "synopses (ar=%d, en=%d)" % (ar, len(out) - ar))


if __name__ == "__main__":
    main()
