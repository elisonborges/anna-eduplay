from playwright.sync_api import sync_playwright
import json, time, socket, subprocess, base64
from urllib.parse import urlparse
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['python','-m','http.server',str(port),'--bind','127.0.0.1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 time.sleep(.4)
 with sync_playwright() as p:
  browser=p.chromium.launch(args=['--no-sandbox'])
  for width in [390,768,1024,1440,1600]:
   # Isolated UI fixture; no calls reach a production service.
   state={'phase':'waiting','index':-1,'count':0,'revision':0,'answered':False,'joined':False,'score':0,'token':None}
   sockets=[]
   def snap(role):
    s={'type':'snapshot','pin':'123456','phase':state['phase'],'participation':'individual','simulation':True,'locked':state['phase']!='waiting','count':state['count'],'index':state['index'],'deadline':int(time.time()*1000)+30000,'serverNow':int(time.time()*1000),'mode':'full','playerCount':int(state['joined']),'answeredCount':int(state['answered']),'revision':state['revision']}
    if role=='host':s.update(host=True,roster=[{'id':'p','name':'Aluno teste','avatar':'🤖','members':[],'score':state['score'],'online':True}] if state['joined'] else [])
    else:s['me']={'id':'p','name':'Aluno teste','avatar':'🤖','members':[],'answered':state['answered'],'score':state['score'] if state['phase'] in ('reveal','finished') else None}
    if state['phase'] in ('question','reveal','finished') and state['index']>=0:s['question']={'prompt':'Teste 1: selecione A.','options':['A','B','C','D'],'answerCount':4,'multiplier':1,**({'correct':0} if state['phase']!='question' else {})}
    if state['phase'] in ('reveal','finished'):s['leaderboard']=[{'name':'Aluno teste','avatar':'🤖','score':state['score']}]
    return s
   def broadcast():
    for ws,role in sockets[:]:
     try:ws.send(json.dumps(snap(role)))
     except:pass
   uid='fixture-master';jwt='header.'+base64.urlsafe_b64encode(json.dumps({'sub':uid,'exp':int(time.time())+3600}).encode()).decode().rstrip('=')+'.sig'
   def route_fixture(route):
    u=route.request.url;path=urlparse(u).path
    if u.startswith(origin):return route.continue_()
    headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}
    if route.request.method=='OPTIONS':return route.fulfill(status=204,headers=headers)
    if u.startswith('https://esm.sh/@neondatabase/auth'):
     session={'data':{'user':{'id':uid,'email':'fixture@example.test'},'session':{'access_token':jwt}}}
     return route.fulfill(status=200,content_type='text/javascript',headers={'Access-Control-Allow-Origin':'*'},body='export function createAuthClient(){return {getSession:async()=>('+json.dumps(session)+')}}')
    if path=='/v1/eduplay/context':value={'authenticated':True,'user_id':uid,'master':True,'scope':'eduplay-context-v1','institutions':[{'id':'anna','name':'AnnA One','role':'master'},{'id':'other','name':'Outras','role':'master'}]}
    elif path=='/health':value={'ready':True,'version':'0.6.0'}
    elif path=='/sessions':value={'pin':'123456','simulation':True}
    elif path.endswith('/config'):value={'participation':'individual','phase':'waiting','simulation':True}
    elif path.endswith('/join'):
     body=route.request.post_data_json
     if state['token'] is None:state['token']=body['token']
     assert body['token']==state['token']
     state['joined']=True;state['revision']+=1;value={'id':'p'};broadcast()
    elif path.endswith('/host-ticket'):value={'token':'ticket','expiresAt':int(time.time()*1000)+120000,'snapshot':snap('host')}
    elif path.endswith('/command'):
     c=route.request.post_data_json['command']
     if c=='prepare':state.update(phase='ready',count=2)
     elif c=='next':state.update(phase='question',index=state['index']+1,answered=False)
     elif c=='reveal':state.update(phase='reveal')
     elif c=='finish':state.update(phase='finished')
     state['revision']+=1;value={'snapshot':snap('host')};broadcast()
    else:return route.abort()
    return route.fulfill(status=200,headers=headers,content_type='application/json',body=json.dumps(value))
   def ws_fixture(ws):
    role={'role':None}
    def message(raw):
     v=json.loads(raw)
     if v['type']=='auth':
      role['role']=v['role'];sockets.append((ws,v['role']));ws.send(json.dumps(snap(v['role'])))
     elif v['type']=='answer':
      state['answered']=True;state['score']=1000;state['revision']+=1;ws.send(json.dumps({'type':'answerReceived','index':v['index']}));broadcast()
    ws.on_message(message)
   def view():
    c=browser.new_context(viewport={'width':width,'height':900});c.route('**/*',route_fixture);c.route_web_socket('**/sessions/*/connect',ws_fixture);page=c.new_page();page.on('dialog',lambda d:d.accept());errors=[];page.on('pageerror',lambda e:errors.append(str(e)));return c,page,errors
   hc,h,he=view();sc,student,se=view()
   h.goto(origin+'/live/');h.locator('#eduplayOrganization').wait_for(state='visible');h.locator('#eduplayOrganization').select_option('other');assert h.locator('#create').is_disabled();h.locator('#eduplayOrganization').select_option('anna');h.locator('#simulation').check();h.locator('#create').click();h.wait_for_function('document.querySelector("#pin").textContent==="123456"');assert h.locator('#hostRoom').is_visible()
   student.goto(origin+'/jogar/?pin=123456');student.locator('#continue').click();student.locator('#name').fill('Aluno teste');student.locator('#join').click();student.locator('#game').wait_for(state='visible');h.wait_for_function('document.querySelector("#hostCount").textContent.includes("1 participante")')
   h.locator('#start').click();h.locator('#next').click();student.locator('#answers button').first.click();h.wait_for_function('document.querySelector("#hostCount").textContent.includes("1 resposta")')
   student.reload();student.locator('#resumeStudent').click();student.locator('#game').wait_for(state='visible');student.wait_for_function('document.querySelector("#answers button")?.disabled===true')
   h.locator('#reveal').click();student.wait_for_function('document.querySelector("#result").textContent.includes("1000 pontos")')
   h.locator('#finishRoom').click();student.wait_for_function('document.querySelector("#gameTitle").textContent.includes("Partida encerrada")')
   assert h.locator('#exportRoom').is_visible() and student.locator('#leaderboard').get_by_text('Placar final').is_visible()
   h.locator('#savePedagogicalReport').click();h.wait_for_function('document.querySelector("#hostStatus").textContent.includes("Resumo anônimo guardado")')
   h.locator('#savePedagogicalReport').click();h.wait_for_function('document.querySelector("#hostStatus").textContent.includes("Resumo já guardado")')
   saved=h.evaluate("""()=>{const d=JSON.parse(localStorage.getItem('anna-eduplay-library-v2:fixture-master:anna'));return d.pedagogicalLive}""")
   assert len(saved)==1 and saved[0]['simulation'] and saved[0]['totalPoints']==1000 and saved[0]['units']==1
   assert 'Aluno teste' not in json.dumps(saved) and 'pin' not in saved[0]

   for page in [h,student]:assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
   assert not he and not se,(he,se)
   print(f'Live {width}px: piloto exclusivo, PIN, entrada, resposta, reconexão e placar final OK',flush=True)
   hc.close();sc.close()
  browser.close()
finally:server.terminate();server.wait()
