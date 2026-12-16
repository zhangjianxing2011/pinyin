/** Capacitor applies each version in a separate transaction before exposing the DB. */
export const migrations = [
  {
    toVersion: 1,
    statements: [
      `CREATE TABLE IF NOT EXISTS mistakes (
        text_key TEXT PRIMARY KEY NOT NULL COLLATE BINARY,
        kind TEXT NOT NULL CHECK(kind IN ('char','phrase')),
        reading_json TEXT NOT NULL,
        source_word TEXT, source_index INTEGER,
        created_ms INTEGER NOT NULL, updated_ms INTEGER NOT NULL, data_version TEXT NOT NULL,
        CHECK(length(text_key) BETWEEN 1 AND 20),
        CHECK((kind='char' AND length(text_key)=1) OR (kind='phrase' AND length(text_key)>1))
      )`,
      'CREATE INDEX IF NOT EXISTS idx_mistakes_recent ON mistakes(created_ms DESC,text_key ASC)',
      'CREATE INDEX IF NOT EXISTS idx_mistakes_kind ON mistakes(kind,created_ms DESC,text_key ASC)',
    ],
  },
  {
    toVersion: 2,
    statements: [
      `CREATE TABLE IF NOT EXISTS learning_resume (
        id INTEGER PRIMARY KEY CHECK(id=1),
        revision INTEGER NOT NULL CHECK(revision>0),
        snapshot_json TEXT, updated_ms INTEGER NOT NULL
      )`,
    ],
  },
  {
    toVersion: 3,
    statements: [
      `CREATE TABLE IF NOT EXISTS writing_resume (
        id INTEGER PRIMARY KEY CHECK(id=1), snapshot_json TEXT NOT NULL
      )`,
    ],
  },
]

export const schemaVersion = migrations[migrations.length - 1]!.toVersion
