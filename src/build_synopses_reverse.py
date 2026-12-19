"""المسار المعكوس: مقالات الأنمي من تصنيفات ويكيبيديا → مطابقة على مكتبتنا.

بيجمّع صفحات من تصنيفات الأنمي (عربي أولًا)، بيجيب الـWikidata item لكل مقالة،
بيجيب العنوان الإنجليزي من الـsitelinks، وبيطابقه على عناوين المكتبة ومرادفاتها.
بعدها بيجيب المقدمة بالعربي (أو الإنجليزي لو مفيش عربي) ويخزّنها مع الإسناد.
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

CONTACT = os.environ.get("CONTACT_EMAIL", "s8ioxh@mail.instinct.com").strip()
UA = "anime-plus-library/1.0 (https://laabora.github.io/anime/; %s)" % CONTACT
LICENCE = "CC BY-SA 4.0"
MAXLAG = "5"
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
LIB = os.path.join(ROOT, "library")


def api(host, params, tries=4):
    params = dict(params)
    params.update({"format": "json", "formatversion": "2"})
    if "." not in host:
        host = host + ".wikipedia.org"
    # maxlag على ويكيبيديا بس: ويكيداتا بترجّع maxlag بتاع queryservice (لاج ٣٠+ ثانية)
    # وده مش لاج الـAPI، وكان بيخلي كل نداء يستنى ٣٠ ثانية.
    if host.endswith("wikipedia.org"):
        params["maxlag"] = MAXLAG
    url = "https://%s/w/api.php?%s" % (host, urllib.parse.urlencode(params))
    delay = 2.0
    for _ in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "identity"})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.loads(r.read().decode("utf-8"))
            if isinstance(data, dict) and (data.get("error") or {}).get("code") == "maxlag":
                time.sleep(delay); delay *= 2; continue
            return data
        except urllib.error.HTTPError as e:
            if e.code in (429, 503):
                ra = e.headers.get("Retry-After")
                try:
                    wait = float(ra) if ra else delay
                except Exception:
                    wait = delay
                time.sleep(min(wait, 60)); delay = min(delay * 2, 60); continue
            if e.code == 404:
                return None
            time.sleep(delay); delay *= 2
        except Exception:
            time.sleep(delay); delay *= 2
    return None


def norm(t):
    t = str(t or "").lower()
    t = re.sub(r"\([^)]*\)", " ", t)
    t = re.sub(r"[^\w\s]+", " ", t, flags=re.UNICODE)
    return " ".join(t.split())


def category_pages(lang, cats, depth=2, cap=12000):
    seen_cats, seen_pages, queue = set(), {}, [(c, 0) for c in cats]
    while queue and len(seen_pages) < cap:
        cat, d = queue.pop(0)
        if cat in seen_cats:
            continue
        seen_cats.add(cat)
        cont = None
        while True:
            p = {"action": "query", "list": "categorymembers", "cmtitle": cat, "cmlimit": "500",
                 "cmtype": "page|subcat"}
            if cont:
                p["cmcontinue"] = cont
            data = api(lang, p)
            if not data:
                break
            for m in ((data.get("query") or {}).get("categorymembers") or []):
                if m.get("ns") == 14:
                    if d + 1 < depth:
                        queue.append((m["title"], d + 1))
                elif m.get("ns") == 0:
                    seen_pages[m["title"]] = True
            cont = data.get("continue", {}).get("cmcontinue")
            if not cont or len(seen_pages) >= cap:
                break
    return list(seen_pages)


def batch_props(lang, titles, props="pageprops", extra=None, size=50):
    out = {}
    for i in range(0, len(titles), size):
        chunk = titles[i:i + size]
        p = {"action": "query", "titles": "|".join(chunk), "prop": props, "redirects": 1}
        if extra:
            p.update(extra)
        data = api(lang, p)
        if not data:
            continue
        q = data.get("query") or {}
        redir = {r["from"]: r["to"] for r in (q.get("redirects") or [])}
        norm_map = {n["to"]: n["from"] for n in (q.get("normalized") or [])}
        for pg in q.get("pages") or []:
            t = pg.get("title")
            src = norm_map.get(t, t)
            src = [k for k, v in redir.items() if v == src] or [src]
            out[src[0]] = pg
    return out


def wikidata_en_titles(items):
    out = {}
    items = [i for i in items if i]
    for i in range(0, len(items), 50):
        chunk = items[i:i + 50]
        data = api("www.wikidata.org", {"action": "wbgetentities", "ids": "|".join(chunk),
                                        "props": "sitelinks", "sitefilter": "enwiki"})
        if not data:
            continue
        ents = data.get("entities")
        ent_list = list(ents.values()) if isinstance(ents, dict) else (ents or [])
        for e in ent_list:
            if not e:
                continue
            t = ((e.get("sitelinks") or {}).get("enwiki") or {}).get("title")
            if t:
                out[e.get("id")] = t
    return out


def load_library_index():
    idx = {}
    for name in os.listdir(LIB):
        if not name.endswith(".json") or name in ("sec.json", "core.json", "syn.json", "syn_partial.json"):
            continue
        try:
            rows = json.load(open(os.path.join(LIB, name), encoding="utf-8"))
        except Exception:
            continue
        for r in rows:
            if not isinstance(r, list) or len(r) < 10:
                continue
            for t in [r[1]] + (r[10].split("|") if len(r) > 10 and r[10] else []):
                n = norm(t)
                if n and n not in idx:
                    idx[n] = r[0]
    return idx


CATS = {
    "ar": [
        "تصنيف:أنمي", "تصنيف:أفلام أنمي", "تصنيف:مسلسلات أنمي", "تصنيف:أوفا", "تصنيف:أونا",
        "تصنيف:مانغا", "تصنيف:روايات خفيفة",
    ],
    "en": [
        "Category:Anime", "Category:Anime series", "Category:Anime films",
        "Category:Japanese animated films", "Category:Anime OVAs", "Category:Anime television series",
        "Category:Anime feature films", "Category:Manga", "Category:Manga series", "Category:Light novels",
        "Category:Anime and manga by genre", "Category:Action anime and manga", "Category:Comedy anime and manga",
        "Category:Sports anime and manga", "Category:Fantasy anime and manga",
        "Category:Science fiction anime and manga", "Category:Romance anime and manga",
        "Category:Drama anime and manga", "Category:Horror anime and manga", "Category:Mystery anime and manga",
        "Category:Slice of life anime and manga",
    ],
    "fr": [
        "Catégorie:Anime", "Catégorie:Série télévisée d'animation japonaise",
        "Catégorie:Film d'animation japonais", "Catégorie:Manga",
    ],
}


HINT_OK = ("anime", "manga", "manhwa", "manhua", "donghua", "animated", "animation",
           "light novel", "web novel", "ova", "ona", "أنمي", "انمي", "مانغا", "مانجا",
           "رسوم متحركة", "رواية خفيفة", "أوفا", "كرتون", "أنيمي")
WORK_WORDS = ("anime", "manga", "light novel", "novel", "film", "ova", "ona", "series", "animated", "animation")
BAD_TITLE = ("list of", "(disambiguation)", "قائمة", "(song", "(single", "(album",
             "(soundtrack", "episode list", "film series")


def cats_for(lang, titles, size=20):
    """يرجّع {title: نص التصنيفات + أول 400 حرف من المقالة} لكل عنوان."""
    out = {}
    for i in range(0, len(titles), size):
        chunk = titles[i:i + size]
        data = api(lang, {"action": "query", "titles": "|".join(chunk),
                          "prop": "categories|extracts", "exintro": 1, "explaintext": 1,
                          "exlimit": "max", "cllimit": "max", "redirects": 1})
        if not data:
            continue
        q = data.get("query") or {}
        redir = {r["from"]: r["to"] for r in (q.get("redirects") or [])}
        norm_map = {n["to"]: n["from"] for n in (q.get("normalized") or [])}
        for pg in q.get("pages") or []:
            t = pg.get("title")
            src = norm_map.get(t, t)
            src = [k for k, v in redir.items() if v == src] or [src]
            cats = " ".join(c.get("title", "") for c in (pg.get("categories") or [])).lower()
            ex = (pg.get("extract") or "")[:400].lower()
            out[src[0]] = (cats + " " + ex).strip()
    return out


def verify_all(path):
    """يتأكد إن كل سجل ملخصه من مقالة أنمي/مانجا حقيقية، ويشيل الغلط.

    بيقارن تصنيفات المقالة على ويكيبيديا: لو المقالة مش تحت أي تصنيف أنمي/مانجا/رواية خفيفة
    (وكانت ليها تصنيفات فعلًا) السجل بيتشال.
    """
    if not os.path.exists(path):
        return 0, 0
    syn = json.load(open(path, encoding="utf-8"))
    by_lang = {}
    for k, v in syn.items():
        if len(v) > 3 and v[3]:
            by_lang.setdefault(v[1], []).append((k, v[3]))
    drop = []
    for lang, pairs in by_lang.items():
        titles = sorted({t for _, t in pairs})
        cats = cats_for(lang, titles)
        for k, t in pairs:
            cl = cats.get(t)
            if cl is None or not cl.strip():
                continue  # مفيش تصنيفات: منسيبها زي ما هي
            if not any(h in cl for h in HINT_OK):
                drop.append(k)
            elif any(b in t.lower() for b in BAD_TITLE):
                drop.append(k)
    for k in drop:
        syn.pop(k, None)
    json.dump(syn, open(path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    return len(syn), len(drop)


def merge_pref_ar(prev, out):
    """يدمج بدون ما ينزّل جودة موجود: العربي بيفضل، والإنجليزي مبيستبدلش عربي."""
    for k, v in out.items():
        old = prev.get(k)
        if old is None:
            prev[k] = v
        elif v[1] == "ar" and old[1] != "ar":
            prev[k] = v
    return prev


def main():
    lang = sys.argv[1] if len(sys.argv) > 1 else "ar"
    depth = int(sys.argv[2]) if len(sys.argv) > 2 else 3
    cap = int(sys.argv[3]) if len(sys.argv) > 3 else 20000
    cats = CATS.get(lang) or CATS["en"]
    print("collecting categories on", lang, flush=True)
    pages = category_pages(lang, cats, depth=depth, cap=cap)
    print("pages collected:", len(pages), flush=True)

    if lang == "en":
        idx0 = load_library_index()
        matched = {}
        for t in pages:
            lid = idx0.get(norm(t))
            if lid and lid not in matched:
                matched[lid] = t
        print("direct en matches:", len(matched), flush=True)
        items = {}
        en = {}
        props = {}
    else:
        props = batch_props(lang, pages)
        items = {}
        for t, pg in props.items():
            it = (pg.get("pageprops") or {}).get("wikibase_item")
            if it:
                items[t] = it
        print("with wikidata item:", len(items), flush=True)

        en = wikidata_en_titles(list(items.values()))
        print("with en title:", len(en), flush=True)

        idx = load_library_index()
        print("library index keys:", len(idx), flush=True)

        matched = {}
        for t, it in items.items():
            et = en.get(it)
            if not et:
                continue
            lid = idx.get(norm(et))
            if lid and lid not in matched:
                matched[lid] = t
        print("matched to library:", len(matched), flush=True)

    # المقدمات على دفعات
    out = {}
    titles = list(matched.values())
    for i in range(0, len(titles), 20):
        chunk = titles[i:i + 20]
        data = api(lang, {"action": "query", "titles": "|".join(chunk), "prop": "extracts|categories",
                          "exintro": 1, "explaintext": 1, "cllimit": "max", "redirects": 1})
        if not data:
            continue
        q = data.get("query") or {}
        redir = {r["from"]: r["to"] for r in (q.get("redirects") or [])}
        norm_map = {n["to"]: n["from"] for n in (q.get("normalized") or [])}
        by_title = {}
        for pg in q.get("pages") or []:
            t = pg.get("title")
            src = norm_map.get(t, t)
            src = [k for k, v in redir.items() if v == src] or [src]
            by_title[src[0]] = pg
        for lib_id, art in matched.items():
            if art not in chunk:
                continue
            pg = by_title.get(art)
            if not pg:
                continue
            ex = (pg.get("extract") or "").strip()
            if len(ex) < 60:
                continue
            if len(ex) > 700:
                cut = ex[:700]
                j = max(cut.rfind(". "), cut.rfind("。"))
                ex = cut[:j + 1] if j > 400 else cut
            out[str(lib_id)] = [re.sub(r"\s+", " ", ex), lang, "https://%s.wikipedia.org/wiki/%s" % (
                lang, urllib.parse.quote(pg.get("title", "").replace(" ", "_"))), pg.get("title", ""), LICENCE]
        if i % 200 == 0:
            _p = os.path.join(LIB, "syn.json")
            _prev = json.load(open(_p, encoding="utf-8")) if os.path.exists(_p) else {}
            merge_pref_ar(_prev, out)
            json.dump(_prev, open(_p, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        print("extracts %d/%d, stored %d" % (min(i + 20, len(titles)), len(titles), len(out)), flush=True)

    path = os.path.join(LIB, "syn.json")
    prev = {}
    if os.path.exists(path):
        prev = json.load(open(path, encoding="utf-8"))
    merge_pref_ar(prev, out)
    json.dump(prev, open(path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    total, dropped = verify_all(path)
    print("total synopses now:", total, "added:", len(out), "dropped_by_verify:", dropped, flush=True)


if __name__ == "__main__":
    main()
