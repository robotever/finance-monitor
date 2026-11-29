import unittest
from datetime import datetime
from tempfile import TemporaryDirectory
from pathlib import Path
from unittest.mock import patch
from tools.market_dashboard.strategy_environment_service import slot, run, publish

class EnvironmentServiceTests(unittest.TestCase):
 def test_daily_phase_does_not_require_screen_session(self):
  self.assertEqual(slot(datetime.fromisoformat('2026-11-27T06:59:00+00:00')),'2026-11-27-pre')
  self.assertEqual(slot(datetime.fromisoformat('2026-11-27T07:15:00+00:00')),'2026-11-27-post')
 def test_wrong_publish_endpoint_denied_before_network(self):
  for url in ['http://newsmonitor.pages.dev/api/strategy-environment','https://evil.example/api/strategy-environment','https://newsmonitor.pages.dev/api/market-observation']:
   with self.assertRaises(ValueError): publish({},url,'secret')
 def test_failed_build_preserves_last_and_no_completed_slot(self):
  with TemporaryDirectory() as d:
   root=Path(d);(root/'latest.json').write_text('{"original":true}')
   with patch('tools.market_dashboard.strategy_environment_service.capture_auxiliary',return_value=[]), patch('tools.market_dashboard.strategy_environment_service.build_payload',side_effect=ValueError('NOT_READY')):
    with self.assertRaises(ValueError):run(root,Path(d),Path(d),now=datetime.fromisoformat('2026-11-27T08:00:00+00:00'),no_publish=True)
   self.assertEqual((root/'latest.json').read_text(),'{"original":true}')
   self.assertNotIn('true',(root/'attempt.json').read_text())
 def test_capture_runs_even_if_core_already_current(self):
  import json
  with TemporaryDirectory() as d:
   root=Path(d);(root/'attempt.json').write_text(json.dumps({'slot':'2026-11-27-pre','ok':True,'published':True}))
   with patch('tools.market_dashboard.strategy_environment_service.capture_auxiliary',return_value=[]) as capture,patch('tools.market_dashboard.strategy_environment_service.build_payload') as build:
    r=run(root,root,root,now=datetime.fromisoformat('2026-11-27T06:00:00+00:00'))
   self.assertEqual(r['status'],'already_current');capture.assert_called_once();build.assert_not_called()
 def test_partial_core_retries_but_auxiliary_only_partial_can_complete(self):
  import json,os,time
  from copy import deepcopy
  good={'marketDate':'2026-11-27','observedAt':'2026-11-29T10:00:00Z','cutoffAt':'2026-11-27T15:00:00+08:00','status':'partial','sources':[],'coverage':{'valid':5544,'ratio':.99},'index':{'close':4951.92,'ma20':4977.03,'ma60':5392.1,'return5d':4.35,'ma20Change5d':-1.56},'breadth':{'percent':18.49,'changePp':10.73}}
  bad=deepcopy(good);bad['index']['close']=None
  with TemporaryDirectory() as d:
   root=Path(d)
   with patch('tools.market_dashboard.strategy_environment_service.capture_auxiliary',return_value=[]),patch('tools.market_dashboard.strategy_environment_service.validate_file'),patch('tools.market_dashboard.strategy_environment_service.build_payload',side_effect=[bad,good]) as build:
    run(root,root,root,now=datetime.fromisoformat('2026-11-29T10:30:00+00:00'),no_publish=True)
    self.assertFalse(json.loads((root/'attempt.json').read_text())['ok'])
    os.utime(root/'attempt.json',(time.time()-1800,time.time()-1800))
    run(root,root,root,now=datetime.fromisoformat('2026-11-29T11:00:00+00:00'),no_publish=True)
    self.assertTrue(json.loads((root/'attempt.json').read_text())['ok']);self.assertEqual(build.call_count,2)
 def test_no_publish_capture_does_not_consume_production_publication(self):
  import json
  with TemporaryDirectory() as d:
   root=Path(d);(root/'attempt.json').write_text(json.dumps({'slot':'2026-11-27-post','ok':True,'published':False}))
   with patch('tools.market_dashboard.strategy_environment_service.capture_auxiliary',return_value=[]),patch('tools.market_dashboard.strategy_environment_service.build_payload',side_effect=ValueError('RETRY_FOR_PUBLICATION')):
    with self.assertRaisesRegex(ValueError,'RETRY_FOR_PUBLICATION'):run(root,root,root,now=datetime.fromisoformat('2026-11-27T08:00:00Z'))
