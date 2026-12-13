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

    def test_top_five(self):
        from tools.market_dashboard.dragon_flow import top_five
        labels=['未分类','甲','乙','丙','丁','戊','己','庚','辛']
        rows=[[0,5000,[0]],[1,101,[1,2]],[2,-51,[1]],[3,-12,[3]],[4,-23,[4]]]
        rows.extend([[i,i,[i]] for i in range(5,9)])
        top=top_five('2026-12-11',rows,labels)
        self.assertEqual(top['inflow'],[['乙',50],['辛',8],['庚',7],['己',6],['戊',5]])
        self.assertEqual(top['outflow'],[['丁',-23],['丙',-12]])
        self.assertEqual(top_five('2026-12-11',[],labels)['outflow'],[])
