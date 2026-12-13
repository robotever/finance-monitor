import unittest
from tools.market_dashboard.research_plan import validate, context, archive
from tools.market_dashboard.tests.test_hourly_plan import sample
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory

class ResearchTests(unittest.TestCase):
    def test_validate(self):
        result=dict(view='结构分化',case='宽度改善但资金偏弱',add='等放量确认',cut='失守则暂停',strategy='区间回调修复',allocation=[30,10,30,10,20],used=['盘面','板块','宏观','资金','知识库'])
        validate(result,dict.fromkeys(result['used']))
        for key,value in [('allocation',[99]*5),('used',['盘面']*5),('view','https://bad'),('cut',''),('allocation',[101,-1,0,0,0])]:
            with self.assertRaises(ValueError):
                validate({**result,key:value},dict.fromkeys(result['used']))

    def test_missing(self):
        with TemporaryDirectory() as d:
            data=sample()
            pkt=context(Path(d),data,datetime.fromisoformat(data['snapshotAt']),[],False)
            self.assertEqual(list(pkt),['盘面'])
            self.assertNotIn('模型',archive(dict(strategy='暂停判断',plan='缺少行情')))


    def test_integration(self):
        from unittest.mock import patch
        from tools.market_dashboard.hourly_plan import record, merge_note
        import json
        with TemporaryDirectory() as d:
            data=sample()
            now=datetime.fromisoformat(data['snapshotAt'])
            row=dict(version=2,strategy='观察修复',plan='分化',allocation=[30,10,30,10,20],
                     add='确认',cut='失效',selection='观望',mode='模型综合研判',used=['盘面'])
            with patch('tools.market_dashboard.hourly_plan.research',return_value=row) as mock:
                for _ in range(2):
                    record(Path(d),data,now,project=Path(d))
                mock.assert_called_once()
            rows=json.loads(next((Path(d)/'hourly-plans').glob('*.json')).read_text())
            self.assertIn('短债30%',merge_note('## M6 · 个股信号追踪\n## M7 · 持仓',rows))

    def test_completed_analogs_only(self):
        from tools.market_dashboard.research_plan import analogs
        from datetime import timedelta
        days=[(datetime(2026,1,1)+timedelta(days=i)).date().isoformat() for i in range(100)]
        bars=[dict(date=d,close=100 if i<=80 else 900) for i,d in enumerate(days)]
        h=[dict(date=d,up=50,down=45,flat=5,turnover=500,mainNetFlow=1) for d in days]
        out=analogs(dict(indexBars=dict.fromkeys(('ashare','growth','dividend','small','large','tech'),bars),
                         objects={'ashare':{'history':h}}),days[80])
        self.assertEqual(out['ashare'],[0,0])
        indices=sorted(days.index(d) for d in out['历史相似日'])
        self.assertTrue(all(b-a>5 for a,b in zip(indices,indices[1:])))
        self.assertLess(indices[-1]+5,80)
