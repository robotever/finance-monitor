import json
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from tools.market_dashboard.hourly_plan import choose, merge_note, record


def sample(time='10:32', up=71, median=.7):
    day='2026-12-11'
    at=f'{day}T{time}:00+08:00'
    def group(name, **metrics):
        return dict(id=name,metrics=[dict(id=k,value=v) for k,v in metrics.items()])
    return dict(snapshotAt=at,observedAt=at,marketDate=day,
                scope=dict(expected=5500,received=5500,active=5400),
                groups=[group('breadth',upShare=up,medianChange=median),
                        group('relay',downCount=10,sealRate=79,yesterdayReturn=1)],
                strategyMatch=dict(snapshotAt=at,marketDate=day,sample=5300,breakoutSample=100,
                                   breakoutHeld=65,breadthPct=60,breadthChangePp=5),
                details=dict(relay=dict(status='ok',date=day,asOf=at,downAsOf=at)),
                turnover=dict(rows=[dict(id='all',changePct=8,comparisonMode='same-minute',currentAsOf=at)]))


class TestPlans(unittest.TestCase):
    def test_priority_and_missing(self):
        d=sample()
        self.assertEqual(choose(d)[0],'趋势放量突破')
        d.pop('turnover')
        self.assertEqual(choose(d)[0],'区间回调修复')
        d['details']['relay']['reasonBreadth']=dict(date=d['marketDate'],asOf=d['snapshotAt'],tags=[dict(label='机器人',count=5)])
        self.assertIn('机器人',choose(d)[1])
        d['details']['relay']['reasonBreadth']['asOf']='2026-12-13T10:00:00+08:00'
        self.assertEqual(choose(d)[0],'区间回调修复')
        d.pop('strategyMatch')
        self.assertIn('观望',choose(d)[0])
        d['scope']['active']=2000
        self.assertEqual(choose(d)[0],'暂停判断')
        self.assertEqual(choose(sample(up=35))[0],'低波防守')
        self.assertEqual(choose(sample(median=-2))[0],'空仓观望')
        d=sample()
        d['groups'][1]['metrics'][0]['value']=75
        self.assertEqual(choose(d)[0],'空仓观望')

    def test_schedule_and_archive(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for time in ('09:34','09:37','10:00','10:31','11:30','12:00','13:03','14:04','15:02','16:01'):
                d=sample(time)
                now=datetime.fromisoformat(d['snapshotAt'])
                record(root,d,now+timedelta(days=1))
                record(root,d,now)
                record(root,d,now)
            rows=json.loads((root/'hourly-plans/2026-12-11.json').read_text())
            self.assertEqual([x['slot'] for x in rows],['09:35','10:30','11:30','13:00','14:00','15:00'])
            text='## M6 · 个股信号追踪\n<!-- daily-watch:start -->\n原文\n<!-- daily-watch:end -->\n\n## M7 · 持仓\n手记'
            note=merge_note(text,rows[:1])
            note=merge_note(note,rows)
            self.assertEqual(merge_note(note,rows),note)
            self.assertEqual(note.count('趋势放量突破'),6)
            self.assertIn('原文',note)
            self.assertTrue(note.endswith('手记'))
            with self.assertRaises(ValueError):
                merge_note(note.replace('<!-- finance-hourly:end -->',''),rows)
