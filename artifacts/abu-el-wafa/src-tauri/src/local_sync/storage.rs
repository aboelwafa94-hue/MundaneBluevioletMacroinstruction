use std::{
  fs::{self, File, OpenOptions},
  io::Read,
  path::{Path, PathBuf},
  time::UNIX_EPOCH,
};

use sha2::{Digest, Sha256};
use tauri::AppHandle;

use super::models::{RemoteEntry, ShareLocation, ShareRoot};

pub fn relative_segments(relative_path: &str) -> Result<Vec<String>, String> {
  if relative_path.is_empty() || relative_path == "/" {
    return Ok(Vec::new());
  }
  if relative_path.contains('\\') || relative_path.contains('\0') {
    return Err("المسار يحتوي على فاصل غير مسموح.".into());
  }

  let trimmed = relative_path.trim_start_matches('/');
  let mut segments = Vec::new();
  for segment in trimmed.split('/') {
    if segment.is_empty() {
      continue;
    }
    if segment == "." || segment == ".." || segment.contains(':') {
      return Err("المسار خارج المجلد المشترك.".into());
    }
    if segment.chars().any(char::is_control) {
      return Err("اسم الملف يحتوي على محارف غير مسموح بها.".into());
    }
    segments.push(segment.to_owned());
  }
  Ok(segments)
}

fn canonical_root(path: &Path) -> Result<PathBuf, String> {
  let root = fs::canonicalize(path).map_err(|_| "تعذر فتح المجلد المشترك.".to_string())?;
  if !root.is_dir() {
    return Err("المجلد المشترك لم يعد مجلداً صالحاً.".into());
  }
  Ok(root)
}

fn ensure_inside(root: &Path, candidate: &Path) -> Result<PathBuf, String> {
  let canonical = fs::canonicalize(candidate).map_err(|_| "العنصر المطلوب غير موجود.".to_string())?;
  if !canonical.starts_with(root) {
    return Err("العنصر خارج المجلد الذي اختير للمشاركة.".into());
  }
  Ok(canonical)
}

pub fn resolve_existing_native_path(root: &Path, relative_path: &str) -> Result<PathBuf, String> {
  let root = canonical_root(root)?;
  let mut candidate = root.clone();
  for segment in relative_segments(relative_path)? {
    candidate.push(segment);
    let metadata = fs::symlink_metadata(&candidate).map_err(|_| "العنصر المطلوب غير موجود.".to_string())?;
    if metadata.file_type().is_symlink() {
      return Err("لا تتم مشاركة الروابط الرمزية.".into());
    }
  }
  ensure_inside(&root, &candidate)
}

pub fn list_native_directory(
  share: &ShareRoot,
  relative_path: &str,
) -> Result<Vec<RemoteEntry>, String> {
  let ShareLocation::Filesystem { path } = &share.location else {
    return Err("نوع المجلد المشترك غير متاح على هذا الجهاز.".into());
  };
  let root = canonical_root(Path::new(path))?;
  let directory = resolve_existing_native_path(&root, relative_path)?;
  if !directory.is_dir() {
    return Err("المسار المطلوب ليس مجلداً.".into());
  }

  let base_segments = relative_segments(relative_path)?;
  let mut entries = Vec::new();
  for entry in fs::read_dir(directory).map_err(|_| "تعذر قراءة محتويات المجلد.".to_string())? {
    let entry = entry.map_err(|_| "تعذر قراءة أحد عناصر المجلد.".to_string())?;
    let file_type = entry.file_type().map_err(|_| "تعذر فحص أحد عناصر المجلد.".to_string())?;
    if file_type.is_symlink() {
      continue;
    }
    let name = entry.file_name().to_string_lossy().into_owned();
    if name.is_empty() || name == "." || name == ".." {
      continue;
    }
    let mut parts = base_segments.clone();
    parts.push(name.clone());
    let relative = parts.join("/");
    let metadata = entry.metadata().map_err(|_| "تعذر قراءة بيانات أحد العناصر.".to_string())?;
    entries.push(RemoteEntry {
      id: relative.clone(),
      name,
      kind: if file_type.is_dir() { "folder" } else { "file" }.to_owned(),
      relative_path: relative,
      size: if file_type.is_file() { Some(metadata.len()) } else { None },
      modified_at_ms: metadata.modified().ok().and_then(system_time_ms),
    });
  }
  entries.sort_by(|a, b| {
    let a_folder = a.kind == "folder";
    let b_folder = b.kind == "folder";
    b_folder.cmp(&a_folder).then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
  });
  Ok(entries)
}

