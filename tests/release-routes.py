"""Check the published entry points and local resources without requesting user data."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse, unquote
ORIGIN='https://eduplay.annaone.com.br/'
ROOT=Path(__file__).resolve().parents[1]
class HTML(HTMLParser):
    def __init__(self):
        super().__init__(); self.links=[]; self.ids=set()
    def handle_starttag(self, tag, attrs):
        for key,val in attrs:
            if key=='id': self.ids.add(val)
            if (tag,key) in [('a','href'),('script','src'),('link','href'),('img','src')] and val:
                self.links.append((tag,val))
def resolve(page, value):
    u=urlparse(urljoin(ORIGIN+page.relative_to(ROOT).as_posix(),value))
    if u.netloc!=urlparse(ORIGIN).netloc: return None,None
    dest=(ROOT/unquote(u.path.lstrip('/'))).resolve()
    assert dest.is_relative_to(ROOT), value
    if dest.is_dir(): dest=dest/'index.html'
    return dest,u.fragment
pages={}
for p in ROOT.glob('**/index.html'):
    parsed=HTML();parsed.feed(p.read_text(encoding='utf-8'));pages[p]=parsed
count=0
for page, parsed in pages.items():
    for tag,val in parsed.links:
        dest,frag=resolve(page,val)
        if dest is None:continue
        assert dest.is_file(),f'{page.relative_to(ROOT)}: {tag}={val} inexistente'
        if frag and dest in pages:assert frag in pages[dest].ids,f'Âncora inexistente: {val}'
        count+=1
home=ROOT/'index.html'
required={'gamelab/','quiz-arena/','live/','jogar/','stop-arena/','stop-arena/online/','stop-arena/lan/','interactive-games/','gamelab/professor/#cardScan','mission-lab/','interactive-lessons/','study-lab/','offline/'}
links={v for tag,v in pages[home].links if tag=='a'}
assert required<=links,f'Atalho faltante: {required-links}'
assert 'https://annaone.com.br/app/' in links
for name in ['index.html','gamelab/index.html','quiz-arena/index.html']:
    html=(ROOT/name).read_text()
    assert 'Protótipo de desenvolvimento' not in html and 'Modalidade coletiva planejada' not in html, name
print(f'OK {len(pages)} páginas, {count} referências internas (arquivos e âncoras), {len(required)} entradas operacionais verificadas.')
