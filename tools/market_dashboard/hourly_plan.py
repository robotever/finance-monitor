"""Hourly research decisions from validated, same-session market observations."""
import json
import re
import sys
from datetime import datetime
from zoneinfo import ZoneInfo
from .etf_observation_job import atomic
from .research_plan import archive, research

SH = ZoneInfo('Asia/Shanghai')
WINDOWS = [(575,630),(630,690),(690,705),(780,840),(840,900),(900,936)]
START = '<!-- finance-hourly:start -->'
END = '<!-- finance-hourly:end -->'


def choose(data):
    scope = data['scope']
    groups = {g['id']: {m['id']: m['value'] for m in g['metrics']} for g in data['groups']}
    up = groups['breadth']['upShare']
    median = groups['breadth']['medianChange']
    if (scope['expected'] < 3000 or scope['received'] < scope['expected']*.95
            or scope['active'] < scope['expected']*.85 or up is None or median is None):
        return '暂停判断', '行情覆盖不足，暂不依据本卡开新仓。'
    day, stamp = data['marketDate'], data['snapshotAt']
    def recent(value):
        return bool(value and value[:10] == day and
                    abs((datetime.fromisoformat(value)-datetime.fromisoformat(stamp)).total_seconds()) <= 300
                    and datetime.fromisoformat(value) <= datetime.fromisoformat(data['observedAt']))
    relay = data['details']['relay']
    r = groups['relay'] if relay['status']=='ok' and relay['date']==day and recent(relay['asOf']) else {}
    down = r.get('downCount') if recent(relay.get('downAsOf')) else None
    if up < 25 or median <= -1.2 or (down is not None and down >= 60):
        return '空仓观望', '暂停新开仓，已有持仓按原风控处理。等跌停收敛、上涨家数过半再评估。'
    if up < 42 or median < -.35:
        return '低波防守', '只复核逆势抗跌的低波候选，不追反弹。前低失守则放弃。'
    live = data.get('strategyMatch') or {}
    if (live.get('snapshotAt') != stamp or live.get('marketDate') != day
            or live.get('sample',0) < .9*scope['active']):
        live = {}
    width, change = live.get('breadthPct'), live.get('breadthChangePp')
    sample = live.get('breakoutSample') or 0
    held = live.get('breakoutHeld')
    solid = sample >= 30 and held is not None and held/sample >= .6
    volume = next((x['changePct'] for x in (data.get('turnover') or {}).get('rows',[])
                   if x['id']=='all' and x['comparisonMode'] in ('same-minute','daily-close')
                   and recent(x['currentAsOf'])), None)
    if (up >= 65 and median >= .5 and solid and width is not None and width >= 55
            and change is not None and change > 0 and volume is not None and volume >= 5
            and down is not None and down < 25):
        return '趋势放量突破', '先看放量突破候选，回踩守住突破位再确认。跌回突破位下方则放弃。'
    tags = relay.get('reasonBreadth') or {}
    leaders = [t for t in tags.get('tags',[]) if t['count'] >= 4 and
               re.fullmatch(r'[\w·＋+ -]{2,16}',t['label']) and t['label'] not in ('其他','未知','未分类')]
    if (up >= 48 and median >= 0 and (r.get('sealRate') or 0) >= 70 and
            (r.get('yesterdayReturn') or 0) > 0 and down is not None and down < 25 and
            tags.get('date') == day and recent(tags.get('asOf')) and leaders):
        theme = max(leaders,key=lambda t:t['count'])['label']
        return '双阳不破', f'优先复核{theme}方向的双阳候选，等缩量回踩。支撑失守或同题材掉队则放弃。'
    if up >= 50 and median >= 0 and change is not None and change >= 2 and solid:
        return '区间回调修复', '只看区间下沿企稳、重新站回支撑的候选，不追高。再破前低则放弃。'
    return '暂无优先 · 观望', '多空信号分化，暂不开新仓。等上涨面扩大、突破能守再复核。'


