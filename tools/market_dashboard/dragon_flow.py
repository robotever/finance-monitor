"""Private daily THS captures -> compressed, derived A-share flow ledger."""
import base64, gzip, json, os, ssl, subprocess, sys
from tempfile import TemporaryDirectory
from .dragon_watch import watch, compact_capture
from decimal import Decimal, ROUND_HALF_UP
from datetime import datetime
from pathlib import Path
from .market_observation_data import SH, Rest, SYMBOL, number, private_json, stamp

FIELDS = {'all':'net_value', 'org':'org_net_value', 'hot_money':'hot_money_net_value'}
ENDPOINT = 'special-data/dragon-tiger-list'

def split_cents(amount, count):
    q, r = divmod(abs(amount), count)
    return [(1 if amount >= 0 else -1)*(q+(i<r)) for i in range(count)]

def normalize(data, day, board):
    if data['trade_date'] != day or data['board_type'] != board:
        raise ValueError('DRAGON_SCOPE')
    items = ([r for group in data['hot_money_items'] for r in group['rows']]
             if board == 'hot_money' else data['stock_items'])
    if not items:
        raise ValueError('DRAGON_PENDING')
    seen, conflict, excluded = {}, set(), 0
    for row in items:
        if row.get('range_days') != 1:
            continue
        code, name, amount = row.get('thscode'), row.get('name'), row.get(FIELDS[board])
        if not SYMBOL.fullmatch(code or '') or not name or number(amount) is None:
            excluded += 1
            continue
        cents = int((Decimal(str(amount))*100).quantize(Decimal(1),rounding=ROUND_HALF_UP))
        labels = sorted({c['name'].strip() for c in row.get('concept_list') or []
                         if isinstance(c.get('name'),str) and c['name'].strip()}) or ['未分类']
        item = [code,name,cents,labels]
        if code in seen and seen[code] != item:
            conflict.add(code)
        seen[code] = item
    return [[v for k,v in seen.items() if k not in conflict],excluded+len(conflict)]

def top_five(day, entries, concepts):
    totals = {}
    for _, cents, ids in entries:
        for i, part in zip(ids, split_cents(cents, len(ids))):
            name = concepts[i]
            totals[name] = totals.get(name, 0) + part
    def side(sign):
        rows = [[k,v] for k,v in totals.items() if k != '未分类' and sign*v > 0]
        return sorted(rows, key=lambda row: -sign*row[1])[:5]
    return dict(date=day, inflow=side(1), outflow=side(-1))

def pack(days, read):
    ledger, symbols, concepts = [], {}, {}
    for day in days:
        boards = []
        for board in FIELDS:
            rows, skipped = normalize(read(day,board),day,board)
            entries = []
            for code,name,cents,labels in rows:
                symbol = symbols.setdefault((code,name),len(symbols))
                ids = [concepts.setdefault(label,len(concepts)) for label in labels]
                parts = split_cents(cents,len(ids))
                if sum(parts) != cents:
                    raise ValueError('DRAGON_IMBALANCE')
                entries.append([symbol,cents,ids])
            boards.append([skipped,entries])
        ledger.append([day,boards])
    body = dict(version=1,days=ledger,symbols=list(symbols),concepts=list(concepts))
    raw = json.dumps(body,ensure_ascii=False,separators=(',',':')).encode()
    return dict(version=1,date=days[-1],count=len(days),
                top=top_five(days[-1],ledger[-1][1][0][1],list(concepts)),
                gzip=base64.b64encode(gzip.compress(raw,mtime=0)).decode())

class FlowClient(Rest):
    def __init__(self, cache):
        self.headers = {'X-api-key':os.environ['HITHINK_API_KEY']}
        self.cache, self.sources = cache, []
        self.context = ssl.create_default_context(cafile='/etc/ssl/cert.pem' if Path('/etc/ssl/cert.pem').exists() else None)

def collect(root):
    cache = root/'dragon-private'
    with TemporaryDirectory() as tmp:
        _collect(root, cache, FlowClient(Path(tmp)))

def _collect(root, cache, client):
    dates = sorted({stamp(d['date_ms'])[:10] for d in client.get('calendar/trading-days')['item']})
    now = datetime.now(SH)
    days = [d for d in dates if d < now.date().isoformat() or (d == now.date().isoformat() and now.hour >= 18)]
    if not 200 <= len(days) <= 265:
        raise ValueError('DRAGON_CALENDAR')
    def read(day,board):
        path = cache/(day+board+'.json')
        if path.exists():
            return json.loads(path.read_text())
        data = client.get(ENDPOINT,board_type=board,date=day,timeout=20)
        normalize(data,day,board)
        private_json(path,compact_capture(data))
        return data
    result = pack(days,read)
    result['watch'] = watch({b:read(days[-1],b) for b in FIELDS},days[-1])
    if len(result['gzip']) > 840000:
        raise ValueError('DRAGON_SIZE')
    private_json(root/'dragon.json',result)

def refresh(project,root):
    env = os.environ.copy()
    if not env.get('HITHINK_API_KEY'):
        headers = subprocess.check_output([sys.executable,str(project/'tools/hithink_mcp_headers.py')],timeout=10)
        env['HITHINK_API_KEY'] = json.loads(headers)['X-api-key']
    subprocess.run([sys.executable,'-m','tools.market_dashboard.dragon_flow',str(root)],
                   env=env,check=True,timeout=210)

if __name__ == '__main__':
    collect(Path(sys.argv[1]))
