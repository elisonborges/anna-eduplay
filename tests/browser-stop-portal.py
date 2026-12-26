"""Browser test of Stop Arena institutional flows, all credentials and API data fictitious."""
from playwright.sync_api import sync_playwright
import base64,json,socket,subprocess,time
from urllib.parse import urlparse
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['python','-m','http.server',str(port),'--bind','127.0.0.1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
uid='fixture-host';jwt='header.'+base64.urlsafe_b64encode(json.dumps({'sub':uid,'exp':int(time.time())+3600}).encode()).decode().rstrip('=')+'.sig'
auth_context={'authenticated':True,'scope':'eduplay-context-v1','user_id':uid,'master':True,'institutions':[{'id':'anna','name':'AnnA One','role':'master'},{'id':'other','name':'Outro','role':'master'}]}
room={'code':'ABCD234','team':'QA PORTAL','categories':['Nome','Animal','CEP','Cor','Objeto','Fruta'],'rounds':1,'duration':60,'round':0,'stage':'lobby','mode':'recreativo','portalManaged':True,'chatAllowed':False,'members':[{'id':'host','name':'QA','emoji':'😀','plays':False}],'host':True,'viewer':'host','score':0,'history':[],'version':1,'capacity':50}
event={'code':'EVEN234','name':'QA CAMPEONATO','portalManaged':True,'teams':[{'name':'Equipe A','roomCode':'ABCD234','score':0,'stage':'lobby','players':1,'round':0},{'name':'Equipe B','roomCode':'ABCD235','score':0,'stage':'lobby','players':1,'round':0}],'config':{'categories':room['categories'],'rounds':1,'duration':60,'mode':'educacional'},'bracket':None,'version':1}
seen=[]
def route_fixture(route):
    url=route.request.url;path=urlparse(url).path
    if url.startswith(origin+'/'):return route.continue_()
    cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}
    if route.request.method=='OPTIONS':return route.fulfill(status=204,headers=cors)
    if url.startswith('https://esm.sh/@neondatabase/auth'):
        session={'data':{'user':{'id':uid,'email':'fixture@example.test'},'session':{'access_token':jwt}}}
        return route.fulfill(status=200,content_type='text/javascript',headers={'Access-Control-Allow-Origin':'*'},body='export function createAuthClient(){return {getSession:async()=>('+json.dumps(session)+')}}')
    if path=='/v1/eduplay/context':result=auth_context
    elif path=='/stop-arena/room':
        body=route.request.post_data_json;op=body['op'];seen.append(('room',op))
        assert route.request.headers.get('authorization')=='Bearer '+jwt
        assert body['organizationId']=='anna'
        if op=='create':
            assert body['listed'] is False
            result={'room':room,'token':'fixture-room'}
        elif op=='recoverHost':
            assert body['code']==room['code'];result={'room':room,'token':'fixture-room'}
        elif op=='state':result={'room':room}
        else:return route.abort()
    elif path=='/stop-arena/event':
        body=route.request.post_data_json;op=body['op'];seen.append(('event',op))
        if op=='state':
            assert not route.request.headers.get('authorization')
            result={'event':event}
        else:
            assert route.request.headers.get('authorization')=='Bearer '+jwt
            assert body['organizationId']=='anna'
            result={'event':event,**({'authorized':True} if op=='manage' else {})}
    else:return route.abort()
    return route.fulfill(status=200,content_type='application/json',headers=cors,body=json.dumps(result))
try:
    time.sleep(.3)
    with sync_playwright() as p:
        browser=p.chromium.launch(args=['--no-sandbox'])
        context=browser.new_context(viewport={'width':390,'height':900});context.route('**/*',route_fixture)
        page=context.new_page();page.goto(origin+'/stop-arena/online/')
        page.locator('#ownerName').fill('QA');page.locator('#teamName').fill('QA PORTAL')
        for cat in room['categories']:page.get_by_role('button',name='+ '+cat,exact=True).click()
        assert page.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1')
        page.get_by_role('button',name='✨ Criar sala e gerar convite').click()
        page.get_by_text(room['code'],exact=True).wait_for(timeout=15000)
        assert ('room','create') in seen
        # Recover managed room in a new browser tab: no reliance on original sessionStorage.
        recovery=context.new_page();recovery.goto(origin+'/stop-arena/online/')
        recovery.locator('#recoverCode').fill(room['code']);recovery.get_by_role('button',name='Recuperar sala').click()
        recovery.get_by_text(room['code'],exact=True).wait_for(timeout=15000);assert ('room','recoverHost') in seen
        # Event create uses institutional context; public view query remains anonymous.
        eventpage=context.new_page();eventpage.goto(origin+'/stop-arena/online/eventos/')
        eventpage.locator('#eventName').fill(event['name']);eventpage.locator('#create').click()
        eventpage.get_by_text(event['code'],exact=True).wait_for(timeout=15000)
        assert ('event','create') in seen
        manage=context.new_page();manage.goto(origin+'/stop-arena/online/campeonato/?evento='+event['code'])
        manage.get_by_role('button',name='Validar acesso do organizador').wait_for(timeout=15000)
        assert not manage.get_by_role('button',name='Encerrar inscrições e sortear').count()
        manage.get_by_role('button',name='Validar acesso do organizador').click()
        manage.get_by_role('button',name='Encerrar inscrições e sortear').wait_for(timeout=15000)
        assert ('event','manage') in seen
        context.close();browser.close()
    print('OK: criação e recuperação de sala, campeonato e gestão central no navegador.')
finally:server.terminate();server.wait(timeout=10)
