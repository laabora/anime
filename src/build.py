import base64,os,re
D='/tmp/app'
def rd(p): return open(os.path.join(D,p),encoding='utf-8').read()
fonts=[('ReadexPro','400','arabic'),('ReadexPro','600','arabic'),('ReadexPro','700','arabic'),
       ('BalooBhaijaan2','700','arabic'),('BalooBhaijaan2','800','arabic'),
       ('ReadexPro','400','latin'),('BalooBhaijaan2','700','latin')]
css=[]
for fam,wt,sub in fonts:
    p=os.path.join(D,'fonts','%s-%s-%s.woff2'%(fam,wt,sub))
    b=base64.b64encode(open(p,'rb').read()).decode()
    name=fam.replace('BalooBhaijaan2','Baloo').replace('ReadexPro','Readex')
    css.append("@font-face{font-family:'%s';font-style:normal;font-weight:%s;font-display:swap;src:url(data:font/woff2;base64,%s) format('woff2')}"%(
        'Baloo Bhaijaan 2' if fam=='BalooBhaijaan2' else 'Readex Pro',wt,b))
fonts_css='\n'.join(css)
html=rd('shell.html')
html=html.replace('/*__FONTS__*/',fonts_css).replace('/*__CSS__*/',rd('styles.css'))
import json as _json, os as _os
_lib='[]'
LIB_LIMIT=int(os.environ.get('LIB_LIMIT','20000'))
if _os.path.exists(os.path.join(D,'library','index.json')):
    _rows=_json.loads(rd('library/index.json'))
    def _k(r):
        try:
            return -float(r[6] or 0)
        except Exception:
            return 0.0
    _rows.sort(key=_k)
    _rows=_rows[:LIB_LIMIT]
    _lib=_json.dumps(_rows,ensure_ascii=False,separators=(',',':'))
_det='{}'
if _os.path.exists(os.path.join(D,'library','details.json')):
    _det=rd('library/details.json')
_arsyn='{}'
if _os.path.exists(os.path.join(D,'library','ar_syn.json')):
    _arsyn=rd('library/ar_syn.json')
html=html.replace('/*__DATA__*/',rd('data.js')+'\nwindow.LIBRARY_INDEX='+_lib+';\nwindow.LIBRARY_DETAILS='+_det+';\nwindow.AR_SYN='+_arsyn+';').replace('/*__APP__*/',rd('app.js'))
out=os.path.join(D,'index.html')
open(out,'w',encoding='utf-8').write(html)
print('index.html',os.path.getsize(out),'bytes')
