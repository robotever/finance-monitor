"""Independent daily research capture. No old observation state or scores are written."""
import argparse,fcntl,hashlib,json,math,os,re,ssl,subprocess,time,urllib.parse,urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from .etf_observation_job import atomic

def build_payload(*args,**kwargs):
 from .strategy_environment_data import build_payload as build
 return build(*args,**kwargs)

def slot(now):
 local=now.astimezone(ZoneInfo('Asia/Shanghai'))
 return local.strftime('%Y-%m-%d')+('-post' if local.hour*60+local.minute>=915 else '-pre')

def publish(payload,url,token):
 u=urllib.parse.urlparse(url)
 if u.scheme!='https' or (u.hostname!='newsmonitor.pages.dev' and not (u.hostname or '').endswith('.newsmonitor.pages.dev')) or u.port not in (None,443) or u.path!='/api/strategy-environment' or u.query or u.fragment or u.username or u.password:raise ValueError('INVALID_PUBLISH_DESTINATION')
 if not token:raise ValueError('NO_PUBLISH_CREDENTIAL')
 class NoRedirect(urllib.request.HTTPRedirectHandler):
  def redirect_request(self,*args,**kwargs):raise ValueError('REDIRECT_DENIED')
 import certifi
 op=urllib.request.build_opener(NoRedirect(),urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=certifi.where())))
 req=urllib.request.Request(url,data=json.dumps(payload,ensure_ascii=False,separators=(',',':')).encode(),headers={'Content-Type':'application/json','Accept':'application/json','Authorization':'Bearer '+token,'User-Agent':'FinanceMonitorMarketDashboard/1.0'},method='POST')
 with op.open(req,timeout=45) as r:reply=json.load(r)
 if reply.get('ok') is not True:raise ValueError('PUBLICATION_FAILED')

def validate_file(path,repo):
 script="import{readFileSync}from'node:fs';import{validateStrategyEnvironment}from'./src/features/strategy-environment/model.mjs';const p=validateStrategyEnvironment(JSON.parse(readFileSync(process.argv[1],'utf8')));console.log(JSON.stringify({marketDate:p.marketDate,snapshotAt:p.cutoffAt}));"
 r=subprocess.run(['/usr/local/bin/node','--input-type=module','-e',script,str(path)],cwd=repo,capture_output=True,timeout=15)
 if r.returncode:raise ValueError('INVALID_STRATEGY_ENVIRONMENT')

def capture_auxiliary(root,cutoff,repo):
 result=subprocess.run(['/usr/local/bin/node',str(repo/'tools/market_dashboard/strategy_environment_auxiliary.mjs'),str(root/'auxiliary'),cutoff],cwd=repo,capture_output=True,timeout=60,check=True)
 return json.loads(result.stdout)

def core_complete(data):
 c=data.get('coverage',{});i=data.get('index',{});b=data.get('breadth',{})
 values=[i.get(k) for k in ('close','ma20','ma60','return5d','ma20Change5d')]+[b.get('percent'),b.get('changePp')]
 return data.get('status')!='stale' and c.get('valid',0)>=1000 and c.get('ratio',0)>=.8 and all(type(v) in (int,float) and math.isfinite(v) for v in values)

def run(root,project,repo,*,now=None,force=False,no_publish=False,publish_only=False,url='https://newsmonitor.pages.dev/api/strategy-environment'):
 now=now or datetime.now(ZoneInfo('Asia/Shanghai'));key=slot(now);marker=root/'attempt.json'
 last=json.loads(marker.read_text()) if marker.exists() else {}
 # Capture auxiliary context through the day even when daily core is already current.
 # Failure never changes old scores or manufactures a valid contextual observation.
 try:capture_auxiliary(root,now.isoformat(),repo)
 except (OSError,ValueError,subprocess.SubprocessError):pass
 if not force and not publish_only:
  if last.get('slot')==key and last.get('ok') is True and (no_publish or last.get('published') is True):return {'status':'already_current'}
  if last.get('ok') is not True and marker.exists() and time.time()-marker.stat().st_mtime<1500:return {'status':'retry_later'}
 if not publish_only:
  atomic(marker,{'slot':key,'ok':False})
  data=build_payload(project)
  try:data['auxiliary']=capture_auxiliary(root,data['cutoffAt'],repo)
  except (OSError,ValueError,subprocess.SubprocessError):pass
  data['sources'].extend([
   {'name':'辅助背景：Cboe VIX日线','url':'https://cdn.cboe.com/api/global/us_indices/daily_prices/VIX_History.csv','asOf':None},
   {'name':'辅助背景：美国财政部日收益率','url':'https://home.treasury.gov/resource-center-data-chart-center/interest-rates','asOf':None},
   {'name':'辅助背景：新浪财经外汇日线','url':'https://finance.sina.com.cn/forex/','asOf':None},
   {'name':'官方政策目录（需通过收盘截断）','url':'https://www.gov.cn/zhengce/zuixin/ZUIXINZHENGCE.json','asOf':None}])
  candidate=root/'candidate.json';atomic(candidate,data);validate_file(candidate,repo)
  latest=root/'latest.json'
  if latest.exists():
   previous=json.loads(latest.read_text());validate_file(latest,repo)
   if data['marketDate']<previous['marketDate'] or datetime.fromisoformat(data['observedAt'])<datetime.fromisoformat(previous['observedAt']):raise ValueError('OBSOLETE_CAPTURE')
   atomic(root/'previous.json',previous)
  atomic(latest,data)
 else:
  data=json.loads((root/'latest.json').read_text());validate_file(root/'latest.json',repo)
 if not no_publish:
  publish(data,url,os.environ.get('MARKET_DASHBOARD_PUBLISH_TOKEN',''))
  atomic(root/'published.json',{'marketDate':data['marketDate'],'observedAt':data['observedAt'],'url':url})
 # Stale data remains visible but never stops retries of ingestion/publication.
 if not publish_only:atomic(marker,{'slot':key,'ok':core_complete(data),'published':not no_publish})
 return {'status':'collected' if no_publish else 'published','marketDate':data['marketDate'],'observedAt':data['observedAt'],'dataStatus':data['status']}

def main():
 project=Path(os.environ.get('MARKET_DASHBOARD_PROJECT_ROOT',Path.home()/'Codex/Financial Knowledge Repository'));repo=Path(__file__).resolve().parents[2]
 p=argparse.ArgumentParser();p.add_argument('--state-root',type=Path,default=project/'state/strategy-environment');p.add_argument('--force',action='store_true');p.add_argument('--no-publish',action='store_true');p.add_argument('--publish-only',action='store_true');p.add_argument('--url',default='https://newsmonitor.pages.dev/api/strategy-environment');a=p.parse_args();root=a.state_root.resolve();root.mkdir(parents=True,exist_ok=True,mode=0o700)
 with (root/'service.lock').open('w') as lock:
  try:fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
  except BlockingIOError:print('{"status":"already_running"}');return 0
  try:
   print(json.dumps(run(root,project,repo,force=a.force,no_publish=a.no_publish,publish_only=a.publish_only,url=a.url)));return 0
  except Exception as e:
   code=str(e);safe=code if re.fullmatch(r'[A-Z][A-Z0-9_]*',code) else type(e).__name__
   print(json.dumps({'status':'strategy_environment_failed','safeError':safe}));return 1
if __name__=='__main__':raise SystemExit(main())
