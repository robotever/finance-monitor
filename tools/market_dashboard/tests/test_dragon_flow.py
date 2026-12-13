import unittest
from tools.market_dashboard.dragon_flow import normalize, split_cents

class DragonTest(unittest.TestCase):
    def test_exact_split(self):
        for cents in (100,-100,0,1,-1):
            parts=split_cents(cents,3)
            self.assertEqual(sum(parts),cents)
            self.assertLessEqual(max(parts)-min(parts),1)
    def test_hot(self):
        r=dict(thscode='600000.SH',name='甲',range_days=1,hot_money_net_value=-1.01,
               concept_list=[dict(name='A'),dict(name='A'),dict(name='B')])
        data=dict(board_type='hot_money',trade_date='2026-12-11',
                  hot_money_items=[dict(rows=[r,r,dict(r,range_days=3),dict(r,thscode=None)])])
        self.assertEqual(normalize(data,'2026-12-11','hot_money'),[[['600000.SH','甲',-101,['A','B']]],1])
        data['hot_money_items'][0]['rows'].append(dict(r,hot_money_net_value=10))
        self.assertEqual(normalize(data,'2026-12-11','hot_money'),[[],2])
    def test_unclassified(self):
        row=dict(thscode='000001.SZ',name='甲',range_days=1,org_net_value=0,net_value=12)
        d=dict(board_type='org',trade_date='2026-12-11',stock_items=[row])
        self.assertEqual(normalize(d,'2026-12-11','org')[0][0][2:],[0,['未分类']])
        with self.assertRaises(ValueError):normalize(d,'2026-12-10','org')
