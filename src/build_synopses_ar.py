"""مسار «عربي أولًا» الدقيق: نفس المقالة، نسخة عربية.

لكل سجل ملخصه من مقالة إنجليزية، بيجيب وصلات اللغات (langlinks) بتاعة المقالة
ويشوف لو ليها نسخة عربية على ويكيبيديا. لو موجودة، بياخد الملخص العربي منها
وبيخزنه هو الأساس، والإنجليزي بيفضل في السجل كـfallback.

الدقة هنا عالية لأنها مش مطابقة بالاسم: دي نفس المقالة بلغة تانية.
"""
import json
import os
import re
import sys
import urllib.parse

from build_synopses_reverse import api, LICENCE

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
LIB = os.path.join(ROOT, "library")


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


def langlinks_to_ar(titles, size=50):
    out = {}
    for i in range(0, len(titles), size):
        chunk = titles[i:i + size]
        data = api("en", {"action": "query", "titles": "|".join(chunk), "prop": "langlinks",
                          "lllang": "ar", "lllimit": "max", "redirects": 1})
        if not data:
            continue
        q = data.get("query") or {}
        redir = {r["from"]: r["to"] for r in (q.get("redirects") or [])}
        norm_map = {n["to"]: n["from"] for n in (q.get("normalized") or [])}
        for pg in q.get("pages") or []:
            t = pg.get("title")
            src = norm_map.get(t, t)
            src = [k for k, v in redir.items() if v == src] or [src]
            ll = (pg.get("langlinks") or [])
            if ll and ll[0].get("title"):
                out[src[0]] = ll[0]["title"]
    return out


def ar_extracts(titles, size=20):
    out = {}
    for i in range(0, len(titles), size):
        chunk = titles[i:i + size]
        data = api("ar", {"action": "query", "titles": "|".join(chunk), "prop": "extracts",
                          "exintro": 1, "explaintext": 1, "exlimit": "max", "redirects": 1})
        if not data:
            continue
        q = data.get("query") or {}
        redir = {r["from"]: r["to"] for r in (q.get("redirects") or [])}
        norm_map = {n["to"]: n["from"] for n in (q.get("normalized") or [])}
        for pg in q.get("pages") or []:
            t = pg.get("title")
            src = norm_map.get(t, t)
            src = [k for k, v in redir.items() if v == src] or [src]
            ex = (pg.get("extract") or "").strip()
            if len(ex) >= 60:
                out[src[0]] = (clean(ex), pg.get("title", ""))
    return out


def main():
    path = os.path.join(LIB, "syn.json")
    syn = json.load(open(path, encoding="utf-8"))
    todo = [(k, v[3]) for k, v in syn.items()
            if len(v) > 3 and v[1] != "ar" and v[3]]
    if len(sys.argv) > 1:
        todo = todo[:int(sys.argv[1])]
    print("english records to check:", len(todo), flush=True)
    links = langlinks_to_ar([t for _, t in todo])
    print("with an arabic article:", len(links), flush=True)
    got = ar_extracts(list(links.values()))
    print("with an arabic extract:", len(got), flush=True)
    upgraded = 0
    for k, en_title in todo:
        ar_title = links.get(en_title)
        if not ar_title:
            continue
        g = got.get(ar_title)
        if not g:
            continue
        ar_text, real_title = g
        old = syn[k]
        en_fallback = [old[0], old[2], old[3]] if len(old) > 3 else [old[0], old[2], ""]
        syn[k] = [ar_text, "ar", "https://ar.wikipedia.org/wiki/%s" % urllib.parse.quote(real_title.replace(" ", "_")),
                  real_title, LICENCE] + en_fallback
        upgraded += 1
    json.dump(syn, open(path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    ar = sum(1 for v in syn.values() if v[1] == "ar")
    print("upgraded to arabic:", upgraded, "total:", len(syn), "ar:", ar, flush=True)


if __name__ == "__main__":
    main()