pub async fn list_share_directory(
  app: &AppHandle,
  share: &ShareRoot,
  relative_path: &str,
) -> Result<Vec<RemoteEntry>, String> {
  #[cfg(not(target_os = "android"))]
  let _ = app;
  match &share.location {
    ShareLocation::Filesystem { .. } => list_native_directory(share, relative_path),
    #[cfg(target_os = "android")]
    ShareLocation::AndroidTree { uri, document_top_tree_uri } => {
      use tauri_plugin_android_fs::{AndroidFsExt, Entry, FsUri};

      let segments = relative_segments(relative_path)?;
      let api = app.android_fs_async();
      let mut directory = FsUri {
        uri: uri.clone(),
        document_top_tree_uri: document_top_tree_uri.clone(),
      };
      for segment in &segments {
        let entries = api.read_dir(&directory).await.map_err(|_| "تعذر قراءة المجلد المسموح به.".to_string())?;
        directory = entries
          .into_iter()
          .find_map(|entry| match entry {
            Entry::Dir { uri, name, .. } if name == *segment => Some(uri),
            _ => None,
          })
          .ok_or_else(|| "المجلد المطلوب غير موجود ضمن المشاركة.".to_string())?;
      }
      let entries = api.read_dir(&directory).await.map_err(|_| "تعذر قراءة محتويات المجلد.".to_string())?;
      let base = segments.join("/");
      let mut output = Vec::new();
      for entry in entries {
        let (name, kind) = match entry {
          Entry::File { name, .. } => (name, "file"),
          Entry::Dir { name, .. } => (name, "folder"),
        };
        if name.is_empty() || name == "." || name == ".." || name.contains('/') || name.contains('\\') {
          continue;
        }
        let relative = if base.is_empty() { name.clone() } else { format!("{base}/{name}") };
        output.push(RemoteEntry {
          id: relative.clone(),
          name,
          kind: kind.to_owned(),
          relative_path: relative,
          size: None,
          modified_at_ms: None,
        });
      }
      output.sort_by(|a, b| {
        let a_folder = a.kind == "folder";
        let b_folder = b.kind == "folder";
        b_folder.cmp(&a_folder).then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
      });
      Ok(output)
    }
    #[cfg(not(target_os = "android"))]
    ShareLocation::AndroidTree { .. } => Err("مجلد SAF متاح على Android فقط.".into()),
  }
}

pub async fn list_share_manifest(
  app: &AppHandle,
  share: &ShareRoot,
) -> Result<Vec<RemoteEntry>, String> {
  const MAX_MANIFEST_ENTRIES: usize = 20_000;
  let mut pending = vec![String::new()];
  let mut manifest = Vec::new();
  while let Some(path) = pending.pop() {
    let entries = list_share_directory(app, share, &path).await?;
    for entry in entries {
      if entry.kind == "folder" {
        pending.push(entry.relative_path.clone());
      }
      manifest.push(entry);
      if manifest.len() > MAX_MANIFEST_ENTRIES {
        return Err("المجلد يحتوي على عناصر أكثر من الحد الآمن لمعاينة المزامنة.".into());
      }
    }
  }
  manifest.sort_by(|a, b| a.relative_path.to_lowercase().cmp(&b.relative_path.to_lowercase()));
  Ok(manifest)
}

pub fn open_native_file(share: &ShareRoot, relative_path: &str) -> Result<File, String> {
  let ShareLocation::Filesystem { path } = &share.location else {
    return Err("نوع المجلد المشترك غير متاح على هذا الجهاز.".into());
  };
  let root = canonical_root(Path::new(path))?;
  let target = resolve_existing_native_path(&root, relative_path)?;
  if !target.is_file() {
    return Err("العنصر المطلوب ليس ملفاً.".into());
  }
  File::open(target).map_err(|_| "تعذر فتح الملف للقراءة.".into())
}

