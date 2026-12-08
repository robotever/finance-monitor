"""Independent daily research readings; shared provider database is CLI read-only.

Only aggregated, finite, path-free facts leave build_payload. No old scores or
strategy parameters are imported. Failures raise stable codes for retain-last-good.
"""
from datetime import date, datetime, timezone
import csv
import hashlib
import json
import math
import os
from pathlib import Path
import re
import sqlite3
import ssl
import statistics
import subprocess
import tempfile
import urllib.parse
import urllib.request
from zoneinfo import ZoneInfo

SH = ZoneInfo('Asia/Shanghai')
SYMBOL = re.compile(r'^\d{6}\.(SH|SZ|BJ)$')
IDS = [('trend_expansion','趋势放量突破'),('double_yang_resilience','双阳不破'),
       ('defensive_vol','低波防守'),('range_reentry','区间回调修复')]


class EnvironmentError(ValueError):
    """Public-safe failure code; never contains source output or local paths."""


def finite(value):
    return type(value) in (int,float) and math.isfinite(value)


def pct(a,b):
    return 100*a/b if b else None


def canonical_day(value):
    try:
        if date.fromisoformat(value).isoformat()!=value:raise ValueError()
        return value
    except (TypeError,ValueError):raise EnvironmentError('INVALID_MARKET_DATE') from None


def latest_completed_date(calendar,now):
    if now.tzinfo is None:raise EnvironmentError('TIMEZONE_REQUIRED')
    local=now.astimezone(SH)
    days=sorted({canonical_day(d) for d in calendar})
    eligible=[d for d in days if d<local.date().isoformat() or
              (d==local.date().isoformat() and local.hour>=15)]
    if not eligible:raise EnvironmentError('CALENDAR_INCOMPLETE')
    return eligible[-1]


def _pair(symbol, bars):
    c=[r['close']*r['forward_factor'] for r in bars]
    a=[r['amount'] for r in bars]
    return dict(thscode=symbol,c0=c[-1],c1=c[-2],c5=c[-6],
                ma0=statistics.mean(c[-20:]),ma5=statistics.mean(c[-25:-5]),
                prior_high=max(c[-22:-2]),amt=a[-1],med=statistics.median(a[-21:-1]))


def _metrics(pairs):
    return dict(valid=len(pairs),above=sum(r['c0']>r['ma0'] for r in pairs),
                previousAbove=sum(r['c5']>r['ma5'] for r in pairs),
                breakouts=sum(r['c1']>r['prior_high'] for r in pairs),
                held=sum(r['c1']>r['prior_high'] and r['c0']>r['prior_high'] for r in pairs),
                medianRatio=statistics.median(r['amt']/r['med'] for r in pairs) if pairs else None,
                pairs=pairs)


def cohort_metrics(rows,calendar,symbols):
    """Reference pure implementation, same 26-day validity/strict lines as SQL."""
    days=sorted({canonical_day(d) for d in calendar})
    if len(days)!=26:raise EnvironmentError('EXACT_26_DAY_CALENDAR_REQUIRED')
    by={};seen=set()
    for row in rows:
        s,d=row.get('thscode'),row.get('date')
        if s not in symbols or d not in days:continue
        if (s,d) in seen:raise EnvironmentError('DUPLICATE_HISTORY')
        seen.add((s,d))
        keys=('open','high','low','close','volume','amount','forward_factor')
        if not all(finite(row.get(k)) and row[k]>0 for k in keys):continue
        if row['high']<max(row['open'],row['close']) or row['low']>min(row['open'],row['close']):continue
        by.setdefault(s,{})[d]=row
    pairs=[_pair(s,[v[d] for d in days]) for s,v in by.items() if set(v)==set(days)]
    return _metrics(pairs)


