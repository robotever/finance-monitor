"""One bounded retry for consumers that observe a missing shared-market close."""
import fcntl
import json
from pathlib import Path
import subprocess
import time


def sync_missing_daily_close(project, expected):
    project=Path(project)
    cli=project/'tools/npm-global/node_modules/.bin/hithink-finance'
    database=project/'data/hithink/market.duckdb'
    state=project/'state'
    try:
        with (state/'finance-monitor-daily-sync.lock').open('a') as lock:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
            stamp=state/'finance-monitor-daily-sync-attempt.json'
            try:
                prior=json.loads(stamp.read_text())
                if expected==prior['expected'] and time.time()-prior['at']<600:
                    return False
            except (OSError,ValueError,KeyError,TypeError):
                pass
            from .etf_observation_job import atomic
            atomic(stamp,{'expected':expected,'at':time.time()})
            reply=subprocess.run([str(cli),'--db',str(database),'data','sync','--format','json'],
                                 capture_output=True,timeout=105,check=True)
            return json.loads(reply.stdout).get('ok') is True
    except (OSError,ValueError,subprocess.SubprocessError):
        return False
