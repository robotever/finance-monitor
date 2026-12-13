"""Isolated, locked 15-minute collector and authenticated derived-data publisher."""
import argparse,fcntl,hashlib,json,os,re,ssl,subprocess,time,urllib.parse,urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from .etf_observation_job import atomic
from .market_observation_data import Rest, SH, collect_observation, limit_up_reason_breadth
from . import hourly_plan
from .dragon_flow import refresh as refresh_flow
from .market_attention import update_attention

def bucket(now):
 local=now.astimezone(ZoneInfo('Asia/Shanghai'));minute=local.hour*60+local.minute
 if local.weekday()>=5 or not (575<=minute<=695 or 780<=minute<=935 or 960<=minute<=975):return None
 return local.strftime('%Y-%m-%dT')+f'{minute//60:02}:{minute%60//15*15:02}'

def publication_payload(data):
 return {k:v for k,v in data.items() if k!='turnover'} if os.environ.get('MARKET_OBSERVATION_PUBLISH_TURNOVER')=='0' else data

def publish(payload,url,token):
 u=urllib.parse.urlparse(url)
 if u.scheme!='https' or (u.hostname!='newsmonitor.pages.dev' and not (u.hostname or '').endswith('.newsmonitor.pages.dev')) or u.port not in (None,443) or u.path!='/api/market-observation' or u.query or u.fragment or u.username or u.password:raise ValueError('INVALID_PUBLISH_DESTINATION')
 if not token:raise ValueError('NO_PUBLISH_CREDENTIAL')
 class NoRedirect(urllib.request.HTTPRedirectHandler):
  def redirect_request(self,*args,**kwargs):raise ValueError('REDIRECT_DENIED')
 import certifi
 op=urllib.request.build_opener(NoRedirect(),urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=certifi.where())))
 req=urllib.request.Request(url,data=json.dumps(payload,ensure_ascii=False,separators=(',',':')).encode(),headers={'Content-Type':'application/json','Accept':'application/json','Authorization':'Bearer '+token,'User-Agent':'FinanceMonitorMarketDashboard/1.0'},method='POST')
 with op.open(req,timeout=45) as r:reply=json.load(r)
 if reply.get('ok') is not True:raise ValueError('PUBLICATION_FAILED')

def validate_file(path,repo):
 script="import{readFileSync}from'node:fs';import{validateMarketObservation}from'./src/features/market-observation/model.mjs';const p=validateMarketObservation(JSON.parse(readFileSync(process.argv[1],'utf8')));console.log(JSON.stringify({marketDate:p.marketDate,snapshotAt:p.snapshotAt}));"
 r=subprocess.run(['/usr/local/bin/node','--input-type=module','-e',script,str(path)],cwd=repo,capture_output=True,timeout=15)
 if r.returncode:raise ValueError('INVALID_MARKET_OBSERVATION')

