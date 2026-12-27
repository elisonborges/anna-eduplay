"""GameLab compact focus and unified private catalog: synthetic Portal only."""
from playwright.sync_api import sync_playwright
import json,time,socket,subprocess,base64
from urllib.parse import urlparse
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['python','-m','http.server',str(port),'--bind','127.0.0.1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
uid='qa-workspace';jwt='h.'+base64.urlsafe_b64encode(json.dumps({'sub':uid,'exp':int(time.time())+3600}).encode()).decode().rstrip('=')+'.s'
ctx={'authenticated':True,'user_id':uid,'master':True,'scope':'eduplay-context-v1','institutions':[{'id':'anna','name':'AnnA One','role':'master'},{'id':'other','name':'Outra organização','role':'master'}]}
def fixture(route):
    u=route.request.url;path=urlparse(u).path
    if u.startswith(origin+'/'):return route.continue_()
    headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}
    if route.request.method=='OPTIONS':return route.fulfill(status=204,headers=headers)
    if u.startswith('https://esm.sh/@neondatabase/auth'):
        session={'data':{'user':{'id':uid,'email':'fixture@example.test'},'session':{'access_token':jwt}}}
        return route.fulfill(status=200,content_type='text/javascript',headers={'Access-Control-Allow-Origin':'*'},body='export function createAuthClient(){return {getSession:async()=>('+json.dumps(session)+')}}')
    if path=='/v1/eduplay/context':return route.fulfill(status=200,headers=headers,content_type='application/json',body=json.dumps(ctx))
    return route.abort()
try:
    time.sleep(.3)
    with sync_playwright() as p:
        browser=p.chromium.launch(args=['--no-sandbox'])
        author=browser.new_context(viewport={'width':390,'height':900});author.route('**/*',fixture);page=author.new_page()
        page.on('dialog',lambda d:d.accept());page.goto(origin+'/gamelab/professor/')
        page.locator('#eduplayOrganization').wait_for(timeout=15000);assert page.locator('#studioNavigator').is_hidden();assert page.locator('#studioCatalog').is_hidden()
        page.locator('#eduplayOrganization').select_option('anna');page.locator('#studioNavigator').wait_for(state='visible')
        nav=lambda id:page.locator(f'#studioNavigator [data-workspace-target="{id}"]')
        # Author a quiz and four real example types via existing editors in focus mode.
        nav('gamelab').click();assert page.locator('#interactiveGames').is_hidden()
        page.locator('#newQuiz').click();page.locator('#quizTitle').fill('Ciências QA')
        page.locator('#questions .prompt').first.fill('Qual é a resposta?')
        for i,t in enumerate(['A','B','C','D']):page.locator('#questions .option').nth(i).fill(t)
        page.locator('#questions').get_by_role('radio',name='Marcar alternativa A como correta').click();page.locator('#saveQuiz').click()
        page.locator('#quizList').get_by_text('Ciências QA',exact=True).wait_for()
        for panel,prefix,title in [('interactiveGames','ig','Jogo QA'),('missionLab','ml','Missão QA'),('interactiveLessons','il','Aula QA'),('studyLab','sl','Baralho QA')]:
            nav(panel).click();assert page.locator('#gamelab').is_hidden();assert page.locator('#'+panel).is_visible()
            page.locator('#'+prefix+'Example').click();page.locator('#'+prefix+'Title').fill(title)
            page.locator('#'+prefix+'Save').click();page.locator('#'+prefix+'Library').get_by_text(title,exact=True).wait_for()
        nav('studioCatalog').click()
        assert page.locator('#catalogRows .studio-catalog-row').count()==5
        assert '5 de 5' in page.locator('#catalogCount').inner_text()
        before=page.evaluate("localStorage.getItem('anna-eduplay-library-v2:qa-workspace:anna')")
        page.locator('#catalogQuery').fill('ciencias');assert page.locator('#catalogRows .studio-catalog-row').count()==1
        page.locator('#catalogKind').select_option('mission');assert page.locator('#catalogRows .studio-catalog-row').count()==0
        page.locator('#catalogQuery').fill('');assert page.locator('#catalogRows .studio-catalog-row').count()==1
        assert page.evaluate("localStorage.getItem('anna-eduplay-library-v2:qa-workspace:anna')")==before
        page.locator('#catalogRows').get_by_role('button',name='Abrir Missão QA no acervo').click()
        assert page.locator('#mlSearch').input_value()=='Missão QA';assert page.locator('#missionLab').is_visible();assert page.locator('#studyLab').is_hidden()
        page.locator('#mlSearch').fill('missao');assert page.locator('#mlLibrary .ig-list-row').count()==1
        page.locator('#mlLibrary').get_by_role('button',name='Duplicar missão').click()
        assert page.locator('#mlLibrary .ig-list-row').count()==2
        page.locator('#mlLibrary .ig-list-row').filter(has_text='Missão QA (cópia)').get_by_role('button',name='Arquivar missão').click()
        nav('studioCatalog').click();page.locator('#catalogState').select_option('archived')
        assert page.locator('#catalogRows .studio-catalog-row').count()==1
        page.locator('#catalogRows').get_by_role('button',name='Abrir Missão QA (cópia) no acervo').click()
        assert page.locator('#mlFilter').input_value()=='archived'
        page.locator('#mlLibrary').get_by_role('button',name='Reativar missão').click()
        nav('studioCatalog').click();page.locator('#catalogState').select_option('all');page.locator('#catalogKind').select_option('all')
        assert page.locator('#catalogRows .studio-catalog-row').count()==6
        # Pagination covers many records without exporting or touching them.
        page.evaluate("""()=>{const v=window.AnnaScopedLibrary.open(localStorage,'qa-workspace','anna'),d=v.read(),q=d.quizzes[0];v.replace({quizzes:[...d.quizzes,...Array.from({length:13},(_,i)=>({...q,id:'qa-'+i,title:'QA '+i}))]},d.revision)}""")
        page.locator('#catalogRefresh').click();assert page.locator('#catalogRows .studio-catalog-row').count()==12
        assert 'Página 1 de 2' in page.locator('#catalogPage').inner_text();page.locator('#catalogNext').click()
        assert page.locator('#catalogRows .studio-catalog-row').count()==7
        page.locator('#catalogSort').select_option('title');assert page.locator('#catalogRows .studio-catalog-row').count()==12
        for width in [320,390,768,1024,1440,1600]:
            page.set_viewport_size({'width':width,'height':900})
            assert page.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),f'Overflow catálogo {width}'
        # Changing selected organization removes all previous metadata and unavailable pilot buttons.
        page.locator('#eduplayOrganization').select_option('other')
        assert page.locator('#studioCatalog').is_hidden();assert page.locator('#catalogRows').inner_text()==''
        assert nav('interactiveGames').is_hidden() and nav('cardScan').is_hidden()
        nav('studioCatalog').click();assert '0 de 0' in page.locator('#catalogCount').inner_text()
        assert page.locator('#catalogKind option[value=game]').evaluate('(o)=>o.disabled && o.hidden')
        page.locator('#eduplayOrganization').select_option('anna');nav('studioCatalog').click()
        assert '19 de 19' in page.locator('#catalogCount').inner_text()
        nav('all').click();assert page.locator('#gamelab').is_visible() and page.locator('#studyLab').is_visible()
        print('OK autoria real 5 tipos, foco, busca, filtros, duplicação/arquivo/restauração, paginação, 6 resoluções, escopo e preservação.')
        author.close();browser.close()
finally:server.terminate();server.wait(timeout=10)