pub async fn open_share_file(
  app: &AppHandle,
  share: &ShareRoot,
  relative_path: &str,
) -> Result<File, String> {
  #[cfg(not(target_os = "android"))]
  let _ = app;
  match &share.location {
    ShareLocation::Filesystem { .. } => open_native_file(share, relative_path),
    #[cfg(target_os = "android")]
    ShareLocation::AndroidTree { uri, document_top_tree_uri } => {
      use tauri_plugin_android_fs::{AndroidFsExt, Entry, FsUri};

      let segments = relative_segments(relative_path)?;
      let (filename, parents) = segments
        .split_last()
        .ok_or_else(|| "اختر ملفاً داخل المجلد المشترك.".to_string())?;
      let api = app.android_fs_async();
      let mut directory = FsUri {
        uri: uri.clone(),
        document_top_tree_uri: document_top_tree_uri.clone(),
      };
      for segment in parents {
        let entries = api.read_dir(&directory).await.map_err(|_| "تعذر قراءة المجلد المسموح به.".to_string())?;
        directory = entries
          .into_iter()
          .find_map(|entry| match entry {
            Entry::Dir { uri, name, .. } if name == *segment => Some(uri),
            _ => None,
          })
          .ok_or_else(|| "الملف المطلوب غير موجود ضمن المشاركة.".to_string())?;
      }
      let entries = api.read_dir(&directory).await.map_err(|_| "تعذر قراءة المجلد المسموح به.".to_string())?;
      let file_uri = entries
        .into_iter()
        .find_map(|entry| match entry {
          Entry::File { uri, name, .. } if name == *filename => Some(uri),
          _ => None,
        })
        .ok_or_else(|| "الملف المطلوب غير موجود ضمن المشاركة.".to_string())?;
      api.open_file_readable(&file_uri)
        .await
        .map_err(|_| "تعذر فتح الملف للقراءة.".to_string())
    }
    #[cfg(not(target_os = "android"))]
    ShareLocation::AndroidTree { .. } => Err("مجلد SAF متاح على Android فقط.".into()),
  }
}

pub struct NativeUpload {
  pub temporary_path: PathBuf,
  pub destination_path: PathBuf,
  pub expected_length: u64,
  pub expected_sha256: String,
  pub overwrite: bool,
}

#[cfg(target_os = "android")]
pub struct AndroidUpload {
  temporary_uri: tauri_plugin_android_fs::FsUri,
  parent_uri: tauri_plugin_android_fs::FsUri,
  final_name: String,
  backup_uri: Option<tauri_plugin_android_fs::FsUri>,
}

#[cfg(target_os = "android")]
pub async fn begin_android_upload(
  app: &AppHandle,
  destination: &ShareRoot,
  filename: &str,
  overwrite: bool,
) -> Result<(AndroidUpload, File), String> {
  use tauri_plugin_android_fs::{AndroidFsExt, Entry, FsUri};

  let segments = relative_segments(filename)?;
  let (final_name, parent_segments) = segments
    .split_last()
    .ok_or_else(|| "اسم الملف المطلوب غير صالح لمجلد الوجهة.".to_string())?;
  let final_name = final_name.clone();
  let ShareLocation::AndroidTree { uri, document_top_tree_uri } = &destination.location else {
    return Err("وجهة Android غير متاحة.".into());
  };
  let api = app.android_fs_async();
  let root = FsUri {
    uri: uri.clone(),
    document_top_tree_uri: document_top_tree_uri.clone(),
  };
  let parent_path = parent_segments.join("/");
  let parent = if parent_path.is_empty() {
    root
  } else {
    api.create_dir_all(&root, &parent_path)
      .await
      .map_err(|_| "تعذر تجهيز المجلد الفرعي في وجهة Android.".to_string())?
  };
  let entries = api.read_dir(&parent).await.map_err(|_| "تعذر قراءة مجلد الوجهة على Android.".to_string())?;
  let existing = entries.into_iter().find_map(|entry| match entry {
    Entry::File { uri, name, .. } if name == final_name => Some((uri, false)),
    Entry::Dir { uri, name, .. } if name == final_name => Some((uri, true)),
    _ => None,
  });
  if existing.as_ref().is_some_and(|(_, is_directory)| *is_directory) {
    return Err("يوجد مجلد بالاسم نفسه في وجهة Android.".into());
  }
  if existing.is_some() && !overwrite {
    return Err("يوجد ملف بهذا الاسم؛ يلزم اختيار استبداله صراحةً.".into());
  }

  let backup_uri = if let Some((existing_uri, _)) = existing {
    let backup_name = format!(".{final_name}.{}.backup", uuid::Uuid::new_v4());
    Some(
      api.rename(&existing_uri, &backup_name)
        .await
        .map_err(|_| "تعذر حفظ النسخة الموجودة قبل الاستبدال.".to_string())?,
    )
  } else {
    None
  };
  let temporary_name = format!(".{final_name}.{}.part", uuid::Uuid::new_v4());
  let temporary_uri = match api.create_new_file(&parent, &temporary_name, None).await {
    Ok(uri) => uri,
    Err(_) => {
      if let Some(backup) = &backup_uri {
        let _ = api.rename(backup, &final_name).await;
      }
      return Err("تعذر إنشاء ملف نقل مؤقت في وجهة Android.".into());
    }
  };
  let file = match api.open_file_writable(&temporary_uri).await {
    Ok(file) => file,
    Err(_) => {
      let _ = api.remove_file(&temporary_uri).await;
      if let Some(backup) = &backup_uri {
        let _ = api.rename(backup, &final_name).await;
      }
      return Err("تعذر فتح الملف المؤقت للكتابة في Android.".into());
    }
  };
  Ok((
    AndroidUpload {
      temporary_uri,
      parent_uri: parent.clone(),
      final_name,
      backup_uri,
    },
    file,
  ))
}

