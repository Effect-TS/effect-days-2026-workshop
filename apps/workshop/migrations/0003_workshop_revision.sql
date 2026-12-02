CREATE TABLE workshop_revision (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL
);

INSERT INTO workshop_revision (id, revision) SELECT 1, COALESCE(MAX(revision), 0) FROM polls;
