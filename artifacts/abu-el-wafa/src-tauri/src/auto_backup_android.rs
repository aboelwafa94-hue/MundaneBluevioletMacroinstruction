//! Android: write the automatic backup file into a folder the user picked once.
//! The folder access is kept with a persisted URI permission, so it survives app restarts.
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::Serialize;
use tauri::{
  ipc::{InvokeBody, Request},
  AppHandle,
};
use tauri_plugin_android_fs::{AndroidFsExt, Entry, FsUri};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AutoBackupFolder {
  uri: String,
  document_top_tree_uri: Option<String>,
  name: String,
}

#[tauri::command]
pub async fn auto_backup_pick_folder(app: AppHandle) -> Result<Option<AutoBackupFolder>, String> {
  let api = app.android_fs_async();
  let selected = api
    .picker()
    .pick_dir(None, false)
    .await
    .map_err(|_| "تعذر فتح اختيار المجلد في Android.".to_string())?;
  let Some(uri) = selected else {
    return Ok(None);
  };
  api
    .picker()
    .persist_uri_permission(&uri)
    .await
    .map_err(|_| "لم يتمكن النظام من حفظ إذن الوصول للمجلد.".to_string())?;
  let name = api.get_name_or_last_path_segment(&uri).await;
  Ok(Some(AutoBackupFolder {
    uri: uri.uri,
    document_top_tree_uri: uri.document_top_tree_uri,
    name,
  }))
}

fn header_text(request: &Request<'_>, name: &str) -> Result<String, String> {
  let value = request
    .headers()
    .get(name)
    .and_then(|value| value.to_str().ok())
    .ok_or_else(|| "طلب النسخ التلقائي ناقص.".to_string())?;
  Ok(value.to_owned())
}

fn decode_header(value: &str) -> Result<String, String> {
  let bytes = STANDARD
    .decode(value)
    .map_err(|_| "عنوان المجلد غير صالح.".to_string())?;
  String::from_utf8(bytes).map_err(|_| "عنوان المجلد غير صالح.".to_string())
}

fn valid_backup_name(name: &str) -> bool {
  matches!(
    name,
    "abu-el-wafa-auto-backup-1.json" | "abu-el-wafa-auto-backup-2.json" | "abu-el-wafa-auto-backup-3.json"
  )
}

/// Body is the raw backup bytes. Headers: x-folder-uri and x-folder-top (base64), x-file-name.
#[tauri::command]
pub async fn auto_backup_write(app: AppHandle, request: Request<'_>) -> Result<(), String> {
  let file_name = header_text(&request, "x-file-name")?;
  if !valid_backup_name(&file_name) {
    return Err("اسم ملف النسخة غير صالح.".into());
  }
  let uri = decode_header(&header_text(&request, "x-folder-uri")?)?;
  let top = decode_header(&header_text(&request, "x-folder-top")?)?;
  let InvokeBody::Raw(bytes) = request.body() else {
    return Err("محتوى النسخة غير صالح.".into());
  };
  let bytes = bytes.clone();
  let root = FsUri {
    uri,
    document_top_tree_uri: if top.is_empty() { None } else { Some(top) },
  };
  let api = app.android_fs_async();
  let entries = api
    .read_dir(&root)
    .await
    .map_err(|_| "تعذر الوصول للمجلد. اختر المجلد مرة أخرى.".to_string())?;
  let existing = entries.into_iter().find_map(|entry| match entry {
    Entry::File { uri, name, .. } if name == file_name => Some(uri),
    _ => None,
  });
  let temporary_name = format!(".{file_name}.{}.part", uuid::Uuid::new_v4());
  let temporary = api
    .create_new_file(&root, &temporary_name, None)
    .await
    .map_err(|_| "تعذر إنشاء ملف النسخة في المجلد.".to_string())?;
  let file = match api.open_file_writable(&temporary).await {
    Ok(file) => file,
    Err(_) => {
      let _ = api.remove_file(&temporary).await;
      return Err("تعذر فتح ملف النسخة للكتابة.".into());
    }
  };
  let written = tokio::task::spawn_blocking(move || {
    use std::io::Write;
    let mut file = file;
    file.write_all(&bytes)?;
    file.flush()?;
    file.sync_all()
  })
  .await;
  if !matches!(written, Ok(Ok(()))) {
    let _ = api.remove_file(&temporary).await;
    return Err("تعذرت كتابة النسخة في المجلد.".into());
  }
  // The previous copy is removed only after the new one is fully written.
  if let Some(old) = existing {
    let _ = api.remove_file(&old).await;
  }
  if api.rename(&temporary, &file_name).await.is_err() {
    let _ = api.remove_file(&temporary).await;
    return Err("تعذر تثبيت ملف النسخة في المجلد.".into());
  }
  Ok(())
}