#[cfg(target_os = "android")]
pub async fn finish_android_upload(
  app: &AppHandle,
  upload: AndroidUpload,
) -> Result<(), String> {
  use tauri_plugin_android_fs::AndroidFsExt;
  let api = app.android_fs_async();
  let entries = match api.read_dir(&upload.parent_uri).await {
    Ok(entries) => entries,
    Err(_) => {
      cancel_android_upload(app, upload).await;
      return Err("تعذر إعادة فحص مجلد الوجهة قبل تثبيت الملف.".into());
    }
  };
  let final_name_exists = entries.into_iter().any(|entry| match entry {
    tauri_plugin_android_fs::Entry::File { name, .. }
    | tauri_plugin_android_fs::Entry::Dir { name, .. } => name == upload.final_name,
  });
  if final_name_exists {
    cancel_android_upload(app, upload).await;
    return Err("ظهر عنصر آخر بالاسم نفسه أثناء النقل؛ لم يتم استبداله.".into());
  }
  let final_uri = match api.rename(&upload.temporary_uri, &upload.final_name).await {
    Ok(uri) => uri,
    Err(_) => {
      if let Some(backup) = &upload.backup_uri {
        let _ = api.rename(backup, &upload.final_name).await;
      }
      return Err("تعذر تثبيت الملف بعد اكتمال التحقق.".into());
    }
  };
  let actual_name = match api.get_name_or_last_path_segment(&final_uri).await {
    Ok(name) => name,
    Err(_) => {
      let _ = api.remove_file(&final_uri).await;
      if let Some(backup) = &upload.backup_uri {
        let _ = api.rename(backup, &upload.final_name).await;
      }
      return Err("تعذر تأكيد اسم الملف بعد تثبيته.".into());
    }
  };
  if actual_name != upload.final_name {
    let _ = api.remove_file(&final_uri).await;
    if let Some(backup) = &upload.backup_uri {
      let _ = api.rename(backup, &upload.final_name).await;
    }
    return Err("اختار مزود الملفات اسماً مختلفاً؛ لم يتم اعتماد الملف.".into());
  }
  if let Some(backup) = &upload.backup_uri {
    api.remove_file(backup)
      .await
      .map_err(|_| "تم تثبيت الملف، لكن تعذر حذف النسخة المؤقتة السابقة.".to_string())?;
  }
  Ok(())
}

#[cfg(target_os = "android")]
pub async fn cancel_android_upload(app: &AppHandle, upload: AndroidUpload) {
  use tauri_plugin_android_fs::AndroidFsExt;
  let api = app.android_fs_async();
  let _ = api.remove_file(&upload.temporary_uri).await;
  if let Some(backup) = &upload.backup_uri {
    let _ = api.rename(backup, &upload.final_name).await;
  }
}