def industry_metrics(pairs,rows,as_of,index_return,market_date):
    result={'classification':'证监会行业分类（Baostock历史目录）','asOf':as_of,
            'matched':0,'total':len(pairs),'coverage':0 if pairs else None,'leaders':[],
            'strongCount':0,'eligibleCount':0,'notes':[]}
    if not rows:
        result['notes']=['缺少截至T有效的历史行业目录，行业触发关闭。']
        return result
    if as_of>market_date:raise EnvironmentError('FUTURE_INDUSTRY_CLASSIFICATION')
    mapping={}
    for row in rows:
        if not row.get('updateDate') or row['updateDate']>market_date:
            raise EnvironmentError('FUTURE_INDUSTRY_CLASSIFICATION')
        code=row.get('code','');m=re.fullmatch(r'(sh|sz|bj)\.(\d{6})',code)
        if not m or not row.get('industry') or row.get('industryClassification')!='证监会行业分类':continue
        symbol=m[2]+'.'+m[1].upper()
        name=row['industry']
        if symbol in mapping and mapping[symbol]!=name:raise EnvironmentError('AMBIGUOUS_INDUSTRY')
        mapping[symbol]=name
    groups={}
    for p in pairs:
        if p['thscode'] in mapping:groups.setdefault(mapping[p['thscode']],[]).append(p)
    matched=sum(map(len,groups.values()));result.update(matched=matched,coverage=matched/len(pairs) if pairs else None)
    for name,items in groups.items():
        if len(items)<20:continue
        ret=100*statistics.mean(p['c0']/p['c5']-1 for p in items)
        width=pct(sum(p['c0']>p['ma0'] for p in items),len(items))
        old=pct(sum(p['c5']>p['ma5'] for p in items),len(items))
        relative=100*((1+ret/100)/(1+index_return/100)-1) if finite(index_return) and index_return>-100 else None
        result['leaders'].append(dict(name=name,sample=len(items),breadthPercent=width,
                                      breadthChangePp=width-old,return5d=ret,relativeReturn5d=relative))
    result['leaders'].sort(key=lambda r:-(r['relativeReturn5d'] if r['relativeReturn5d'] is not None else -1e9))
    result['eligibleCount']=len(result['leaders'])
    result['strongCount']=sum(r['relativeReturn5d'] is not None and r['relativeReturn5d']>=2 and
                              r['breadthPercent']>=50 and r['breadthChangePp']>0 for r in result['leaders'])
    result['notes']=['每行业至少20只；以相同26日有效池计算等权个股5日收益，复合相对000985；非市值加权行业指数。',
                     '行业匹配覆盖不足80%时，行业条件关闭；未分类与小样本不补齐。',
                     '历史目录事后获取，仅保证分类updateDate不晚于T，不证明当日已缓存可得。']
    if as_of<market_date:result['notes'].append('使用最近的截至T历史分类，分类日期与行情T不同。')
    return result


