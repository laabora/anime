"""يبني index.html من المصادر + حزم المكتبة. يشتغل من أي مكان (يستخدم مسار الملف)."""
import base64, os, json, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
LIB = os.path.join(ROOT, 'library')

def rd(*p):
    with open(os.path.join(*p), encoding='utf-8') as f:
        return f.read()

def fonts_css():
    fc = os.path.join(HERE, 'fonts.css')
    if os.path.exists(fc):
        return rd(fc)
    out = []
    fd = os.path.join(HERE, 'fonts')
    if not os.path.isdir(fd):
        return ''
    for name in sorted(os.listdir(fd)):
        if not name.endswith('.woff2'):
            continue
        fam, wt, sub = name[:-6].split('-')
        b = base64.b64encode(open(os.path.join(fd, name), 'rb').read()).decode()
        fam = 'Baloo Bhaijaan 2' if fam == 'BalooBhaijaan2' else 'Readex Pro'
        out.append("@font-face{font-family:'%s';font-style:normal;font-weight:%s;font-display:swap;"
                   "src:url(data:font/woff2;base64,%s) format('woff2')}" % (fam, wt, b))
    return '\n'.join(out)

def maybe(name, default):
    p = os.path.join(LIB, name)
    return rd(p) if os.path.exists(p) else default

html = rd(HERE, 'shell.html')
html = html.replace('/*__FONTS__*/', fonts_css()).replace('/*__CSS__*/', rd(HERE, 'styles.css'))

lib_index = maybe('index.json', '[]')
LIB_LIMIT = int(os.environ.get('LIB_LIMIT', '20000'))
try:
    rows = json.loads(lib_index)
    rows.sort(key=lambda r: -(r[7] or 0))
    lib_index = json.dumps(rows[:LIB_LIMIT], ensure_ascii=False, separators=(',', ':'))
except Exception as e:
    print('library index skipped:', e, file=sys.stderr)

data = rd(HERE, 'data.js')
data += '\nwindow.LIBRARY_INDEX=' + lib_index + ';'
data += '\nwindow.LIBRARY_DETAILS=' + maybe('details.json', '{}') + ';'
data += '\nwindow.AR_SYN=' + maybe('ar_syn.json', '{}') + ';'

html = html.replace('/*__DATA__*/', data).replace('/*__APP__*/', rd(HERE, 'app.js'))
out = os.path.join(ROOT, 'index.html')
with open(out, 'w', encoding='utf-8') as f:
    f.write(html)
print('index.html', os.path.getsize(out), 'bytes')
