#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AndroidMemoryStatus {
  available_bytes: u64,
  total_bytes: u64,
}

fn memory_value_bytes(contents: &str, field: &str) -> Result<u64, String> {
  let value_kib = contents
    .lines()
    .find_map(|line| {
      let (name, value) = line.split_once(':')?;
      (name.trim() == field).then(|| value.split_whitespace().next()?.parse::<u64>().ok())?
    })
    .ok_or_else(|| format!("Android did not report {field} in /proc/meminfo."))?;
  value_kib
    .checked_mul(1024)
    .ok_or_else(|| format!("Android reported an invalid {field} value."))
}

fn parse_memory_status(contents: &str) -> Result<AndroidMemoryStatus, String> {
  let available_bytes = memory_value_bytes(contents, "MemAvailable")?;
  let total_bytes = memory_value_bytes(contents, "MemTotal")?;
  if total_bytes == 0 || available_bytes > total_bytes {
    return Err("Android reported an invalid available-memory range.".into());
  }
  Ok(AndroidMemoryStatus { available_bytes, total_bytes })
}

#[cfg(target_os = "android")]
#[tauri::command]
pub async fn android_get_memory_info() -> Result<AndroidMemoryStatus, String> {
  let contents = tokio::fs::read_to_string("/proc/meminfo")
    .await
    .map_err(|error| format!("Could not read Android memory status: {error}"))?;
  parse_memory_status(&contents)
}

#[cfg(test)]
mod tests {
  use super::{memory_value_bytes, parse_memory_status};

  #[test]
  fn parses_available_and_total_memory_in_bytes() {
    let status = parse_memory_status(
      "MemTotal:       12582912 kB\nMemFree:        1000000 kB\nMemAvailable:   6291456 kB\n",
    )
    .expect("valid /proc/meminfo should parse");
    assert_eq!(status.available_bytes, 6_442_450_944);
    assert_eq!(status.total_bytes, 12_884_901_888);
  }

  #[test]
  fn rejects_missing_or_overflowing_memory_values() {
    assert!(memory_value_bytes("MemFree: 2 kB\n", "MemAvailable").is_err());
    assert!(memory_value_bytes("MemTotal: 18446744073709551615 kB\n", "MemTotal").is_err());
    assert!(parse_memory_status("MemAvailable: 10 kB\nMemTotal: 9 kB\n").is_err());
  }
}
