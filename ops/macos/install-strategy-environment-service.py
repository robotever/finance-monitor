#!/usr/bin/env python3
"""Independent strategy-environment scheduler; no existing jobs are altered."""
import argparse,os,plistlib,subprocess
from pathlib import Path

def main():
 p=argparse.ArgumentParser();p.add_argument('--enable',action='store_true');p.add_argument('--repo',type=Path,default=Path.home()/'Codex/Financial Knowledge Repository/finance-monitor');p.add_argument('--project-root',type=Path,default=Path.home()/'Codex/Financial Knowledge Repository');a=p.parse_args();repo=a.repo.resolve();project=a.project_root.resolve()
 if not (repo/'tools/market_dashboard/strategy_environment_service.py').is_file():raise SystemExit('Stable project is missing strategy environment collector')
 label='com.robot-ever.finance-monitor.strategy-environment';logs=project/'logs/strategy-environment';logs.mkdir(parents=True,exist_ok=True,mode=0o700)
 spec={'Label':label,'ProgramArguments':['/bin/bash',str(repo/'ops/macos/run-market-dashboard.sh'),'--strategy-environment'],'EnvironmentVariables':{'MARKET_DASHBOARD_PROJECT_ROOT':str(project),'MARKET_DASHBOARD_PYTHON':'/Library/Frameworks/Python.framework/Versions/3.13/bin/python3','PATH':'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin'},'RunAtLoad':True,'KeepAlive':False,'StartInterval':300,'ProcessType':'Background','StandardOutPath':str(logs/'launchd.log'),'StandardErrorPath':str(logs/'launchd.log')}
 target=Path.home()/'Library/LaunchAgents'/f'{label}.plist'
 if target.exists():target.with_suffix('.plist.bak').write_bytes(target.read_bytes())
 tmp=target.with_suffix('.plist.pending');tmp.write_bytes(plistlib.dumps(spec));tmp.chmod(0o600);tmp.replace(target);subprocess.run(['plutil','-lint',str(target)],check=True,capture_output=True)
 if a.enable:
  domain=f'gui/{os.getuid()}';job=domain+'/'+label
  if subprocess.run(['launchctl','print',job],capture_output=True).returncode==0:subprocess.run(['launchctl','bootout',job],check=True,capture_output=True)
  subprocess.run(['launchctl','enable',job],check=True,capture_output=True);subprocess.run(['launchctl','bootstrap',domain,str(target)],check=True,capture_output=True)
 print('Strategy environment service '+('enabled' if a.enable else 'prepared')+'.')
if __name__=='__main__':main()
