-- Independent research environment: existing observation/scoring tables are untouched.
CREATE TABLE IF NOT EXISTS strategy_environment_latest (
 id INTEGER PRIMARY KEY CHECK(id=1),
 market_date TEXT NOT NULL,
 cutoff_at TEXT NOT NULL,
 observed_at TEXT NOT NULL,
 payload_json TEXT NOT NULL
);
