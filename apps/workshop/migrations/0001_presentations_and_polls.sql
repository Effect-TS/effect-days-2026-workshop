CREATE TABLE presentations (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL
);

CREATE TABLE polls (
  id INTEGER PRIMARY KEY,
  presentation_id INTEGER NOT NULL REFERENCES presentations (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  kind TEXT NOT NULL,
  question TEXT NOT NULL,
  status TEXT NOT NULL
);

CREATE INDEX polls_by_presentation ON polls (presentation_id, position);

CREATE TABLE poll_options (
  id INTEGER PRIMARY KEY,
  poll_id INTEGER NOT NULL REFERENCES polls (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  label TEXT NOT NULL
);

CREATE INDEX poll_options_by_poll ON poll_options (poll_id, position);
