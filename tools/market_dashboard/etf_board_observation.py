"""Confirmed ETF series for two whole-board denominators published by the exchanges."""
import concurrent.futures
from datetime import datetime
from html import unescape
import json
from pathlib import Path
import subprocess
import urllib.parse
from zoneinfo import ZoneInfo

from .etf_observation_job import (
    SSE, SZSE, atomic, complete_at, fetch_json, merge_rows, num, parse_nav, shares, szse_range,
)

BOARD_CONFIG = json.loads((Path(__file__).resolve().parents[2]/'config/etf-board-baskets.json').read_text())


def parse_board_cap(raw, board, day):
    if board == 'star':
        rows = [r for r in raw['result'] if r['PRODUCT_CODE'] == '03']
        if len(rows) != 1 or rows[0]['TRADE_DATE'] != day.replace('-', ''):
            raise ValueError('STAR_CAP_DATE_MISMATCH')
        cap = num(rows[0]['NEGO_VALUE'].replace(',', '')) * 100_000_000
    else:
        table = raw[0]
        meta = table['metadata']
        if (table.get('error') or meta['catalogid'] != '1803_sczm' or meta['subname'] != day
                or meta['cols']['ltsz'] != '流通市值<br>(亿元)'):
            raise ValueError('CHINEXT_CAP_DATE_OR_UNIT_MISMATCH')
        rows = [r for r in table['data'] if unescape(r['lbmc']).strip() == '创业板A股']
        if len(rows) != 1:
            raise ValueError('CHINEXT_CAP_IDENTITY_MISMATCH')
        cap = num(rows[0]['ltsz'].replace(',', '')) * 100_000_000
    if not 1e12 < cap < 1e14:
        raise ValueError('BOARD_CAP_UNIT_MISMATCH')
    return round(cap)


def board_cap(board, day, cache):
    path = cache/'board-caps'/board/(day+'.json')
    if path.exists():
        return {'date':day, 'value':parse_board_cap(json.loads(path.read_text()),board,day)}
    if board == 'star':
        url = SSE+'?'+urllib.parse.urlencode(dict(sqlId='COMMON_SSE_SJ_GPSJ_CJGK_MRGK_C',PRODUCT_CODE='01,02,03,11,17',SEARCH_DATE=day,type='inParams'))
    else:
        url = SZSE+'?'+urllib.parse.urlencode(dict(CATALOGID='1803_sczm',SHOWTYPE='JSON',TABKEY='tab1',txtQueryDate=day))
    raw = fetch_json(url)
    cap = parse_board_cap(raw,board,day)
    atomic(path,raw)
    return {'date':day,'value':cap}


def sse_board_shares(day, cache, codes):
    path = cache/'board-shares'/('star-'+day+'.json')
    if path.exists():
        raw = json.loads(path.read_text())
        if set(raw) == set(codes) and all(type(value) is int and 0<value<1e14 for value in raw.values()):
            return raw
    params = {'isPagination':'true','sqlId':'COMMON_SSE_ZQPZ_ETFZL_XXPL_ETFGM_SEARCH_L','STAT_DATE':day,
              'pageHelp.pageSize':'5000','pageHelp.pageNo':'1','pageHelp.beginPage':'1','pageHelp.endPage':'1','pageHelp.cacheSize':'1'}
    raw = fetch_json(SSE+'?'+urllib.parse.urlencode(params))
    if len(raw['result']) != int(raw['pageHelp']['total']):
        raise ValueError('TRUNCATED_STAR_SHARES')
    values = parse_sse_board_shares(raw['result'],day,codes)
    atomic(path,values)
    return values


def parse_sse_board_shares(rows, day, codes):
    values = {}
    for row in rows:
        code = row['SEC_CODE']+'.SH'
        if code in codes:
            if code in values or row['STAT_DATE'] != day:
                raise ValueError('STAR_SHARE_IDENTITY_MISMATCH')
            values[code] = shares(row['TOT_VOL'])
    if set(values) != set(codes):
        raise ValueError('MISSING_STAR_SHARES')
    return values


def _nav(project, code):
    cli = project/'tools/npm-global/node_modules/@hithink-tech/hithink-finance-cli/dist/cli/main.js'
    command = ['/usr/local/bin/node',str(cli),'fund','nav','--thscode',code,'--range','year','--nav-type','unit','--format','json']
    result = subprocess.run(command,capture_output=True,timeout=50,check=True)
    if len(result.stdout)>2000000:
        raise ValueError('NAV_RESULT_TOO_LARGE')
    return parse_nav(json.loads(result.stdout))


def _optional(call, *args):
    try:
        return call(*args)
    except (ValueError, KeyError, TypeError, IndexError, OSError, RuntimeError, subprocess.SubprocessError):
        return None


