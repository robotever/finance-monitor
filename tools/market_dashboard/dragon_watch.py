"""Small signed stock and seat projections. No API responses in the browser."""
from decimal import Decimal, ROUND_HALF_UP
from .market_observation_data import SYMBOL, number

KEYS = ('buy_value','sell_value','net_value','org_net_value','hot_money_net_value')

def cents(v):
    if number(v) is None:
        return None
    return int((Decimal(str(v))*100).quantize(Decimal(1),rounding=ROUND_HALF_UP))

def project(rows, period):
    seen, conflicts = {}, set()
    for r in rows:
        code = r.get('thscode')
        if r.get('range_days') != period or not SYMBOL.fullmatch(code or '') or not r.get('name'):
            continue
        item = [code,r['name'],*(cents(r.get(k)) for k in KEYS)]
        if code in seen and item != seen[code]:
            conflicts.add(code)
        seen[code] = item
    return [v for k,v in seen.items() if k not in conflicts]

def watch(data, day):
    boards = []
    for board in ('all','org','hot_money'):
        d = data[board]
        if d['trade_date'] != day or d['board_type'] != board:
            raise ValueError('WATCH_SCOPE')
        rows = ([r for g in d['hot_money_items'] for r in g['rows']]
                if board == 'hot_money' else d['stock_items'])
        if not rows:
            raise ValueError('WATCH_PENDING')
        boards.append(rows)
    daily, three = ([project(rows,n) for rows in boards] for n in (1,3))
    valid = {1:{r[0] for r in daily[2]},3:{r[0] for r in three[2]}}
    seats = []
    for group in data['hot_money']['hot_money_items']:
        links = {}
        for r in group['rows']:
            code,n = r.get('thscode'),r.get('range_days')
            if code in valid.get(n,()):
                key = (n,code)
                v = cents(r.get('hot_money_item_net_value'))
                links[key] = v if links.get(key,v)==v else None
        if links and group.get('name'):
            seats.append([group['name'],cents(group.get('buying')),[[n,c,v] for (n,c),v in links.items()]])
    return dict(date=day,daily=daily,three=three,seats=seats)

def compact_capture(data):
    """Retain only the fields needed to regenerate projections and concept history."""
    def row(r):
        keys = ('thscode','name','range_days','hot_money_item_net_value',*KEYS)
        return {**{k:r[k] for k in keys if k in r},
                'concept_list':[{'name':c.get('name')} for c in r.get('concept_list') or []]}
    return dict(board_type=data['board_type'],trade_date=data['trade_date'],
                stock_items=[row(r) for r in data.get('stock_items',[])],
                hot_money_items=[dict(name=g['name'],buying=g.get('buying'),rows=[row(r) for r in g['rows']])
                                 for g in data.get('hot_money_items',[])])
