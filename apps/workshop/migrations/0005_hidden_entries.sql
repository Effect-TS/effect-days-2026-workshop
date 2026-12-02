CREATE TABLE hidden_entries (
  poll_id INTEGER NOT NULL REFERENCES polls (id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  PRIMARY KEY (poll_id, text)
);