def szse_board_shares(code, missing, *, initial):
    if not missing:
        return []
    # Validate smaller independent periods. A failed historical page must not
    # discard today's confirmed shares or other complete historical periods.
    recent = _optional(szse_range,missing[-1],missing[-1],code) or []
    remaining = missing[:-1]
    windows = [remaining[i:i+45] for i in range(0,len(remaining),45)] if initial else [remaining[-10:]]
    for window in windows:
        if not window:
            continue
        rows = _optional(szse_range,window[0],window[-1],code)
        if rows is None:
            rows = []
            for i in range(0,len(window),12):
                part = window[i:i+12]
                rows.extend(_optional(szse_range,part[0],part[-1],code) or [])
        recent.extend(rows)
    return merge_rows(recent,[])


def collect_board(board, sessions, old, cache, project, backfill=False):
    spec = BOARD_CONFIG[board]
    day = sessions[-1]
    if (old and not backfill and old['sessions'][-1] == day and complete_at(old,day)
            and datetime.fromisoformat(old['generatedAt']).astimezone(ZoneInfo('Asia/Shanghai')).date()
            == datetime.now(ZoneInfo('Asia/Shanghai')).date()):
        return old
    quote = spec['quote']
    source = fetch_json(f'https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param={quote},day,,,400,qfq')
    if source.get('code') != 0:
        raise ValueError('BOARD_BENCHMARK_UNAVAILABLE')
    ticker = source['data'][quote]
    closes = [{'date':r[0],'value':num(r[2])} for r in ticker.get('day',ticker.get('qfqday',[])) if r[0] in sessions]
    codes = [item['code'] for item in spec['funds']]
    funds_old = {f['code']:f['points'] for f in old['funds']} if old else {}
    caps_old = {p['date']:p for p in (old['marketCaps'] if old else [])}
    # First pass reads a full year. Subsequent runs give the latest dates priority and heal older gaps in bounded batches.
    candidates = [d for d in reversed(sessions) if d not in caps_old]
    cap_days = candidates if not old or backfill else candidates[:30]
    shares_by_code = {code:{p['date']:p['shares'] for p in funds_old.get(code,[])} for code in codes}
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        cap_tasks = [pool.submit(_optional,board_cap,board,d,cache) for d in cap_days]
        nav_tasks = {code:pool.submit(_optional,_nav,project,code) for code in codes}
        if board == 'star':
            missing = [d for d in reversed(sessions) if not all(shares_by_code[code].get(d) for code in codes)]
            days = missing if not old or backfill else missing[:30]
            share_tasks = [pool.submit(_optional,sse_board_shares,d,cache,codes) for d in days]
            for d, task in zip(days,share_tasks):
                for code,value in (task.result() or {}).items():
                    shares_by_code[code][d] = value
        else:
            share_tasks = {code:pool.submit(szse_board_shares,code,[d for d in sessions if not shares_by_code[code].get(d)],
                                           initial=not old or backfill) for code in codes}
            for code, task in share_tasks.items():
                shares_by_code[code].update({r['date']:r['shares'] for r in task.result() or []})
        funds = []
        for fund in spec['funds']:
            code = fund['code']
            nav = {p['date']:p['nav'] for p in funds_old.get(code,[])}
            nav.update({r['date']:r['nav'] for r in nav_tasks[code].result() or []})
            funds.append({**fund,'points':[{'date':d,'shares':shares_by_code[code].get(d),'nav':nav.get(d),'splitFactor':None} for d in sessions]})
        caps = merge_rows(list(caps_old.values()),[p for task in cap_tasks if (p:=task.result()) is not None])
    exchange = spec['funds'][0]['exchange']
    sources = ([{'id':'SSE','url':'https://www.sse.com.cn/market/stockdata/overview/day/'},
                {'id':'SSE','url':'https://www.sse.com.cn/market/funddata/volumn/etfvolumn/'}] if exchange=='SSE' else
               [{'id':'SZSE','url':'https://www.szse.cn/market/overview/index.html'},
                {'id':'SZSE','url':'https://www.szse.cn/market/fund/volume/etf/index.html'}])
    bundle = {'schemaVersion':'etf-observation-v1','capBasis':spec['capBasis'],'generatedAt':datetime.now(ZoneInfo('UTC')).isoformat(timespec='seconds'),
              'sessions':sessions,'indexCloses':closes,'funds':funds,'marketCaps':[p for p in caps if p['date'] in sessions],
              'sources':sources+[{'id':'Hithink','url':'https://fund.10jqka.com.cn/'},{'id':'Tencent','url':'https://gu.qq.com/'}],
              'notes':[f'分子为固定4只跟踪{spec["benchmark"]}的ETF。分母为交易所每日统计的整个{spec["label"]}A股流通市值。',
                       f'{spec["benchmark"]}日收盘仅用于过滤净值异常，按份额变动与同日净值估算申赎。']}
    if not complete_at(bundle,day):
        raise ValueError('WAITING_FOR_BOARD_CONFIRMED_DATA')
    return bundle
