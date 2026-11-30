import copy
from datetime import datetime, timezone
import unittest
from unittest.mock import patch
from pathlib import Path
import tempfile

from tools.market_dashboard.strategy_environment_data import (
    EnvironmentError, build_payload, cohort_metrics, evaluate_rules, industry_metrics, latest_completed_date,
)

class StrategyEnvironmentDataTests(unittest.TestCase):
    def setUp(self):
        self.days=[f'2026-10-{i:02d}' for i in range(1,27)]
        self.rows=[dict(thscode='000001.SZ',date=d,open=10,high=12,low=9,close=10,
                        volume=100,amount=100,forward_factor=1) for d in self.days]
        self.rows[-2]['close']=11
        self.rows[-1]['close']=10.5

    def metrics(self, rows=None):
        return cohort_metrics(self.rows if rows is None else rows,self.days,{'000001.SZ'})

    def test_strict_original_breakout_line_and_same_cohort(self):
        m=self.metrics()
        self.assertEqual((m['valid'],m['above'],m['previousAbove']),(1,1,0))
        self.assertEqual((m['breakouts'],m['held']),(1,1))
        self.rows[-1]['close']=10
        self.assertEqual(self.metrics()['held'],0)

    def test_missing_invalid_suspension_and_factor_exclude_full_cohort(self):
        self.assertEqual(self.metrics(self.rows[:-1])['valid'],0)
        for key,value in [('volume',0),('amount',0),('forward_factor',None),('forward_factor',float('nan')),('high',9),('open',0)]:
            rows=copy.deepcopy(self.rows);rows[3][key]=value
            self.assertEqual(self.metrics(rows)['valid'],0,(key,value))

    def test_empty_cohort_has_no_industry_coverage_or_matches(self):
        industries = industry_metrics([], [], None, 0, '2026-11-30')
        self.assertEqual((industries['matched'], industries['total']), (0, 0))
        self.assertIsNone(industries['coverage'])
        inputs = self.rule_input()
        inputs.update(industries=industries, coverage={'valid': 0, 'ratio': 0})
        result = evaluate_rules(**inputs)
        self.assertEqual(result['state'], '证据不足')
        self.assertFalse(any(row['matched'] for row in result['strategies']))

    def test_duplicate_and_calendar_gaps_fail_closed(self):
        with self.assertRaises(EnvironmentError):self.metrics(self.rows+[self.rows[0]])
        with self.assertRaises(EnvironmentError):cohort_metrics(self.rows,self.days[:-1],{'000001.SZ'})

    def test_calendar_before_close_and_weekend(self):
        days=['2026-11-26','2026-11-27','2026-11-30']
        self.assertEqual(latest_completed_date(days,datetime(2026,11,27,6,59,tzinfo=timezone.utc)),'2026-11-26')
        self.assertEqual(latest_completed_date(days,datetime(2026,11,27,7,tzinfo=timezone.utc)),'2026-11-27')
        self.assertEqual(latest_completed_date(days,datetime(2026,11,29,7,tzinfo=timezone.utc)),'2026-11-27')

    def rule_input(self):
        return dict(index={'close':110,'ma20':105,'ma60':100,'return5d':1,'ma20Change5d':1},
                    breadth={'percent':50,'changePp':3},breakout={'total':30,'percent':60},
                    volume={'medianRatio':1},coverage={'valid':1000,'ratio':.8},
                    industries={'coverage':.8,'strongCount':3,'defensiveCount':3},stale=False)

    def test_rule_boundaries_and_coverage(self):
        kwargs=self.rule_input();r=evaluate_rules(**kwargs)
        self.assertTrue(r['strategies'][0]['matched']);self.assertTrue(r['strategies'][1]['matched'])
        kwargs['coverage']['valid']=999
        r=evaluate_rules(**kwargs);self.assertEqual(r['state'],'证据不足')
        self.assertFalse(any(s['matched'] for s in r['strategies']))
        kwargs=self.rule_input();kwargs['breakout']['total']=29
        self.assertFalse(evaluate_rules(**kwargs)['strategies'][0]['matched'])
        kwargs=self.rule_input();kwargs['industries']['coverage']=.7999
        self.assertFalse(evaluate_rules(**kwargs)['strategies'][1]['matched'])

    def test_systemic_stale_and_missing_gates(self):
        kwargs=self.rule_input();kwargs['index'].update(close=90,return5d=-5)
        kwargs['breadth'].update(percent=14.99,changePp=0)
        r=evaluate_rules(**kwargs);self.assertEqual(r['state'],'系统性下跌');self.assertFalse(any(x['matched'] for x in r['strategies']))
        kwargs=self.rule_input();kwargs['stale']=True
        self.assertFalse(any(x['matched'] for x in evaluate_rules(**kwargs)['strategies']))
        kwargs=self.rule_input();kwargs['index']['ma60']=None
        self.assertEqual(evaluate_rules(**kwargs)['state'],'证据不足')

    def test_industry_equal_weight_relative_return_and_small_sample(self):
        pairs=[dict(thscode=f'{i:06d}.SZ',c0=110,c5=100,ma0=105,ma5=105) for i in range(21)]
        rows=[dict(code=f'sz.{i:06d}',industry='测试',updateDate='2026-10-26',industryClassification='证监会行业分类') for i in range(20)]
        m=industry_metrics(pairs,rows,'2026-10-26',5,'2026-10-26')
        self.assertEqual(m['matched'],20);self.assertEqual(m['eligibleCount'],1)
        self.assertAlmostEqual(m['leaders'][0]['relativeReturn5d'],(1.1/1.05-1)*100)
        m=industry_metrics(pairs,rows[:-1],'2026-10-26',5,'2026-10-26')
        self.assertEqual(m['eligibleCount'],0)
        rows[0]['updateDate']='2026-10-27'
        with self.assertRaises(EnvironmentError):industry_metrics(pairs,rows,'2026-10-26',5,'2026-10-26')


    def test_regional_double_yang_hint_requires_usable_non_systemic_evidence(self):
        kwargs=self.rule_input();kwargs['industries'].update(strongCount=1,leaders=[dict(name='测试',relativeReturn5d=3,breadthPercent=55,breadthChangePp=1)])
        result=evaluate_rules(**kwargs)
        self.assertFalse(result['strategies'][1]['matched'])
        self.assertTrue(any('仅测试行业可观察双阳' in c for c in result['conflicts']))
        kwargs['stale']=True
        self.assertFalse(any('仅测试' in c for c in evaluate_rules(**kwargs)['conflicts']))
        kwargs['stale']=False;kwargs['index'].update(close=90,return5d=-5);kwargs['breadth'].update(percent=14,changePp=0)
        self.assertFalse(any('仅测试' in c for c in evaluate_rules(**kwargs)['conflicts']))
        kwargs=self.rule_input();kwargs['industries']['strongCount']=0
        self.assertFalse(any('可观察双阳' in c for c in evaluate_rules(**kwargs)['conflicts']))

    def test_exact_three_percent_range_boundary(self):
        kwargs=self.rule_input();kwargs['index'].update(close=103,ma20=100,ma60=90,ma20Change5d=2)
        kwargs['breakout']['percent']=50
        self.assertTrue(evaluate_rules(**kwargs)['strategies'][3]['matched'])

    def test_unverified_industry_classification_not_used(self):
        pairs=[dict(thscode=f'{i:06d}.SZ',c0=110,c5=100,ma0=105,ma5=105) for i in range(20)]
        rows=[dict(code=f'sz.{i:06d}',industry='测试',updateDate='2026-10-26',industryClassification='其他分类') for i in range(20)]
        self.assertEqual(industry_metrics(pairs,rows,'2026-10-26',5,'2026-10-26')['matched'],0)


    def test_build_missing_index_retains_partial_null_and_blocks_matching(self):
        module='tools.market_dashboard.strategy_environment_data.'
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);cli=root/'tools/npm-global/node_modules/.bin/hithink-finance'
            cli.parent.mkdir(parents=True);cli.touch()
            m=self.metrics()
            with patch(module+'_data_root',return_value=root), patch(module+'_calendar',return_value=['2026-10-26']), \
                 patch(module+'_query',return_value=[{'latest':'2026-10-26'}]), \
                 patch(module+'_pool',return_value=(root,{'000001.SZ'},'2026-10-26')), \
                 patch(module+'_read_metrics',return_value={f'2026-10-{i:02d}':m for i in range(24,27)}), \
                 patch(module+'_index_metrics',side_effect=EnvironmentError('INDEX_SOURCE_UNAVAILABLE')), \
                 patch(module+'_industry_rows',return_value=([],None)):
                # Supply 26 historical official dates; as_of does not use today's clock.
                days=['2026-09-29','2026-09-30']+[f'2026-10-{i:02d}' for i in range(1,27)]
                with patch(module+'_calendar',return_value=days):
                    payload=build_payload(root,'2026-10-26')
            self.assertEqual(payload['status'],'partial')
            self.assertIsNone(payload['index']['close'])
            self.assertEqual(payload['state'],'证据不足')
            self.assertFalse(any(s['matched'] for s in payload['strategies']))
            self.assertTrue(any('指数缺少' in x for x in payload['limitations']))

if __name__=='__main__':unittest.main()
