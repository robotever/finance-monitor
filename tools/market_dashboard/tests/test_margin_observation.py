import unittest
from tools.market_dashboard.margin_observation import parse_margin_rows, parse_market_cap


class MarginObservationTests(unittest.TestCase):
    def test_strict_scope_and_dates(self):
        day = '2026-12-01'
        rows = [{'DIM_DATE':day+' 00:00:00','SCDM':code,'RZYE':amount}
                for code,amount in [('001',10**12),('007',2*10**12),('002',10**10)]]
        self.assertEqual(parse_margin_rows(rows,[day]),{day:3*10**12})
        self.assertEqual(parse_margin_rows(rows[:1],[day]),{})
        with self.assertRaises(ValueError):
            parse_margin_rows(rows+[rows[0]],[day])

    def test_total_cap_excludes_b_and_does_not_use_negotiable_value(self):
        day='2026-12-01'
        sh={'result':[{'PRODUCT_CODE':code,'TRADE_DATE':'20261201','TOTAL_VALUE':value,'NEGO_VALUE':'1000'}
                      for code,value in [('01','500000'),('02','900'),('03','140000')]]}
        sz=[{'metadata':{'subname':day,'catalogid':'1803_sczm','cols':{'sjzz':'总市值<br>(亿元)'}},
             'data':[{'lbmc':name,'sjzz':value,'ltsz':'1000'} for name,value in [('主板A股','200000'),('创业板A股','150000'),('主板B股','300')]]}]
        self.assertEqual(parse_market_cap(sh,'sh',day),64*10**12)
        self.assertEqual(parse_market_cap(sz,'sz',day),35*10**12)
        with self.assertRaises(ValueError):parse_market_cap(sh,'sh','2026-12-02')
