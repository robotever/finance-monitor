"""Shanghai plus Shenzhen financing balance over same-session A-share circulating cap."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from decimal import Decimal
from html import unescape
import json
from urllib.parse import urlencode

from .etf_observation_job import SSE, SZSE, atomic, fetch_json, num, valid_date

EASTMONEY = 'https://datacenter-web.eastmoney.com/api/data/v1/get'
MARKETS = {'001', '007'}
VERSION = 'margin-observation-v2'


def parse_margin_rows(rows, sessions):
    wanted = set(sessions)
    values = {}
    for row in rows:
        market = row['SCDM']
        if market not in MARKETS:
            continue
        date = valid_date(row['DIM_DATE'].split(' ')[0])
        if date not in wanted:
            continue
        day = values.setdefault(date, {})
        value = row['RZYE']
        if market in day or type(value) not in (int,float) or not 1e10 < num(value) < 1e13:
            raise ValueError('MARGIN_BALANCE_INVALID')
        day[market] = value
    return {d:sum(venues.values()) for d,venues in values.items() if set(venues)==MARKETS}


def parse_market_cap(raw, venue, date):
    if venue == 'sh':
        keys = {'01', '03'}
        rows = [r for r in raw['result'] if r['PRODUCT_CODE'] in keys]
        if len(rows) != len(keys) or {r['PRODUCT_CODE'] for r in rows} != keys or any(r['TRADE_DATE']!=date.replace('-','') for r in rows):
            raise ValueError('SSE_CIRCULATING_CAP_MISMATCH')
        numbers = [r['NEGO_VALUE'] for r in rows]
    else:
        block = raw[0]
        meta = block['metadata']
        if block.get('error') or meta.get('catalogid')!='1803_sczm' or meta.get('subname')!=date or meta['cols'].get('ltsz')!='流通市值<br>(亿元)':
            raise ValueError('SZSE_CIRCULATING_CAP_MISMATCH')
        keys = {'主板A股', '创业板A股'}
        rows = [(unescape(r['lbmc']).strip(),r['ltsz']) for r in block['data'] if unescape(r['lbmc']).strip() in keys]
        if len(rows) != len(keys) or {name for name,_ in rows} != keys:
            raise ValueError('SZSE_CIRCULATING_CAP_INCOMPLETE')
        numbers = [value for _,value in rows]
    values=[Decimal(str(v).replace(',','')) for v in numbers]
    if any(not v.is_finite() or v<=0 for v in values):
        raise ValueError('INVALID_CIRCULATING_CAP')
    cap = int(sum(values)*100_000_000)
    if not 1e13 < cap < 3e14:
        raise ValueError('INVALID_CIRCULATING_CAP_UNIT')
    return cap


def market_cap(venue, date, cache):
    path = cache/'margin-circulating-caps'/venue/(date+'.json')
    try:
        saved = json.loads(path.read_text())
        if saved['venue']==venue and saved['date']==date and type(saved['value']) is int and 1e13<saved['value']<3e14:
            return saved['value']
    except (OSError,ValueError,TypeError,KeyError):
        pass
    if venue == 'sh':
        url=SSE+'?'+urlencode(dict(sqlId='COMMON_SSE_SJ_GPSJ_CJGK_MRGK_C',PRODUCT_CODE='01,02,03,11,17',SEARCH_DATE=date,type='inParams'))
    else:
        url=SZSE+'?'+urlencode(dict(CATALOGID='1803_sczm',SHOWTYPE='JSON',TABKEY='tab1',txtQueryDate=date))
    try:
        value=parse_market_cap(fetch_json(url),venue,date)
    except (ValueError,KeyError,TypeError,IndexError,ArithmeticError,OSError,RuntimeError):
        return None
    atomic(path,{'venue':venue,'date':date,'value':value})
    return value


def collect_margin(sessions, cache, old=None):
    if not sessions:
        raise ValueError('MARGIN_CALENDAR_UNAVAILABLE')
    old_points={point['date']:point for point in (old or {}).get('points',[])}
    prior_caps={day:p['marketCapCny'] for day,p in old_points.items()} if (old or {}).get('version')==VERSION else {}
    latest=old_points.get(sessions[-1],{})
    if latest.get('balanceCny') is not None and len(prior_caps)==len(sessions) and all(prior_caps.get(d) is not None for d in sessions):
        return old
    params={'reportName':'RPTA_WEB_RZRQ_LSSH','columns':'DIM_DATE,SCDM,RZYE','pageNumber':1,'pageSize':500,
            'sortColumns':'DIM_DATE,SCDM','sortTypes':'-1,1','source':'WEB','client':'WEB','filter':'(SCDM in ("001","007"))'}
    source=fetch_json(EASTMONEY+'?'+urlencode(params))
    if source.get('success') is not True:
        raise ValueError('MARGIN_BALANCE_UNAVAILABLE')
    balances=parse_margin_rows(source['result']['data'],sessions)
    for day,p in old_points.items():
        if p['balanceCny'] is not None:
            balances.setdefault(day,p['balanceCny'])
    confirmed=[d for d in sessions if d in balances]
    if len(confirmed)<21:
        raise ValueError('MARGIN_HISTORY_UNAVAILABLE')
    days=[d for d in sessions if d<=confirmed[-1]]
    missing=[d for d in reversed(days) if d in balances and prior_caps.get(d) is None]
    if prior_caps:
        missing=missing[:15]
    with ThreadPoolExecutor(max_workers=5) as pool:
        tasks={d:[pool.submit(market_cap,venue,d,cache) for venue in ('sh','sz')] for d in missing}
        caps={}
        for day,jobs in tasks.items():
            sh,sz=(job.result() for job in jobs)
            if sh is not None and sz is not None:
                caps[day]=sh+sz
    points=[{'date':d,'balanceCny':balances.get(d),'marketCapCny':caps.get(d,prior_caps.get(d))} for d in days]
    if old and old['version']==VERSION and points==old['points']:
        return old
    return {'version':VERSION,'generatedAt':datetime.now(timezone.utc).isoformat(timespec='seconds'),'points':points}