def main():
 project=Path(os.environ.get('MARKET_DASHBOARD_PROJECT_ROOT',Path.home()/'Codex/Financial Knowledge Repository'));repo=Path(__file__).resolve().parents[2]
 p=argparse.ArgumentParser();p.add_argument('--state-root',type=Path,default=project/'state/market-observation');p.add_argument('--force',action='store_true');p.add_argument('--no-publish',action='store_true');mode=p.add_mutually_exclusive_group();mode.add_argument('--publish-only',action='store_true');mode.add_argument('--refresh-research',action='store_true',help='Refresh attention and limit-up notes without changing the saved market quote timestamps.');p.add_argument('--url',default='https://newsmonitor.pages.dev/api/market-observation');a=p.parse_args();root=a.state_root.resolve();root.mkdir(parents=True,exist_ok=True,mode=0o700)
 with (root/'service.lock').open('w') as lock:
  try:fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
  except BlockingIOError:print('{"status":"already_running"}');return 0
  try:
   slot=bucket(datetime.now(ZoneInfo('Asia/Shanghai')));marker=root/'attempt.json';last=json.loads(marker.read_text()) if marker.exists() else {}
   now=datetime.now(SH)
   def plans(snapshot=None):
    try:return hourly_plan.refresh(root,project,snapshot)
    except Exception as exc:
     print('HOURLY_PLAN_RETRY',type(exc).__name__)
     return []
   history=plans()
   flow_path=root/'dragon.json'
   evening=not (a.publish_only or a.refresh_research or a.force) and now.weekday()<5 and now.hour in (18,19,20,21) and now.minute<10
   if evening:
    slot=now.strftime('dragon-%Y-%m-%d-%H')
    if last.get('slot')==slot and last.get('ok'):return 0
    if not flow_path.exists() or json.loads(flow_path.read_text())['date']<now.date().isoformat():
     refresh_flow(project,root)
   regular=not (a.publish_only or a.refresh_research or evening)
   if regular and not a.force:
    if slot is None or last.get('slot')==slot and last.get('ok') is True:return 0
    if marker.exists() and time.time()-marker.stat().st_mtime<120:return 0
   latest=root/'latest.json'
   if regular:
    atomic(marker,{'slot':slot,'ok':False});data=collect_observation(state_root=root,project_root=project)
    previous={}
    if latest.exists():
     previous=json.loads(latest.read_text());validate_file(latest,repo)
     if data['marketDate']<previous['marketDate'] or datetime.fromisoformat(data['snapshotAt'])<datetime.fromisoformat(previous['snapshotAt']):raise ValueError('OBSOLETE_CAPTURE')
    update_attention(data,previous,project,root)
    candidate=root/'candidate.json';atomic(candidate,data)
    try:validate_file(candidate,repo)
    except ValueError:
     if not data.pop('attention',None):raise
     if 'attention' in previous:data['attention']=previous['attention']
     atomic(candidate,data);validate_file(candidate,repo)
    if previous:atomic(root/'previous.json',previous)
    atomic(latest,data)
    history=plans(data) or history
   else:
    data=json.loads(latest.read_text());validate_file(latest,repo)
    if a.refresh_research:
     if not update_attention(data,data,project,root):raise ValueError('ATTENTION_UNAVAILABLE')
     relay=data['details']['relay']
     if 'reasonBreadth' not in relay:
      try:
       day=relay['date']; midnight=int(datetime.fromisoformat(day).replace(tzinfo=SH).timestamp()*1000)
       pool=Rest(project,root/'market-attention-private').paged('special-data/limit-up-pool',date_ms=midnight)
       relay['reasonBreadth']=limit_up_reason_breadth(pool,day)
      except (OSError,ValueError,TypeError,KeyError):pass
     candidate=root/'research-candidate.json';atomic(candidate,data);validate_file(candidate,repo);atomic(latest,data)
   if a.no_publish:print(json.dumps({'status':'collected','marketDate':data['marketDate'],'snapshotAt':data['snapshotAt']}));return 0
   wire=publication_payload(data)
   if history:wire={**wire,"hourlyPlan":history}
   if flow_path.exists():
    flow=json.loads(flow_path.read_text())
    wire={**wire,'dragonFlow':flow}
   digest=hashlib.sha256(json.dumps(wire,sort_keys=True).encode()).hexdigest();pub=root/'published.json';old=json.loads(pub.read_text()) if pub.exists() else {}
   if old.get('digest')!=digest or old.get('url')!=a.url or a.force:
    publish(wire,a.url,os.environ.get('MARKET_DASHBOARD_PUBLISH_TOKEN',''));atomic(pub,{'digest':digest,'url':a.url,'snapshotAt':data['snapshotAt']})
   if regular or evening:atomic(marker,{'slot':slot,'ok':True})
   print(json.dumps({'status':'published','marketDate':data['marketDate'],'snapshotAt':data['snapshotAt']}));return 0
  except Exception as e:
   code=str(e)
   if code=='NON_TRADING_DAY':
    atomic(marker,{'slot':slot,'ok':True});print(json.dumps({'status':'non_trading_day'}));return 0
   safe=code if re.fullmatch(r'[A-Z][A-Z0-9_]*(?::[a-z0-9/_-]+)?',code) else type(e).__name__
   print(json.dumps({'status':'market_observation_failed','safeError':safe}));return 1
if __name__=='__main__':raise SystemExit(main())
