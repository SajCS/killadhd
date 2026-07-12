use tauri_plugin_sql::{Migration, MigrationKind};

fn migrations() -> Vec<Migration> {
  vec![Migration {
    version: 1,
    description: "create tasks and settings tables",
    sql: "
      CREATE TABLE IF NOT EXISTS tasks (
        id                 TEXT PRIMARY KEY,
        title              TEXT NOT NULL,
        notes              TEXT,
        duration_minutes   INTEGER NOT NULL,
        quadrant           TEXT NOT NULL,
        scheduled_start    TEXT,
        scheduled_end      TEXT,
        done_by_latest     TEXT,
        status             TEXT NOT NULL DEFAULT 'pending',
        elapsed_minutes    REAL NOT NULL DEFAULT 0,
        extensions_minutes REAL NOT NULL DEFAULT 0,
        created_at         TEXT NOT NULL,
        completed_at       TEXT,
        original_quadrant  TEXT NOT NULL,
        escalated          INTEGER NOT NULL DEFAULT 0,
        deferral_count     INTEGER NOT NULL DEFAULT 0,
        sort_order         INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
      CREATE TABLE IF NOT EXISTS settings (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    ",
    kind: MigrationKind::Up,
  }]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(
      tauri_plugin_sql::Builder::default()
        .add_migrations("sqlite:killadhd.db", migrations())
        .build(),
    )
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
