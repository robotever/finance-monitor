"""Apply the strategy research rules to the market observation's live cohort."""
from collections import defaultdict
from datetime import datetime
import json
from pathlib import Path
import re
import ssl
import urllib.request

from .strategy_environment_data import (
    EnvironmentError, SH, _index_closes, _industry_rows, _metrics, _pair, _pool,
    calculate_index_metrics, evaluate_rules, finite, industry_metrics, pct,
)
from .market_observation_data import private_json

BENCHMARK_URL = 'https://qt.gtimg.cn/q=sh000985'


def parse_benchmark_quote(raw, snapshot_at):
    match = re.fullmatch(r'v_sh000985="([^"\r\n]+)";?', raw.strip())
    values = match[1].split('~') if match else []
    try:
        if values[1:3] != ['中证全指', '000985']:
            raise ValueError()
        close, previous = map(float, values[3:5])
        quote_time = datetime.strptime(values[30], '%Y%m%d%H%M%S').replace(tzinfo=SH)
        captured = datetime.fromisoformat(snapshot_at).astimezone(SH)
        if (quote_time.date() != captured.date() or abs((quote_time-captured).total_seconds()) > 300
                or not all(finite(value) and value > 0 for value in (close, previous))):
            raise ValueError()
    except (ValueError, IndexError):
        raise EnvironmentError('INTRADAY_INDEX_UNAVAILABLE') from None
    return close, previous, quote_time.isoformat()


def intraday_cohort(quotes, history, days, symbols):
    if len(days) != 25:
        raise EnvironmentError('INTRADAY_HISTORY_WINDOW')
    window = set(days)
    bars = defaultdict(dict)
    for row in history:
        code, day = row['thscode'], row['date']
        if code in symbols and day in window:
            bars[code][day] = row
    pairs = []
    for quote in quotes:
        code = quote.get('thscode')
        if code not in symbols or bars[code].keys() != window:
            continue
        last, reference, volume, amount = (quote.get(key) for key in ('last_price','prev_price','volume','turnover'))
        if (not all(finite(value) and value > 0 for value in (last, reference, volume, amount))
                or not finite(quote.get('price_change_ratio_pct'))):
            continue
        past = [bars[code][day] for day in days]
        if not all(finite(row.get(key)) and row[key] > 0 for row in past for key in ('close','turnover')):
            continue
        # Corporate actions effective today may alter the quote's reference price.
        # Exclude mismatches until the same provider's adjustment is available.
        if abs(past[-1]['close']-reference) > .005:
            continue
        records = [dict(close=row['close'], amount=row['turnover'], forward_factor=1) for row in past]
        records.append(dict(close=last, amount=amount, forward_factor=1))
        pairs.append(_pair(code, records))
    return _metrics(pairs)


def _previous_closes(release, days, previous, cache):
    path = Path(cache)/'strategy-index-baseline.json'
    try:
        saved = json.loads(path.read_text())
        if saved['days'] == days[-65:] and len(saved['closes']) == 65 and all(finite(v) and v > 0 for v in saved['closes']):
            return saved['closes']
    except (OSError, ValueError, KeyError, TypeError):
        pass
    values = _index_closes(release, days, previous)
    private_json(path, {'days': days[-65:], 'closes': values})
    return values


def build_intraday(payload, quotes, history, days, root, cache):
    day, previous, at = (payload[key] for key in ('marketDate','previousMarketDate','snapshotAt'))
    release, symbols, _ = _pool(root)
    baseline = [d for d in days if d <= previous]
    metrics = intraday_cohort(quotes, history, baseline[-25:], symbols)
    valid = metrics['valid']
    width = pct(metrics['above'], valid)
    earlier_width = pct(metrics['previousAbove'], valid)
    change = width-earlier_width if valid else None
    coverage = dict(valid=valid, ratio=valid/len(symbols))
    breadth = dict(percent=width, changePp=change)
    retention = pct(metrics['held'], metrics['breakouts'])
    breakout = dict(percent=retention, total=metrics['breakouts'])
    volume = dict(medianRatio=metrics['medianRatio'])

    index = dict.fromkeys(('close','ma20','ma60','return5d','ma20Change5d'))
    quote_at = None
    try:
        ca = Path('/etc/ssl/cert.pem')
        context = ssl.create_default_context(cafile=str(ca) if ca.exists() else None)
        with urllib.request.urlopen(BENCHMARK_URL, timeout=8, context=context) as response:
            close, reference, quote_at = parse_benchmark_quote(response.read(4096).decode('gb18030'), at)
        closes = _previous_closes(release, baseline, previous, cache)
        if abs(closes[-1]-reference) > .02:
            raise EnvironmentError('INTRADAY_INDEX_REFERENCE_MISMATCH')
        index = calculate_index_metrics([*closes, close])
    except (OSError, ValueError):
        quote_at = None

    industry_rows, as_of = _industry_rows(root, release, day, cached_only=True)
    industries = industry_metrics(metrics['pairs'], industry_rows, as_of, index['return5d'], day)
    result = evaluate_rules(index=index, breadth=breadth, breakout=breakout, volume=volume,
                            coverage=coverage, industries=industries)
    return dict(version='strategy-intraday-v1', marketDate=day, snapshotAt=at,
                indexQuoteAt=quote_at, state=result['state'],
                matched=[row['id'] for row in result['strategies'] if row['matched']],
                sample=valid, expected=len(symbols), breadthPct=width, breadthChangePp=change,
                breakoutHeld=metrics['held'], breakoutSample=metrics['breakouts'],
                turnoverRatio=volume['medianRatio'], industryCoverage=industries['coverage'])
