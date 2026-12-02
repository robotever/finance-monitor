import unittest
from datetime import date, timedelta

from tools.market_dashboard.strategy_intraday import intraday_cohort, parse_benchmark_quote


class IntradayStrategyTests(unittest.TestCase):
    def test_latest_quote_updates_width_and_breakout_and_rejects_bad_reference(self):
        days = [(date(2026, 11, 1) + timedelta(days=n)).isoformat() for n in range(25)]
        symbols = {'000001.SZ', '000002.SZ', '000003.SZ'}
        history = [dict(thscode=symbol, date=d, close=11 if d == days[-1] else 10, turnover=100)
                   for symbol in symbols for d in days if (symbol, d) != ('000003.SZ', days[4])]
        quotes = [dict(thscode=symbol, last_price=last, prev_price=previous, volume=10, turnover=50, price_change_ratio_pct=1)
                  for symbol, last, previous in [('000001.SZ',12,11),('000002.SZ',12,5),('000003.SZ',12,11)]]
        result = intraday_cohort(quotes, history, days, symbols)
        self.assertEqual((result['valid'], result['above'], result['previousAbove']), (1, 1, 0))
        self.assertEqual((result['breakouts'], result['held'], result['medianRatio']), (1, 1, .5))
        quotes[0]['last_price'] = 9
        result = intraday_cohort(quotes, history, days, symbols)
        self.assertEqual((result['above'], result['held']), (0, 0))

    def test_benchmark_checks_identity_and_timestamp(self):
        fields = ['1','中证全指','000985','5073.08','5039.57'] + ['']*25 + ['20261202142500']
        raw = 'v_sh000985="'+'~'.join(fields)+'";'
        self.assertEqual(parse_benchmark_quote(raw,'2026-12-02T14:26:00+08:00'),(5073.08,5039.57,'2026-12-02T14:25:00+08:00'))
        with self.assertRaises(ValueError):
            parse_benchmark_quote(raw,'2026-12-02T14:31:00+08:00')
        with self.assertRaises(ValueError):
            parse_benchmark_quote(raw.replace('中证全指','全收益'),'2026-12-02T14:26:00+08:00')
