ALTER TABLE polls ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX polls_one_active ON polls (status) WHERE status = 'active';

CREATE TABLE responses (
  poll_id INTEGER NOT NULL REFERENCES polls (id) ON DELETE CASCADE,
  participant_id TEXT NOT NULL,
  option_id INTEGER REFERENCES poll_options (id) ON DELETE CASCADE,
  text TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (poll_id, participant_id)
);
