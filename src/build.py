import base64
import json as _json
import os

D = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(D)


def rd(p):
    with open(os.path.join(D, p), encoding='utf-8') as f:
        return f.read()


# الخطوط: نستخدم fonts.css الجاهز لو موجود، وإلا نبنيها من ملفات woff2
_fonts_css_path = os.path.join(D, 'fonts.css')
if os.path.exists(_fonts_css_path):
    fonts_css = rd('fonts.css')
else:
    fonts = [('ReadexPro', '400', 'arabic'), ('ReadexPro', '600', 'arabic'), ('ReadexPro', '700', 'arabic'),
             ('BalooBhaijaan2', '700', 'arabic'), ('BalooBhaijaan2', '800', 'arabic'),
             ('ReadexPro', '400', 'latin'), ('BalooBhaijaan2', '700', 'latin')]
    css = []
    for fam, wt, sub in fonts:
        p = os.path.join(D, 'fonts', '%s-%s-%s.woff2' % (fam, wt, sub))
        with open(p, 'rb') as f:
            b = base64.b64encode(f.read()).decode()
        css.append("@font-face{font-family:'%s';font-style:normal;font-weight:%s;font-display:swap;src:url(data:font/woff2;base64,%s) format('woff2')}" % (
            'Baloo Bhaijaan 2' if fam == 'BalooBhaijaan2' else 'Readex Pro', wt, b))
    fonts_css = '\n'.join(css)

html = rd('shell.html')
html = html.replace('/*__FONTS__*/', fonts_css).replace('/*__CSS__*/', rd('styles.css'))

# الفهرس: افتراضياً فاضي inline (التطبيق بيحمّل الحزم من library/). LIB_LIMIT>0 بيدفن أول N صف.
_lib = '[]'
LIB_LIMIT = int(os.environ.get('LIB_LIMIT', '0'))
_idx = os.path.join(ROOT, 'library', 'index.json')
if LIB_LIMIT > 0 and os.path.exists(_idx):
    with open(_idx, encoding='utf-8') as f:
        _rows = _json.load(f)
    _rows = _rows[:LIB_LIMIT]
    _lib = _json.dumps(_rows, ensure_ascii=False, separators=(',', ':'))

_det = '{}'
_detp = os.path.join(ROOT, 'library', 'details.json')
if os.path.exists(_detp):
    with open(_detp, encoding='utf-8') as f:
        _det = f.read()

_arsyn = '{}'
_arp = os.path.join(ROOT, 'library', 'ar_syn.json')
if os.path.exists(_arp):
    with open(_arp, encoding='utf-8') as f:
        _arsyn = f.read()

html = html.replace('/*__DATA__*/',
                    rd('data.js') + '\nwindow.LIBRARY_INDEX=' + _lib + ';\nwindow.LIBRARY_DETAILS=' + _det +
                    ';\nwindow.AR_SYN=' + _arsyn + ';').replace('/*__APP__*/', rd('app.js'))
out = os.path.join(ROOT, 'index.html')
with open(out, 'w', encoding='utf-8') as f:
    f.write(html)
print('index.html', os.path.getsize(out), 'bytes')