def evaluate_rules(*,index,breadth,breakout,volume,coverage,industries,stale=False):
    i,b=index,breadth
    required=[i.get(k) for k in ('close','ma20','ma60','return5d','ma20Change5d')]+[b.get('percent'),b.get('changePp')]
    sufficient=coverage.get('valid',0)>=1000 and coverage.get('ratio',0)>=.8 and all(finite(v) for v in required)
    systemic=sufficient and i['close']<i['ma20'] and i['close']<i['ma60'] and i['return5d']<=-5 and b['percent']<15 and b['changePp']<=0
    usable=sufficient and not stale and not systemic
    def check(label,passed,detail):return dict(label=label,passed=passed,detail=detail)
    global_checks=[check('市场证据完整',sufficient,'至少1000只有效且覆盖≥80%，指数及宽度字段齐全'),
                   check('最新完整交易日',not stale,'数据T须等于官方日历预期收盘日'),
                   check('无系统性下跌',not systemic if sufficient else None,'指数低于双均线、5日≤−5%、宽度<15%且未改善时阻止全部优先匹配')]
    def comparison(fn):return bool(fn()) if sufficient else None
    retain=finite(breakout.get('percent')) and breakout.get('total',0)>=30
    industry_coverage=industries.get('coverage') or 0
    industry_ok=industry_coverage>=.8 and finite(i.get('return5d')) and industries.get('asOf') is not None
    # Tests and external callers may pass already-normalized industry evidence.
    if 'asOf' not in industries:industry_ok=industry_coverage>=.8
    defensive_count=industries.get('defensiveCount',sum(r['relativeReturn5d'] is not None and r['relativeReturn5d']>=2 and r['breadthPercent']>=30 for r in industries.get('leaders',[])))
    checks=[
        [check('指数多头排列',comparison(lambda:i['close']>i['ma20']>i['ma60']),'收盘>MA20>MA60'),
         check('宽度扩散',comparison(lambda:b['percent']>=50 and b['changePp']>=0),'MA20以上≥50%，5日变化≥0pp'),
         check('突破守线',breakout['percent']>=60 if retain else None,'留存≥60%，昨日突破样本≥30'),
         check('成交活跃',volume.get('medianRatio')>=1 if finite(volume.get('medianRatio')) else None,'成交额中位倍数≥1；量能本身无方向')],
        [check('行业覆盖',industry_ok,'同池分类覆盖≥80%，行业样本≥20'),
         check('强行业扩散',industries.get('strongCount',0)>=3 if industry_ok else None,'≥3行业：相对5日收益≥2%、宽度≥50%且改善>0pp')],
        [check('指数低于MA60',comparison(lambda:i['close']<i['ma60']),'市场偏弱时观察抗跌分化'),
         check('行业覆盖',industry_ok,'同池分类覆盖≥80%，行业样本≥20'),
         check('抗跌行业分化',defensive_count>=3 if industry_ok else None,'≥3行业：相对5日收益≥2%且宽度≥30%')],
        [check('中枢稳定',comparison(lambda:abs(i['close']-i['ma20'])<=.03*i['ma20'] and abs(i['ma20Change5d'])<=2),'距MA20≤3%，MA20五日变化绝对值≤2%'),
         check('宽度修复',comparison(lambda:b['changePp']>=3),'同池宽度5日改善≥3pp'),
         check('突破守线',breakout['percent']>=50 if retain else None,'留存≥50%，昨日突破样本≥30')]]
    strategies=[]
    for (sid,name),items in zip(IDS,checks):
        conditions=global_checks+items
        strategies.append(dict(id=sid,name=name,matched=usable and all(c['passed'] is True for c in items),conditions=conditions))
    state=('系统性下跌' if systemic else '证据不足' if not sufficient or stale else
           '偏强' if i['close']>i['ma20']>i['ma60'] and b['percent']>=50 else
           '修复' if b['changePp']>=3 else '偏弱' if i['close']<i['ma20'] and i['close']<i['ma60'] else '震荡')
    names=[s['name'] for s in strategies if s['matched']]
    conflicts=[]
    if len(names)>1:conflicts.append('多个研究条件并存：'+ '、'.join(names)+'；不构成互斥的选股或仓位指令。')
    if sufficient and i['close']<i['ma60'] and b['changePp']>=3:conflicts.append('指数仍低于MA60，而短期宽度改善；长期偏弱与短期修复并存。')
    if volume.get('medianRatio') is not None and volume['medianRatio']>=1 and state in ('偏弱','系统性下跌'):conflicts.append('成交活跃与弱势并存，放量不能单独解释为买方承接。')
    if usable and industry_ok and 0<industries.get('strongCount',0)<3:
        regional=[r['name'] for r in industries.get('leaders',[]) if r['relativeReturn5d'] is not None and r['relativeReturn5d']>=2 and r['breadthPercent']>=50 and r['breadthChangePp']>0]
        if regional:conflicts.append('仅'+ '、'.join(regional)+'行业可观察双阳；不足3行业，不形成全市场双阳优先。')
    summary=('研究优先观察：'+ '、'.join(names)) if names else ('证据不足，暂无优先' if state=='证据不足' else '可观察 / 暂无优先')
    return dict(state=state,strategies=strategies,conflicts=conflicts,summary=summary)