pub fn begin_native_upload(
  share: &ShareRoot,
  relative_path: &str,
  expected_length: u64,
  expected_sha256: &str,
  overwrite: bool,
) -> Result<(NativeUpload, File), String> {
  let ShareLocation::Filesystem { path } = &share.location else {
    return Err("نوع المجلد المشترك غير متاح على هذا الجهاز.".into());
  };
  let root = canonical_root(Path::new(path))?;
  let segments = relative_segments(relative_path)?;
  let (filename, parent_segments) = segments
    .split_last()
    .ok_or_else(|| "اختر اسماً للملف داخل المجلد المشترك.".to_string())?;
  let mut parent = root.clone();
  for segment in parent_segments {
    parent.push(segment);
    match fs::symlink_metadata(&parent) {
      Ok(metadata) => {
        if metadata.file_type().is_symlink() || !metadata.is_dir() {
          return Err("مجلد الوجهة يحتوي على مسار غير آمن.".into());
        }
      }
      Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
        fs::create_dir(&parent).map_err(|_| "تعذر إنشاء مجلد فرعي في الوجهة.".to_string())?;
      }
      Err(_) => return Err("تعذر فحص مجلد الوجهة.".into()),
    }
    parent = ensure_inside(&root, &parent)?;
  }
  let destination_path = parent.join(filename);
  if let Ok(metadata) = fs::symlink_metadata(&destination_path) {
    if metadata.file_type().is_symlink() || !metadata.is_file() {
      return Err("الوجهة ليست ملفاً عادياً.".into());
    }
    if !overwrite {
      return Err("يوجد ملف بهذا الاسم؛ يلزم اختيار استبداله صراحةً.".into());
    }
  }
  let temporary_path = parent.join(format!(".{filename}.{}.part", uuid::Uuid::new_v4()));
  let file = OpenOptions::new()
    .write(true)
    .create_new(true)
    .open(&temporary_path)
    .map_err(|_| "تعذر إنشاء ملف النقل المؤقت.".to_string())?;

  Ok((
    NativeUpload {
      temporary_path,
      destination_path,
      expected_length,
      expected_sha256: expected_sha256.to_ascii_lowercase(),
      overwrite,
    },
    file,
  ))
}

pub fn finish_native_upload(upload: NativeUpload) -> Result<(), String> {
  let temporary_path = upload.temporary_path.clone();
  let result = finish_native_upload_inner(upload);
  if result.is_err() {
    let _ = fs::remove_file(temporary_path);
  }
  result
}

fn finish_native_upload_inner(upload: NativeUpload) -> Result<(), String> {
  let mut input = File::open(&upload.temporary_path)
    .map_err(|_| "تعذر فحص ملف النقل المؤقت.".to_string())?;
  let metadata = input.metadata().map_err(|_| "تعذر فحص حجم الملف المنقول.".to_string())?;
  if metadata.len() != upload.expected_length {
    let _ = fs::remove_file(&upload.temporary_path);
    return Err("حجم الملف المنقول لا يطابق الحجم المتوقع.".into());
  }
  let mut hasher = Sha256::new();
  let mut buffer = [0_u8; 64 * 1024];
  loop {
    let read = input.read(&mut buffer).map_err(|_| "تعذر التحقق من الملف المنقول.".to_string())?;
    if read == 0 {
      break;
    }
    hasher.update(&buffer[..read]);
  }
  let actual = to_hex(&hasher.finalize());
  if actual != upload.expected_sha256 {
    let _ = fs::remove_file(&upload.temporary_path);
    return Err("فشل التحقق من سلامة الملف المنقول.".into());
  }

  let backup_path = upload.destination_path.with_file_name(format!(
    ".{}.{}.backup",
    upload.destination_path.file_name().unwrap_or_default().to_string_lossy(),
    uuid::Uuid::new_v4()
  ));
  let had_existing = upload.destination_path.exists();
  if had_existing && !upload.overwrite {
    return Err("ظهر ملف آخر بالاسم نفسه أثناء النقل؛ لم يتم استبداله.".into());
  }
  if had_existing {
    fs::rename(&upload.destination_path, &backup_path)
      .map_err(|_| "تعذر حفظ النسخة الموجودة قبل الاستبدال.".to_string())?;
  }
  let commit = if had_existing {
    fs::rename(&upload.temporary_path, &upload.destination_path)
  } else {
    fs::hard_link(&upload.temporary_path, &upload.destination_path).map(|_| {
      let _ = fs::remove_file(&upload.temporary_path);
    })
  };
  if let Err(error) = commit {
    if had_existing {
      let _ = fs::rename(&backup_path, &upload.destination_path);
    }
    let _ = fs::remove_file(&upload.temporary_path);
    if error.kind() == std::io::ErrorKind::AlreadyExists {
      return Err("ظهر ملف آخر بالاسم نفسه أثناء النقل؛ لم يتم استبداله.".into());
    }
    return Err(format!("تعذر تثبيت الملف المنقول: {error}"));
  }
  if had_existing {
    fs::remove_file(&backup_path)
      .map_err(|_| "تم حفظ الملف الجديد، لكن تعذر تنظيف النسخة المؤقتة القديمة.".to_string())?;
  }
  Ok(())
}

