CREATE TABLE plays (
  id TEXT PRIMARY KEY,
  started_at INTEGER NOT NULL
);

CREATE TABLE scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  play_id TEXT NOT NULL UNIQUE REFERENCES plays(id),
  name TEXT NOT NULL,
  ki INTEGER,
  score INTEGER NOT NULL,
  remaining_ms INTEGER NOT NULL,
  stats TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX scores_ranking ON scores (score DESC, id ASC);
