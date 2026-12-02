import unittest
from tools.market_dashboard.etf_board_observation import parse_board_cap


class BoardCapTests(unittest.TestCase):
    def test_selects_entire_board_and_enforces_trade_date_and_unit(self):
        day = '2026-12-01'
        sse = {'result': [{'PRODUCT_CODE':'01','TRADE_DATE':'20261201','NEGO_VALUE':'300000'},
                          {'PRODUCT_CODE':'03','TRADE_DATE':'20261201','NEGO_VALUE':'87,612.34'}]}
        szse = [{'metadata':{'subname':day,'catalogid':'1803_sczm','cols':{'ltsz':'流通市值<br>(亿元)'}},
                 'data':[{'lbmc':'股票','ltsz':'500001'}, {'lbmc':'&nbsp;创业板A股','ltsz':'117,798.78'}]}]
        self.assertEqual(parse_board_cap(sse,'star',day), 8761234000000)
        self.assertEqual(parse_board_cap(szse,'chinext',day), 11779878000000)
        with self.assertRaises(ValueError):
            parse_board_cap(sse,'star','2026-12-02')
        szse[0]['metadata']['cols']['ltsz']='流通市值<br>(元)'
        with self.assertRaises(ValueError):
            parse_board_cap(szse,'chinext',day)

    def test_confirmed_latest_is_independent_of_failed_historical_pages(self):
        from unittest.mock import patch
        from tools.market_dashboard.etf_board_observation import szse_board_shares
        days = ['2026-11-27','2026-11-30','2026-12-01']
        def request(start,end,code):
            if end != days[-1]:
                raise RuntimeError('PUBLIC_SOURCE_UNAVAILABLE')
            self.assertEqual((start,code),(end,'159915.SZ'))
            return [{'date':end,'shares':30000}]
        with patch('tools.market_dashboard.etf_board_observation.szse_range',side_effect=request):
            self.assertEqual(szse_board_shares('159915.SZ',days,initial=True),[{'date':days[-1],'shares':30000}])
