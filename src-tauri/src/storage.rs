//! Data file storage.
//!
//! Rules (see docs/SPEC.md §6):
//! - One JSON file in the app data folder, carrying a `schemaVersion`.
//! - Writes are atomic: write a temporary file, flush it, then rename it over the real one.
//! - Before the first save of each day, the current file is copied to `backups/`.
//!   Only the 7 most recent daily backups are kept.
//! - If the file cannot be read, it is never overwritten: saving is refused until the
//!   user restores a backup. Restoring moves the unreadable file aside instead of deleting it.

use serde::Serialize;
use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

/// Highest data format this build understands.
pub const SCHEMA_VERSION: u64 = 2;
pub const DATA_FILE: &str = "nook-data.json";
const BACKUP_DIR: &str = "backups";
const BACKUP_PREFIX: &str = "nook-data-";
const KEEP_BACKUPS: usize = 7;

#[derive(Serialize, Debug, PartialEq)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum LoadResult {
    /// `data` is `None` on first run, when no file exists yet.
    #[serde(rename_all = "camelCase")]
    Ok { data: Option<String> },
    /// The file exists but cannot be used. It has not been touched.
    #[serde(rename_all = "camelCase")]
    Unreadable {
        reason: String,
        path: String,
        backups: Vec<String>,
    },
}

pub struct Storage {
    dir: PathBuf,
    /// True after a failed load: saving would destroy the user's data.
    blocked: bool,
}

impl Storage {
    pub fn new(dir: PathBuf) -> Self {
        // Blocked until a successful load, so nothing can be written blindly.
        Storage { dir, blocked: true }
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    pub fn data_path(&self) -> PathBuf {
        self.dir.join(DATA_FILE)
    }

    fn backup_dir(&self) -> PathBuf {
        self.dir.join(BACKUP_DIR)
    }

    pub fn load(&mut self) -> LoadResult {
        let path = self.data_path();
        match fs::read_to_string(&path) {
            Err(e) if e.kind() == io::ErrorKind::NotFound => {
                self.blocked = false;
                LoadResult::Ok { data: None }
            }
            Err(e) => self.unreadable(format!("The file could not be opened: {e}")),
            Ok(text) => match validate(&text) {
                Ok(()) => {
                    self.blocked = false;
                    LoadResult::Ok { data: Some(text) }
                }
                Err(reason) => self.unreadable(reason),
            },
        }
    }

    fn unreadable(&mut self, reason: String) -> LoadResult {
        self.blocked = true;
        LoadResult::Unreadable {
            reason,
            path: self.data_path().display().to_string(),
            backups: self.list_backups(),
        }
    }

    /// Saves `json` atomically. `today` is the user's local date (YYYY-MM-DD),
    /// used to name the daily backup.
    pub fn save(&mut self, json: &str, today: &str) -> Result<(), String> {
        if self.blocked {
            return Err("Saving is paused because the data file could not be read.".into());
        }
        validate(json)?;
        if !is_iso_date(today) {
            return Err(format!("Invalid date: {today}"));
        }
        fs::create_dir_all(&self.dir).map_err(|e| format!("Could not create data folder: {e}"))?;
        // A failed backup must not stop the user's save; it is reported on stderr only.
        if let Err(e) = self.daily_backup(today) {
            eprintln!("nook: daily backup failed: {e}");
        }
        atomic_write(&self.data_path(), json).map_err(|e| format!("Could not save: {e}"))
    }

    fn daily_backup(&self, today: &str) -> io::Result<()> {
        let src = self.data_path();
        if !src.exists() {
            return Ok(());
        }
        let dst = self.backup_dir().join(format!("{BACKUP_PREFIX}{today}.json"));
        if dst.exists() {
            return Ok(());
        }
        fs::create_dir_all(self.backup_dir())?;
        let content = fs::read(&src)?;
        atomic_write(&dst, &String::from_utf8_lossy(&content))?;
        self.prune_backups()
    }

    fn prune_backups(&self) -> io::Result<()> {
        let backups = self.list_backups(); // newest first
        for old in backups.iter().skip(KEEP_BACKUPS) {
            fs::remove_file(self.backup_dir().join(old))?;
        }
        Ok(())
    }

    /// Backup file names, newest first.
    pub fn list_backups(&self) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(self.backup_dir())
            .map(|rd| {
                rd.filter_map(|e| e.ok())
                    .filter_map(|e| e.file_name().into_string().ok())
                    .filter(|n| is_backup_name(n))
                    .collect()
            })
            .unwrap_or_default();
        names.sort();
        names.reverse();
        names
    }