def record(root, data, now, replay=False, project=None):
    at = datetime.fromisoformat(data['snapshotAt']).astimezone(SH)
    now = now.astimezone(SH)
    day = at.date().isoformat()
    minute = at.hour*60 + at.minute
    if at.weekday()>=5 or day!=data['marketDate'] or at>now:
        return
    if replay:
        if minute<900:
            return
        slot = '回看'
    else:
        start = next((a for a,b in WINDOWS if a<=minute<b and a<=now.hour*60+now.minute<b),None)
        if start is None or (now-at).total_seconds()>600:
            return
        slot = f'{start//60:02}:{start%60:02}'
    directory = root/'hourly-plans'
    directory.mkdir(mode=0o700,exist_ok=True)
    file = directory/f'{day}.json'
    rows = json.loads(file.read_text()) if file.exists() else []
    if (replay and rows) or any(row['slot']==slot and row['strategy'] not in ('暂停判断','综合研判暂停') for row in rows):
        return
    strategy, plan = choose(data)
    if strategy=='暂停判断' and any(row['slot']==slot for row in rows):
        return
    row = dict(version=1,day=day,slot=slot,snapshotAt=at.isoformat(),generatedAt=now.isoformat(),
               strategy=strategy,plan=plan)
    if project and strategy!='暂停判断':
        try:
            row.update(research(project,root,data,now,rows,replay))
        except Exception as exc:
            print('RESEARCH_RETRY',type(exc).__name__,file=sys.stderr)
            row.update(strategy='暂停判断',plan='研判服务异常，暂不调整模拟配置。')
    atomic(file,[x for x in rows if x['slot']!=slot]+[row])


def merge_note(text, rows):
    m6 = list(re.finditer(r'^## M6\b.*$',text,re.M))
    m7 = list(re.finditer(r'^## M7\b.*$',text,re.M))
    if len(m6)!=1 or len(m7)!=1 or m6[0].end()>=m7[0].start():
        raise ValueError('NOTE_STRUCTURE')
    left,right = m6[0].end(),m7[0].start()
    if START in text or END in text:
        if text.count(START)!=1 or text.count(END)!=1 or not left<text.index(START)<text.index(END)<right:
            raise ValueError('NOTE_BOUNDARY')
        left,right = text.index(START),text.index(END)+len(END)
    else:
        left=right
    lines=[START,'', '| 行情时间（北京） | 结论 | 观察计划 |','|---|---|---|']
    for row in rows:
        when = row['snapshotAt'][11:16]
        if row['slot']=='回看':
            when += ' 收盘回看（'+row['generatedAt'][:10]+' 补记）'
        if row['slot']=='复研':
            when += ' 收盘后复研（'+row['generatedAt'][:10]+' '+row['generatedAt'][11:16]+'）'
        lines.append(f"| {when} | {row['strategy']} | {archive(row)} |")
    block=('### 盘中策略匹配\n' if left==right else '')+'\n'.join(lines+[END])
    return text[:left]+block+('\n\n' if left==right else '')+text[right:]


def sync(project, day, rows):
    sys.path.insert(0,str(project/'scripts'))
    try:
        from daily_watch_note import atomic as save
        from daily_update import render_daily_review_template
    finally:
        sys.path.pop(0)
    vault=project/'Vault'
    if not (vault/'每日复盘/daily-review-template.md').is_file():
        raise ValueError('NO_VAULT')
    path=vault/'每日复盘'/day[:7]/f'{day} 当日复盘.md'
    if path.is_symlink() or not path.resolve().is_relative_to(vault.resolve()):
        raise ValueError('NOTE_PATH')
    original=path.read_bytes() if path.exists() else None
    text=original.decode() if original is not None else render_daily_review_template(vault,day)
    save(path,merge_note(text,rows).encode(),original)


def refresh(root, project, data=None, replay=False):
    if data:
        record(root,data,datetime.now(SH),replay,project)
    files=sorted((root/'hourly-plans').glob('????-??-??.json'))[-5:]
    history=[]
    for file in files:
        rows=json.loads(file.read_text())
        history.extend(rows)
        if root==(project/'state/market-observation').resolve():
            try:
                sync(project,file.stem,rows)
            except Exception as exc:
                print('HOURLY_ARCHIVE_RETRY',file.stem,type(exc).__name__,file=sys.stderr)
    history.reverse()
    if history:
        path=root/'hourly.json'
        if not path.exists() or json.loads(path.read_text())!=history:
            atomic(path,history)
    return history
