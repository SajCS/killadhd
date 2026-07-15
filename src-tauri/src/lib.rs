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
  },
  Migration {
    version: 2,
    description: "add unseen-update indicator columns (DESIGN_V2 §7.4)",
    sql: "
      ALTER TABLE tasks ADD COLUMN has_unseen_update INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE tasks ADD COLUMN last_update_reason TEXT;
    ",
    kind: MigrationKind::Up,
  },
  Migration {
    version: 3,
    description: "add allow_overlap for intentionally concurrent tasks (DESIGN_V3 §5)",
    sql: "ALTER TABLE tasks ADD COLUMN allow_overlap INTEGER NOT NULL DEFAULT 0;",
    kind: MigrationKind::Up,
  },
  Migration {
    version: 4,
    description: "track deadline origin: day-derived vs user-set (DESIGN_V5 §4)",
    sql: "ALTER TABLE tasks ADD COLUMN deadline_derived INTEGER NOT NULL DEFAULT 0;",
    kind: MigrationKind::Up,
  }]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  #[allow(unused_mut)]
  let mut builder = tauri::Builder::default()
    .plugin(
      tauri_plugin_sql::Builder::default()
        .add_migrations("sqlite:killadhd.db", migrations())
        .build(),
    )
    .plugin(tauri_plugin_process::init())
    .plugin(tauri_plugin_opener::init());

  // Auto-update (DESIGN_V2 §1.1): a desktop-only capability.
  #[cfg(desktop)]
  {
    builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
  }

  builder
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }

      // Re-assert always-on-top for the widget at runtime. Some platforms
      // (notably Linux/Wayland compositors such as Hyprland) ignore or
      // reject it; in that case the widget degrades gracefully to a plain
      // floating window instead of failing the app.
      use tauri::Manager;
      if let Some(widget) = app.get_webview_window("widget") {
        if let Err(err) = widget.set_always_on_top(true) {
          log::warn!("always-on-top unavailable on this platform, widget will be a normal window: {err}");
        }
      }

      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