pub fn hash_file(file: &mut File) -> Result<String, String> {
  let mut hasher = Sha256::new();
  let mut buffer = [0_u8; 64 * 1024];
  loop {
    let read = file.read(&mut buffer).map_err(|_| "تعذر قراءة الملف للتحقق منه.".to_string())?;
    if read == 0 {
      break;
    }
    hasher.update(&buffer[..read]);
  }
  Ok(to_hex(&hasher.finalize()))
}

pub fn sha256_hex(bytes: &[u8]) -> String {
  to_hex(&Sha256::digest(bytes))
}

pub fn to_hex(bytes: &[u8]) -> String {
  const HEX: &[u8; 16] = b"0123456789abcdef";
  let mut output = String::with_capacity(bytes.len() * 2);
  for byte in bytes {
    output.push(HEX[(byte >> 4) as usize] as char);
    output.push(HEX[(byte & 0x0f) as usize] as char);
  }
  output
}

fn system_time_ms(time: std::time::SystemTime) -> Option<u64> {
  time.duration_since(UNIX_EPOCH).ok().map(|duration| duration.as_millis() as u64)
}

#[cfg(test)]
mod tests {
  use std::fs;

  use super::{begin_native_upload, finish_native_upload, relative_segments};
  use crate::local_sync::models::{ShareLocation, ShareRoot};

  #[test]
  fn accepts_nested_relative_paths() {
    assert_eq!(
      relative_segments("مجلد/الدرس الأول.pdf").unwrap(),
      vec!["مجلد".to_owned(), "الدرس الأول.pdf".to_owned()]
    );
  }

  #[test]
  fn rejects_parent_traversal_and_windows_drive_paths() {
    assert!(relative_segments("../outside.pdf").is_err());
    assert!(relative_segments("folder/../../outside.pdf").is_err());
    assert!(relative_segments("C:/outside.pdf").is_err());
    assert!(relative_segments("folder\\outside.pdf").is_err());
  }

  #[test]
  fn accepts_root_as_empty_segments() {
    assert!(relative_segments("").unwrap().is_empty());
    assert!(relative_segments("/").unwrap().is_empty());
  }

  #[test]
  fn refuses_to_replace_a_file_created_during_transfer() {
    let root = std::env::temp_dir().join(format!("aew-local-sync-{}", uuid::Uuid::new_v4()));
    fs::create_dir_all(&root).unwrap();
    let share = ShareRoot {
      id: "test-share".into(),
      name: "test".into(),
      path_label: root.display().to_string(),
      location: ShareLocation::Filesystem {
        path: root.display().to_string(),
      },
    };

    let (upload, temporary) = begin_native_upload(
      &share,
      "document.txt",
      0,
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      false,
    )
    .unwrap();
    drop(temporary);

    let destination = root.join("document.txt");
    fs::write(&destination, b"keep this file").unwrap();
    assert!(finish_native_upload(upload).is_err());
    assert_eq!(fs::read(&destination).unwrap(), b"keep this file");

    let _ = fs::remove_dir_all(root);
  }
}