def _run(argv,timeout=120):
    try:
        r=subprocess.run([str(x) for x in argv],capture_output=True,text=True,timeout=timeout,check=False)
        obj=json.loads(r.stdout)
        if r.returncode or obj.get('ok') is not True:raise ValueError()
        return obj
    except Exception:raise EnvironmentError('READONLY_CLI_FAILED') from None


def _query(cli,db,sql):
    result=_run([cli,'--db',db,'db','query','--sql',sql,'--format','json'])
    if result.get('meta',{}).get('truncated'):raise EnvironmentError('READONLY_QUERY_TRUNCATED')
    return result['data']


def _data_root(project_root):
    explicit=os.environ.get('STRATEGY_ENVIRONMENT_DATA_ROOT')
    root=Path(explicit) if explicit else Path(project_root).expanduser()
    candidates=[root,*root.parents,Path.home()/'Codex/Financial Knowledge Repository']
    for p in candidates:
        if (p/'data/hithink/market.duckdb').is_file() and (p/'a-share-screener').is_dir():return p
    raise EnvironmentError('SHARED_DATA_ROOT_UNAVAILABLE')


def _load_fact(path):
    try:
        obj=json.loads(path.read_text())
        digest=hashlib.sha256(json.dumps(obj['payload'],ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()).hexdigest()
        if digest!=obj['sha256']:raise ValueError()
        return obj['payload']
    except Exception:raise EnvironmentError('REFERENCE_CACHE_INTEGRITY_FAILED') from None


def _calendar(cli,root,now):
    day=now.astimezone(SH).date().isoformat()
    path=root/'a-share-screener/data/hithink_stock_daily'/('CALENDAR_'+day.replace('-','')+'.json')
    if path.is_file():obj=json.loads(path.read_text())
    else:
        with tempfile.TemporaryDirectory(prefix='strategy-calendar-') as folder:
            out=Path(folder)/'calendar.json'
            _run([cli,'market','calendar','--output',out,'--format','json'])
            obj=json.loads(out.read_text())
    try:
        if obj.get('ok') is not True:raise ValueError()
        rows=obj['data']['item']
        days=sorted({canonical_day(datetime.fromtimestamp(r['date_ms']/1000,SH).date().isoformat()) for r in rows})
        # Official one-year response ends at the latest market date on weekends.
        # Only today's capture is reused; older captures cannot mask a missing day.
        if not days or obj.get('meta',{}).get('truncated'):raise ValueError()
        return days
    except Exception:raise EnvironmentError('OFFICIAL_CALENDAR_UNAVAILABLE') from None


def _pool(root):
    folder=root/'a-share-screener/data/hithink_stock_daily'
    try:
        pointer=json.loads((folder/'CURRENT.json').read_text());name=pointer['release']
        if not re.fullmatch(r'release_\d{8}_[a-f0-9]+',name):raise ValueError()
        release=folder/name
        preview=json.loads((release/'PREVIEW.json').read_text())
        con=sqlite3.connect((release/'meta.sqlite').as_uri()+'?mode=ro',uri=True)
        try:stocks={r[0] for r in con.execute("SELECT symbol FROM instrument WHERE asset_type='stock'")}
        finally:con.close()
        symbols=stocks&set(preview['usable_symbols'])
        if not symbols or any(not SYMBOL.fullmatch(s) for s in symbols):raise ValueError()
        return release,symbols,canonical_day(pointer['as_of'])
    except Exception:raise EnvironmentError('FROZEN_UNIVERSE_UNAVAILABLE') from None


def _pairs_sql(symbols,days,targets):
    values=','.join("('%s',DATE '%s',%d)"%(t,d,n) for t in targets for n,d in enumerate(reversed([d for d in days if d<=t][-26:])))
    ids=','.join("'%s'"%s for s in sorted(symbols))
    return f"""WITH calendar(target,date,n) AS (VALUES {values}), bars AS (
 SELECT target,r.thscode,n,r.close*f.forward_factor AS c,r.amount AS a
 FROM raw_kline_daily r JOIN calendar USING(date)
 JOIN calc_adjust_factor_daily f USING(date,thscode)
 WHERE r.thscode IN ({ids}) AND f.forward_factor>0 AND isfinite(f.forward_factor)
 AND r.volume>0 AND r.amount>0 AND r.open>0 AND r.close>0 AND r.low>0
 AND r.high>=greatest(r.open,r.close) AND r.low<=least(r.open,r.close)
 AND isfinite(r.open) AND isfinite(r.close) AND isfinite(r.high) AND isfinite(r.low)
 AND isfinite(r.volume) AND isfinite(r.amount) AND isfinite(r.close*f.forward_factor)
 ), pairs AS (
 SELECT target,thscode,max(c) FILTER(WHERE n=0) c0,max(c) FILTER(WHERE n=1) c1,
 max(c) FILTER(WHERE n=5) c5,favg(c) FILTER(WHERE n<20) ma0,
 favg(c) FILTER(WHERE n BETWEEN 5 AND 24) ma5,max(c) FILTER(WHERE n BETWEEN 2 AND 21) prior_high,
 max(a) FILTER(WHERE n=0) amt,median(a) FILTER(WHERE n BETWEEN 1 AND 20) med
 FROM bars GROUP BY target,thscode HAVING count(*)=26 AND count(DISTINCT n)=26)
 SELECT * FROM pairs ORDER BY target,thscode"""


def _read_metrics(cli,db,symbols,days,targets):
    sql=_pairs_sql(symbols,days,targets)
    with tempfile.TemporaryDirectory(prefix='strategy-cohort-') as folder:
        path=Path(folder)/'cohort.csv'
        _run([cli,'--db',db,'db','export','--sql',sql,'--output',path,'--file-format','csv','--format','json'])
        pairs={t:[] for t in targets};seen=set()
        with path.open(newline='') as f:
            for row in csv.DictReader(f):
                key=(row['target'][:10],row['thscode'])
                if key in seen:raise EnvironmentError('DUPLICATE_COHORT')
                seen.add(key)
                if key[0] not in pairs or key[1] not in symbols:raise EnvironmentError('COHORT_IDENTITY_MISMATCH')
                values={k:float(row[k]) for k in ('c0','c1','c5','ma0','ma5','prior_high','amt','med')}
                if any(not finite(v) or v<=0 for v in values.values()):raise EnvironmentError('INVALID_COHORT_VALUES')
                pairs[key[0]].append(dict(thscode=key[1],**values))
        return {t:_metrics(p) for t,p in pairs.items()}


def _index_closes(release,days,day):
    required=[d for d in days if d<=day][-65:]
    if len(required)<65:raise EnvironmentError('INDEX_CALENDAR_INCOMPLETE')
    by={}
    for path in sorted((release/'single_yang_facts').glob('CSI000985_*.json')):
        for row in _load_fact(path):
            d=row.get('tradeDate','');d=d[:4]+'-'+d[4:6]+'-'+d[6:8] if len(d)==8 else d
            if d not in required:continue
            if row.get('indexCode')!='000985' or row.get('indexNameCn')!='中证全指' or not finite(row.get('close')) or row['close']<=0:
                raise EnvironmentError('INDEX_IDENTITY_INVALID')
            if d in by and by[d]!=row['close']:raise EnvironmentError('INDEX_CACHE_CONFLICT')
            by[d]=row['close']
    if set(by)!=set(required):
        url='https://www.csindex.com.cn/csindex-home/perf/index-perf?'+urllib.parse.urlencode(dict(indexCode='000985',startDate=required[0].replace('-',''),endDate=day.replace('-','')))
        try:
            context=ssl.create_default_context(cafile='/etc/ssl/cert.pem' if Path('/etc/ssl/cert.pem').exists() else None)
            with urllib.request.urlopen(url,timeout=25,context=context) as r:raw=json.load(r)
            if str(raw.get('code'))!='200':raise ValueError()
            by={}
            for row in raw['data']:
                d=row['tradeDate'];d=d[:4]+'-'+d[4:6]+'-'+d[6:]
                if row['indexCode']!='000985' or row['indexNameCn']!='中证全指' or not finite(row['close']) or row['close']<=0 or d in by:raise ValueError()
                by[d]=row['close']
            if set(by)!=set(required):raise ValueError()
        except Exception:raise EnvironmentError('INDEX_SOURCE_UNAVAILABLE') from None
    return [by[d] for d in required]


def _index_metrics(release,days,day):
    return calculate_index_metrics(_index_closes(release,days,day))


def calculate_index_metrics(c):
    ma0=statistics.mean(c[-20:]);ma5=statistics.mean(c[-25:-5])
    return dict(code='000985',close=c[-1],ma20=ma0,ma60=statistics.mean(c[-60:]),
                return5d=100*(c[-1]/c[-6]-1),ma20Change5d=100*(ma0/ma5-1))


def _industry_rows(root,release,day,*,cached_only=False):
    facts=release/'single_yang_facts'
    exact=facts/('CSRC_'+day+'.json')
    if exact.is_file():return _load_fact(exact),day
    # Bounded isolated official SDK read; no source-cache writes or implicit installs.
    python=root/'a-share-screener/.venv/bin/python'
    if not cached_only and python.is_file():
        try:
            env=dict(os.environ,PYTHONDONTWRITEBYTECODE='1')
            source=root/'a-share-screener/src'
            env['PYTHONPATH']=str(source)
            r=subprocess.run([str(python),'-m','ashare_strategy.single_yang_sources',day],
                             capture_output=True,text=True,timeout=45,env=env,check=True)
            rows=json.loads(r.stdout.splitlines()[-1])
            if not rows or any(not row.get('updateDate') or row['updateDate']>day for row in rows):raise ValueError()
            return rows,day
        except Exception:pass
    eligible=sorted(p for p in facts.glob('CSRC_????-??-??.json') if p.stem[5:]<=day)
    if eligible:
        path=eligible[-1];return _load_fact(path),path.stem[5:]
    return [],None


def build_payload(project_root,as_of=None):
    """Produce a public aggregate; source failures raise and cannot erase old data.

    as_of is an optional completed YYYY-MM-DD historical cutoff. It reconstructs
    the current frozen universe, never claims strict historical point-in-time.
    """
    now=datetime.now(timezone.utc);root=_data_root(project_root)
    cli=Path(os.environ.get('HITHINK_FINANCE_CLI',str(root/'tools/npm-global/node_modules/.bin/hithink-finance')))
    db=root/'data/hithink/market.duckdb'
    if not cli.is_file():raise EnvironmentError('OFFICIAL_CLI_UNAVAILABLE')
    days=_calendar(cli,root,now);expected=latest_completed_date(days,now)
    if as_of is not None:
        as_of=canonical_day(as_of)
        if as_of not in days or as_of>expected:raise EnvironmentError('AS_OF_NOT_COMPLETED_TRADING_DAY')
        expected=as_of
    query="SELECT max(date)::VARCHAR AS latest FROM raw_kline_daily WHERE date<=DATE '%s'"%expected
    rows=_query(cli,db,query)
    day=rows[0]['latest'][:10] if rows and rows[0].get('latest') else None
    if day!=expected and as_of is None:
        from .shared_daily_sync import sync_missing_daily_close
        if sync_missing_daily_close(root,expected):
            rows=_query(cli,db,query)
            day=rows[0]['latest'][:10] if rows and rows[0].get('latest') else None
    if day not in days:raise EnvironmentError('NO_COMPLETE_MARKET_DATE')
    release,symbols,pool_date=_pool(root)
    targets=[d for d in days if d<=day][-3:]
    if len([d for d in days if d<=targets[0]])<26:raise EnvironmentError('COHORT_CALENDAR_INCOMPLETE')
    allmetrics=_read_metrics(cli,db,symbols,days,targets);m=allmetrics[day]
    index_reason=None
    try:index=_index_metrics(release,days,day)
    except EnvironmentError as error:
        if str(error) not in ('INDEX_SOURCE_UNAVAILABLE','INDEX_CALENDAR_INCOMPLETE'):raise
        index=dict(code='000985',close=None,ma20=None,ma60=None,return5d=None,ma20Change5d=None)
        index_reason='中证官方指数缺少截至T的完整65交易日窗口，指数指标缺项；策略匹配关闭。'
    ir,industry_date=_industry_rows(root,release,day)
    industries=industry_metrics(m['pairs'],ir,industry_date,index['return5d'],day)
    industry_incomplete=(industries['coverage'] or 0)<.8
    n=m['valid'];width=pct(m['above'],n);oldwidth=pct(m['previousAbove'],n)
    breadth=dict(above=m['above'],total=n,percent=width,previousAbove=m['previousAbove'],
                 previousPercent=oldwidth,changePp=width-oldwidth if n else None)
    recent=[dict(date=t,held=allmetrics[t]['held'],total=allmetrics[t]['breakouts'],
                 percent=pct(allmetrics[t]['held'],allmetrics[t]['breakouts'])) for t in targets]
    breakout=dict(held=m['held'],total=m['breakouts'],percent=pct(m['held'],m['breakouts']),recent=recent)
    volume=dict(medianRatio=m['medianRatio'],sample=n)
    coverage=dict(expected=len(symbols),valid=n,excluded=len(symbols)-n,ratio=n/len(symbols),
                  poolDate=pool_date,poolMode='current_release_reconstruction_not_strict_PIT')
    stale=day!=expected
    rules=evaluate_rules(index=index,breadth=breadth,breakout=breakout,volume=volume,coverage=coverage,industries=industries,stale=stale)
    limitations=['研究阈值未验证收益预测能力，不是交易指令，不调整选股参数。',
                 '使用当前冻结股票目录回看；历史复权因子与分类缓存事后获取，非严格PIT。',
                 '宽度使用同一26交易日OHLC/量/额/复权因子完整有效样本；停牌、缺项与历史不足排除。',
                 '成交额中位倍数只表示活跃程度，本身无买卖方向。',
                 '双阳/低波的行业条件是环境代理，未检测候选个股形态或实际低波。']
    if index_reason:limitations.append(index_reason)
    if not n:limitations.append('完整连续有效股票样本为空，宽度、突破留存、量能指标缺项。')
    if not ir:limitations.append('历史行业目录缺项，行业派生与行业触发不可用。')
    if industry_incomplete:limitations.append('行业分类覆盖不足80%，行业条件关闭。')
    if m['breakouts']<30:limitations.append('昨日突破样本少于30，突破留存不参与规则触发。')
    if stale:limitations.append('共享库落后官方预期收盘日，全部策略匹配关闭；保留真实数据日期。')
    auxiliary=[dict(label=label,value=None,asOf=None,status='missing',reason='未接入可证明北京时间T日15:00前发布且未过期的可靠快照；不以当前值回填历史。')
               for label in ('美元','人民币汇率','利率','外围波动','国内政策')]
    result=dict(schemaVersion='strategy-environment-v1',ruleVersion='research-v1',marketDate=day,
                observedAt=datetime.now(timezone.utc).isoformat(),cutoffAt=day+'T15:00:00+08:00',expectedMarketDate=expected,
                status='stale' if stale else 'partial' if index_reason or not ir or industry_incomplete or any(a['status']=='missing' for a in auxiliary) else 'ready',
                coverage=coverage,index=index,breadth=breadth,breakout=breakout,volume=volume,industries=industries,
                limitations=limitations,auxiliary=auxiliary,
                sources=[dict(name='同花顺官方CLI只读A股日线及复权因子',url='https://fuyao.aicubes.cn/',asOf=day),
                         dict(name='中证全指官方历史指数',url='https://www.csindex.com.cn/#/indices/family/detail?indexCode=000985',asOf=day),
                         dict(name='Baostock历史证监会行业分类',url='https://www.baostock.com/',asOf=industry_date or day),
                         dict(name='同花顺官方交易日历',url='https://fuyao.aicubes.cn/',asOf=now.astimezone(SH).date().isoformat())],**rules)
    json.dumps(result,allow_nan=False)
    return result
