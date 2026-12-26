-- シェアした時点の成績。順位はあとから変わるため、そのときの値を残す
CREATE TABLE shares (
  id TEXT PRIMARY KEY,
  play_id TEXT NOT NULL UNIQUE REFERENCES plays(id),
  score INTEGER NOT NULL,
  rank INTEGER NOT NULL,
  total INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
