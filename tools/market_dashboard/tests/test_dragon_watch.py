import unittest
from tools.market_dashboard.dragon_watch import watch

class WatchTest(unittest.TestCase):
    def setUp(self):
        self.day='2026-12-11'
        r=dict(thscode='000001.SZ',name='测试',range_days=1,net_value=-1.05,hot_money_net_value=2)
        self.data={b:dict(board_type=b,trade_date=self.day,stock_items=[r,dict(r,range_days=3,net_value=3)]) for b in ('all','org','hot_money')}
        self.data['hot_money']['hot_money_items']=[dict(name=str(i),buying=i,rows=[dict(r,hot_money_item_net_value=i)]) for i in (0,2)]
    def test_alignment(self):
        self.data['org']['trade_date']='2026-12-10'
        with self.assertRaises(ValueError):watch(self.data,self.day)
    def test_distinct(self):
        d=watch(self.data,self.day)
        self.assertEqual(d['daily'][2],[['000001.SZ','测试',None,None,-105,None,200]])
        self.assertEqual(d['three'][0][0][4],300)
        self.assertEqual(len(d['seats']),2)
        self.assertEqual(d['seats'][0][2][0][2],0)
