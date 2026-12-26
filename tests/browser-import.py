from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess, json, time, socket, base64
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['python','-m','http.server',str(port),'--bind','127.0.0.1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 time.sleep(.5)
 with sync_playwright() as p:
  browser=p.chromium.launch(args=['--no-sandbox'])
  for width in [390,768,1024,1440,1600]:
   ctx=browser.new_context(viewport={'width':width,'height':900})
   signed_in={'yes':False}
   uid='fixture-user'
   payload=base64.urlsafe_b64encode(json.dumps({'sub':uid,'exp':int(time.time())+3600}).encode()).decode().rstrip('=')
   jwt='header.'+payload+'.signature'
   def route_fixture(route):
    u=route.request.url
    if u.startswith(origin):return route.continue_()
    if u.startswith('https://esm.sh/@neondatabase/auth'):
     session={'data':{'user':{'id':uid,'email':'fixture@example.test'},'session':{'access_token':jwt}}} if signed_in['yes'] else {'data':None}
     return route.fulfill(status=200,content_type='text/javascript',headers={'Access-Control-Allow-Origin':'*'},body='export function createAuthClient(){return {getSession:async()=>('+json.dumps(session)+')}}')
    if u.endswith('/v1/eduplay/context'):
     headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization','Access-Control-Allow-Methods':'GET, OPTIONS'}
     if route.request.method=='OPTIONS':return route.fulfill(status=204,headers=headers)
     return route.fulfill(status=200,headers=headers,content_type='application/json',body=json.dumps({'authenticated':True,'user_id':uid,'master':False,'scope':'eduplay-context-v1','institutions':[{'id':'fixture-a','name':'Organização A','role':'teacher'},{'id':'fixture-b','name':'Organização B','role':'teacher'}]}))
    return route.abort()
   ctx.route('**/*',route_fixture)
   page=ctx.new_page(); errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
   q=lambda title,id:dict(title=title,id=id,subject='Ciências',questions=[dict(prompt='Animal?',options=['Gato','Pedra','Sol','Copo'],correct=0,type='multiple',difficulty='medium',timeLimit=45,pointsMultiplier=2)])
   old=q('Existente','old');new=q('Importado','new')
   page.goto(origin+'/gamelab/professor/');assert page.locator('#gamelab').is_hidden()
   page.evaluate('q=>localStorage.setItem("anna-eduplay-quizzes-v1", JSON.stringify([q]))',old)
   signed_in['yes']=True
   page.reload()
   try:page.locator('#eduplayOrganization').wait_for(state='visible',timeout=10000)
   except Exception:print('AUTH UI:',page.locator('#authStatus').inner_text(),'ERRORS:',errors,flush=True);raise
   assert page.locator('#gamelab').is_hidden()
   page.locator('#eduplayOrganization').select_option('fixture-a')
   page.locator('#gamelab').wait_for(state='visible')
   data={'name':'quizzes.json','mimeType':'application/json','buffer':json.dumps({'quizzes':[new]}).encode()}
   page.locator('#importQuizzes').set_input_files(data)
   page.wait_for_function('JSON.parse(localStorage.getItem("anna-eduplay-quizzes-v1")).length===2')
   page.locator('#importQuizzes').set_input_files(data)
   page.wait_for_timeout(150)
   assert page.evaluate('JSON.parse(localStorage.getItem("anna-eduplay-quizzes-v1"))')[0]==old
   assert page.evaluate('JSON.parse(localStorage.getItem("anna-eduplay-quizzes-v1")).length')==2
   assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
   page.goto(origin+'/quiz-arena/')
   assert page.locator('#arenaList').get_by_text('Importado').is_visible()
   page.locator('#arenaImport').set_input_files(data)
   page.wait_for_function('document.querySelector("#arenaImportStatus").textContent.includes("1 já existente")')
   page.locator('#arenaList .quiz-row').filter(has_text='Importado').get_by_role('button',name='Jogar').click()
   page.locator('#arenaAnswers button').first.click()
   page.locator('#arenaNext').click()
   assert 'Você acertou 1 de 1' in page.locator('#arenaQuestion').inner_text()
   assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
   assert not errors,errors
   print(f'{width}px: bloqueio visual sem sessão, importação em 2 rotas, repetição, jogo e resultado OK',flush=True)
   ctx.close()
  browser.close()
finally:server.terminate();server.wait()
