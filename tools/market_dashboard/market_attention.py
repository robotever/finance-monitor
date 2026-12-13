"""Bounded public projection of the same-source A-share attention rankings."""
from datetime import datetime, timedelta, timezone
import re

from .market_observation_data import Rest, SH, SYMBOL, stamp

LISTS = {
    'day': ('hot-stock-list', 'day'),
    'hour': ('hot-stock-list', 'hour'),
    'surgeDay': ('skyrocket-list', 'day'),
    'surgeHour': ('skyrocket-list', 'hour'),
}
LIMIT = 20
HEAT = re.compile(r'^\d{1,20}(?:\.\d{1,8})?$')


def project_list(data, now):
    as_of = stamp(data['timestamp'])
    items = data['item']
    if not isinstance(items, list) or len(items) > LIMIT or datetime.fromisoformat(as_of) > now + timedelta(minutes=5):
        raise ValueError('INVALID_ATTENTION_LIST')
    ranks, codes, rows = set(), set(), []
    for item in items:
        code = item.get('thscode')
        if not isinstance(code, str) or not SYMBOL.fullmatch(code):
            continue
        rank, name = item['rank'], item['name']
        if (type(rank) is not int or not 1 <= rank <= 100 or rank in ranks or code in codes
                or not isinstance(name, str) or not 0 < len(name) <= 60):
            raise ValueError('INVALID_ATTENTION_IDENTITY')
        ranks.add(rank)
        codes.add(code)
        heat, change = item.get('heat'), item.get('rank_change')
        rows.append(dict(code=code, name=name, rank=rank,
                         heat=heat if isinstance(heat, str) and HEAT.fullmatch(heat) else None,
                         rankChange=change if type(change) is int and abs(change) <= 100000 else None))
    if items and not rows:
        raise ValueError('ATTENTION_IDENTITIES_MISSING')
    return dict(asOf=as_of, rows=sorted(rows, key=lambda row: row['rank']))


def project_history(data, code, start, end):
    items = data['item']
    if not isinstance(items, list) or len(items) > 30:
        raise ValueError('INVALID_ATTENTION_HISTORY')
    points = {}
    for item in items:
        day, rank = item['date'], item['rank']
        if (item['thscode'] != code or day != stamp(item['date_ms'])[:10] or not start <= day <= end
                or day in points or type(rank) is not int or not 1 <= rank <= 100000):
            raise ValueError('INVALID_ATTENTION_POINT')
        points[day] = rank
    return [dict(date=day, rank=points[day]) for day in sorted(points)]


def collect_attention(client, previous=None, now=None):
    now = now or datetime.now(timezone.utc)
    previous = previous or {}
    lists = dict(previous.get('lists', {}))
    refreshed = False
    for key, (endpoint, period) in LISTS.items():
        try:
            board = project_list(client.get('special-data/' + endpoint, period=period, limit=LIMIT, timeout=4), now)
            prior = lists.get(key)
            if prior and datetime.fromisoformat(board['asOf']) < datetime.fromisoformat(prior['asOf']):
                continue
            lists[key] = board
            refreshed = True
        except (OSError, ValueError, TypeError, KeyError, AttributeError):
            continue
    if not refreshed:
        return previous or None
    end = now.astimezone(SH).date()
    end, start = end.isoformat(), (end - timedelta(days=29)).isoformat()
    history = {}
    for row in lists.get('day', {}).get('rows', [])[:3]:
        code = row['code']
        try:
            data = client.get('special-data/hot-stock-rank-trend', thscode=code, start_date=start, end_date=end, timeout=4)
            history[code] = project_history(data, code, start, end)
        except (OSError, ValueError, TypeError, KeyError, AttributeError):
            if code in previous.get('history', {}):
                history[code] = [p for p in previous['history'][code] if start <= p['date'] <= end]
    return dict(version='market-attention-v1', collectedAt=now.isoformat(), lists=lists, history=history)


def update_attention(payload, previous, project_root, state_root):
    saved = previous.get('attention')
    try:
        client = Rest(project_root, state_root / 'market-attention-private')
        attention = collect_attention(client, saved)
    except (OSError, ValueError):
        attention = saved
    if attention:
        payload['attention'] = attention
    return attention is not None