    /// Replaces the data file with a backup. The current file, if any, is kept
    /// next to it as `nook-data.unreadable-<unix time>.json`.
    pub fn restore_backup(&mut self, name: &str) -> Result<LoadResult, String> {
        if !is_backup_name(name) || !self.list_backups().iter().any(|b| b == name) {
            return Err("That backup does not exist.".into());
        }
        let content = fs::read_to_string(self.backup_dir().join(name))
            .map_err(|e| format!("Could not read the backup: {e}"))?;
        validate(&content).map_err(|r| format!("This backup is not usable either. {r}"))?;
        let current = self.data_path();
        if current.exists() {
            let secs = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_secs())
                .unwrap_or(0);
            let aside = self.dir.join(format!("nook-data.unreadable-{secs}.json"));
            fs::rename(&current, &aside)
                .map_err(|e| format!("Could not move the unreadable file aside: {e}"))?;
        }
        atomic_write(&current, &content).map_err(|e| format!("Could not restore: {e}"))?;
        Ok(self.load())
    }
}

impl Storage {
    /// Copies the current data file into `dest_dir` as `nook-export-<today>.json`
    /// (adding -2, -3… if that name is taken). Returns the new file's path.
    pub fn export_to(&self, dest_dir: &Path, today: &str) -> Result<PathBuf, String> {
        if !is_iso_date(today) {
            return Err(format!("Invalid date: {today}"));
        }
        let content = fs::read_to_string(self.data_path())
            .map_err(|_| "There is no data to export yet.".to_string())?;
        fs::create_dir_all(dest_dir).map_err(|e| format!("Could not create {}: {e}", dest_dir.display()))?;
        let mut n = 1;
        let path = loop {
            let name = if n == 1 {
                format!("nook-export-{today}.json")
            } else {
                format!("nook-export-{today}-{n}.json")
            };
            let candidate = dest_dir.join(name);
            if !candidate.exists() {
                break candidate;
            }
            n += 1;
        };
        atomic_write(&path, &content).map_err(|e| format!("Could not export: {e}"))?;
        Ok(path)
    }
}

/// Checks that `text` is a Nook data file this build can use.
pub fn validate(text: &str) -> Result<(), String> {
    let value: serde_json::Value = serde_json::from_str(text)
        .map_err(|e| format!("The file is not valid JSON ({e})."))?;
    let obj = value
        .as_object()
        .ok_or("The file does not contain Nook data.")?;
    let version = obj
        .get("schemaVersion")
        .and_then(|v| v.as_u64())
        .ok_or("The file has no schemaVersion.")?;
    if version > SCHEMA_VERSION {
        return Err(format!(
            "The file was written by a newer version of Nook (format {version}, this version reads up to {SCHEMA_VERSION})."
        ));
    }
    if !obj.get("projects").is_some_and(|p| p.is_array()) {
        return Err("The file has no project list.".into());
    }
    Ok(())
}

