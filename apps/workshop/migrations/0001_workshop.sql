CREATE TABLE workshop (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL,
  registration_open INTEGER NOT NULL DEFAULT 0 CHECK (registration_open IN (0, 1))
);

INSERT INTO workshop (id, name, registration_open) VALUES (1, 'Effect Days 2026 Workshop', 0);
