import unittest
from datetime import datetime

from tools.market_dashboard.market_attention import collect_attention, project_history, project_list


class MarketAttentionTests(unittest.TestCase):
    now = datetime.fromisoformat('2026-12-13T11:00:00+08:00')
    time_ms = int(now.timestamp() * 1000)
    code = '600797.SH'

    def list_data(self):
        return {'timestamp': self.time_ms, 'item': [
            {'thscode':self.code, 'name':'示例', 'rank':1, 'heat':'123.4', 'rank_change':None},
        ]}

    def history_data(self, code):
        return {'item': [{'thscode':code, 'date':'2026-12-13', 'date_ms':self.time_ms, 'rank':280}]}

    def test_collection_keeps_failed_board_at_original_time(self):
        fixture = self

        class Client:
            def get(self, endpoint, **params):
                if 'skyrocket' in endpoint and params['period'] == 'hour':
                    raise ValueError('OFFLINE')
                if endpoint.endswith('rank-trend'):
                    assert params['start_date'] == '2026-11-14'
                    assert params['end_date'] == '2026-12-13'
                    return fixture.history_data(params['thscode'])
                return fixture.list_data()

        prior = {'lists': {'surgeHour': {'asOf': '2026-12-12T11:00:00+08:00', 'rows': []}}}
        result = collect_attention(Client(), prior, self.now)
        self.assertEqual(len(result['lists']), 4)
        self.assertEqual(result['lists']['surgeHour'], prior['lists']['surgeHour'])
        self.assertEqual(result['history'][self.code], [{'date':'2026-12-13', 'rank':280}])
        self.assertEqual(result['lists']['day']['rows'][0]['heat'], '123.4')
        self.assertIsNone(result['lists']['day']['rows'][0]['rankChange'])

    def test_bad_rows_do_not_create_verified_data(self):
        data = self.list_data()
        data['item'].append(data['item'][0])
        with self.assertRaisesRegex(ValueError, 'INVALID_ATTENTION_IDENTITY'):
            project_list(data, self.now)
        with self.assertRaisesRegex(ValueError, 'INVALID_ATTENTION_POINT'):
            project_history(self.history_data(self.code), '000001.SZ', '2026-11-14', '2026-12-13')

    def test_limit_up_reason_counts_each_stock_once_per_provider_tag(self):
        from tools.market_dashboard.market_observation_data import limit_up_reason_breadth
        pool = {'timestamp':self.time_ms, 'item':[
            {'limit_up_reason':'储能+算力+储能'},
            {'limit_up_reason':'储能'},
            {'limit_up_reason':None},
        ]}
        result = limit_up_reason_breadth(pool, '2026-12-11')
        self.assertEqual((result['date'], result['sample'], result['annotated']), ('2026-12-11', 3, 2))
        self.assertEqual(result['tags'], [{'label':'储能','count':2}, {'label':'算力','count':1}])