fn atomic_write(path: &Path, content: &str) -> io::Result<()> {
    let mut tmp_name = path.file_name().unwrap_or_default().to_os_string();
    tmp_name.push(".tmp");
    let tmp = path.with_file_name(tmp_name);
    {
        let mut f = fs::File::create(&tmp)?;
        f.write_all(content.as_bytes())?;
        f.sync_all()?;
    }
    // On Windows, std::fs::rename replaces an existing file (MOVEFILE_REPLACE_EXISTING).
    fs::rename(&tmp, path)
}

fn is_iso_date(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() == 10
        && b[4] == b'-'
        && b[7] == b'-'
        && b.iter()
            .enumerate()
            .all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit())
}

fn is_backup_name(name: &str) -> bool {
    name.strip_prefix(BACKUP_PREFIX)
        .and_then(|rest| rest.strip_suffix(".json"))
        .is_some_and(is_iso_date)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};

    static COUNTER: AtomicU32 = AtomicU32::new(0);

    /// A fresh, empty folder for each test.
    fn temp_dir() -> PathBuf {
        let n = COUNTER.fetch_add(1, Ordering::SeqCst);
        let dir = std::env::temp_dir().join(format!("nook-test-{}-{n}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn doc(name: &str) -> String {
        format!(r#"{{"schemaVersion":1,"projects":[{{"name":"{name}"}}],"tasks":[]}}"#)
    }

    #[test]
    fn first_run_has_no_data_and_allows_saving() {
        let mut s = Storage::new(temp_dir());
        assert_eq!(s.load(), LoadResult::Ok { data: None });
        s.save(&doc("a"), "2026-01-01").unwrap();
    }

    #[test]
    fn save_then_load_round_trips() {
        let dir = temp_dir();
        let mut s = Storage::new(dir.clone());
        s.load();
        s.save(&doc("hello"), "2026-01-01").unwrap();
        let mut again = Storage::new(dir);
        assert_eq!(again.load(), LoadResult::Ok { data: Some(doc("hello")) });
    }

    #[test]
    fn saving_leaves_no_temporary_file() {
        let dir = temp_dir();
        let mut s = Storage::new(dir.clone());
        s.load();
        s.save(&doc("a"), "2026-01-01").unwrap();
        s.save(&doc("b"), "2026-01-01").unwrap();
        assert!(!dir.join("nook-data.json.tmp").exists());
        assert_eq!(fs::read_to_string(dir.join(DATA_FILE)).unwrap(), doc("b"));
    }

    #[test]
    fn cannot_save_before_loading() {
        let mut s = Storage::new(temp_dir());
        assert!(s.save(&doc("a"), "2026-01-01").is_err());
    }

    #[test]
    fn rejects_invalid_documents() {
        let mut s = Storage::new(temp_dir());
        s.load();
        assert!(s.save("not json", "2026-01-01").is_err());
        assert!(s.save("[]", "2026-01-01").is_err());
        assert!(s.save(r#"{"projects":[]}"#, "2026-01-01").is_err());
        assert!(s.save(&doc("a"), "../../etc").is_err());
    }

    #[test]
    fn corrupt_file_is_reported_and_never_overwritten() {
        let dir = temp_dir();
        fs::write(dir.join(DATA_FILE), "{ broken").unwrap();
        let mut s = Storage::new(dir.clone());
        match s.load() {
            LoadResult::Unreadable { reason, .. } => assert!(reason.contains("not valid JSON")),
            other => panic!("expected Unreadable, got {other:?}"),
        }
        assert!(s.save(&doc("new"), "2026-01-01").is_err());
        assert_eq!(fs::read_to_string(dir.join(DATA_FILE)).unwrap(), "{ broken");
    }

    #[test]
    fn formats_one_and_two_are_readable() {
        for v in [1, 2] {
            let dir = temp_dir();
            fs::write(dir.join(DATA_FILE), format!(r#"{{"schemaVersion":{v},"projects":[]}}"#)).unwrap();
            let mut s = Storage::new(dir);
            assert!(matches!(s.load(), LoadResult::Ok { .. }), "format {v}");
        }
    }

    #[test]
    fn newer_schema_is_unreadable() {
        let dir = temp_dir();
        fs::write(dir.join(DATA_FILE), r#"{"schemaVersion":99,"projects":[]}"#).unwrap();
        let mut s = Storage::new(dir);
        assert!(matches!(s.load(), LoadResult::Unreadable { .. }));
    }

    #[test]
    fn one_backup_per_day_and_only_seven_kept() {
        let dir = temp_dir();
        let mut s = Storage::new(dir.clone());
        s.load();
        // First save: nothing to back up yet.
        s.save(&doc("day0"), "2026-01-01").unwrap();
        assert!(s.list_backups().is_empty());
        // The backup holds the file as it was before the first save of the day.
        s.save(&doc("day1-a"), "2026-01-02").unwrap();
        s.save(&doc("day1-b"), "2026-01-02").unwrap();
        assert_eq!(s.list_backups(), vec!["nook-data-2026-01-02.json"]);
        let backup = fs::read_to_string(dir.join("backups/nook-data-2026-01-02.json")).unwrap();
        assert_eq!(backup, doc("day0"));

        for day in 3..=12 {
            s.save(&doc("x"), &format!("2026-01-{day:02}")).unwrap();
        }
        let backups = s.list_backups();
        assert_eq!(backups.len(), 7);
        assert_eq!(backups[0], "nook-data-2026-01-12.json");
        assert_eq!(backups[6], "nook-data-2026-01-06.json");
    }

    #[test]
    fn restoring_a_backup_keeps_the_broken_file() {
        let dir = temp_dir();
        let mut s = Storage::new(dir.clone());
        s.load();
        s.save(&doc("good"), "2026-01-01").unwrap();
        s.save(&doc("good2"), "2026-01-02").unwrap();
        fs::write(dir.join(DATA_FILE), "garbage").unwrap();

        let mut s = Storage::new(dir.clone());
        let backups = match s.load() {
            LoadResult::Unreadable { backups, .. } => backups,
            other => panic!("expected Unreadable, got {other:?}"),
        };
        assert_eq!(backups, vec!["nook-data-2026-01-02.json"]);

        let result = s.restore_backup(&backups[0]).unwrap();
        assert_eq!(result, LoadResult::Ok { data: Some(doc("good")) });
        let aside: Vec<_> = fs::read_dir(&dir)
            .unwrap()
            .filter_map(|e| e.ok())
            .map(|e| e.file_name().into_string().unwrap())
            .filter(|n| n.starts_with("nook-data.unreadable-"))
            .collect();
        assert_eq!(aside.len(), 1);
        assert_eq!(fs::read_to_string(dir.join(&aside[0])).unwrap(), "garbage");
        // Saving works again after a restore.
        s.save(&doc("after"), "2026-01-03").unwrap();
    }

    #[test]
    fn export_copies_the_data_without_overwriting_earlier_exports() {
        let dir = temp_dir();
        let dest = dir.join("Downloads");
        let mut s = Storage::new(dir.clone());
        s.load();
        assert!(s.export_to(&dest, "2026-01-01").is_err(), "nothing saved yet");
        s.save(&doc("a"), "2026-01-01").unwrap();
        let first = s.export_to(&dest, "2026-01-01").unwrap();
        let second = s.export_to(&dest, "2026-01-01").unwrap();
        assert!(first.ends_with("nook-export-2026-01-01.json"));
        assert!(second.ends_with("nook-export-2026-01-01-2.json"));
        assert_eq!(fs::read_to_string(&second).unwrap(), doc("a"));
        assert!(s.export_to(&dest, "../x").is_err());
    }

    #[test]
    fn restore_rejects_unknown_names() {
        let mut s = Storage::new(temp_dir());
        s.load();
        assert!(s.restore_backup("../nook-data.json").is_err());
        assert!(s.restore_backup("nook-data-2026-01-01.json").is_err());
    }
}
