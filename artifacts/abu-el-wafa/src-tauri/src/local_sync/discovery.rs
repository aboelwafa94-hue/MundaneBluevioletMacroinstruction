use std::{
  collections::HashMap,
  net::{IpAddr, SocketAddr},
  time::Duration,
};

use serde::{Deserialize, Serialize};
use tokio::{net::UdpSocket, time::timeout};
use uuid::Uuid;

use super::{
  models::DiscoveredPeer,
  state::LocalSyncRuntime,
};

const DISCOVERY_PORT: u16 = 43_873;
const TLS_PORT: u16 = 43_872;
const PROTOCOL: &str = "aew-local-sync-v1";
const SCAN_WINDOW: Duration = Duration::from_secs(3);
const MAX_PACKET_BYTES: usize = 2_048;
const MAX_PEER_ADDRESSES: usize = 8;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct DiscoveryRequest {
  protocol: &'static str,
  nonce: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DiscoveryRequestIn {
  protocol: String,
  nonce: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct DiscoveryReply {
  protocol: &'static str,
  nonce: String,
  device_id: String,
  device_name: String,
  device_type: String,
  addresses: Vec<String>,
  fingerprint: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DiscoveryReplyIn {
  protocol: String,
  nonce: String,
  device_id: String,
  device_name: String,
  device_type: String,
  addresses: Vec<String>,
  fingerprint: String,
}

pub async fn start_responder(runtime: LocalSyncRuntime) -> Result<tokio::task::JoinHandle<()>, String> {
  let socket = UdpSocket::bind(SocketAddr::from(([0, 0, 0, 0], DISCOVERY_PORT)))
    .await
    .map_err(|_| "تعذر فتح منفذ اكتشاف الأجهزة. يظل الربط عبر QR أو عنوان IP متاحاً.".to_string())?;

  Ok(tokio::spawn(async move {
    let mut buffer = [0_u8; MAX_PACKET_BYTES];
    loop {
      let Ok((length, sender)) = socket.recv_from(&mut buffer).await else {
        continue;
      };
      if !is_private_ipv4(sender.ip()) {
        continue;
      }
      let Ok(request) = serde_json::from_slice::<DiscoveryRequestIn>(&buffer[..length]) else {
        continue;
      };
      if request.protocol != PROTOCOL || request.nonce.is_empty() || request.nonce.len() > 64 {
        continue;
      }

      let host = runtime.inner.host.lock().ok().and_then(|host| {
        host.as_ref().map(|host| {
          (
            host.addresses.clone(),
            host.fingerprint.clone(),
          )
        })
      });
      let Some((addresses, fingerprint)) = host else {
        continue;
      };
      let Ok(state) = runtime.state_snapshot() else {
        continue;
      };
      let reply = DiscoveryReply {
        protocol: PROTOCOL,
        nonce: request.nonce,
        device_id: state.device_id,
        device_name: state.device_name,
        device_type: state.device_type,
          addresses: addresses
          .into_iter()
            .take(8)
          .map(|ip| format!("{ip}:{TLS_PORT}"))
          .collect(),
        fingerprint,
      };
      if let Ok(bytes) = serde_json::to_vec(&reply) {
        if bytes.len() <= MAX_PACKET_BYTES {
          let _ = socket.send_to(&bytes, sender).await;
        }
      }
    }
  }))
}

pub async fn discover_peers(runtime: &LocalSyncRuntime) -> Result<Vec<DiscoveredPeer>, String> {
  let own_id = runtime.state_snapshot()?.device_id;
  let socket = UdpSocket::bind(SocketAddr::from(([0, 0, 0, 0], 0)))
    .await
    .map_err(|_| "تعذر بدء البحث عن الأجهزة على الشبكة المحلية.".to_string())?;
  socket
    .set_broadcast(true)
    .map_err(|_| "لا تسمح الشبكة بإرسال طلب اكتشاف محلي.".to_string())?;

  let nonce = Uuid::new_v4().to_string();
  let query = serde_json::to_vec(&DiscoveryRequest {
    protocol: PROTOCOL,
    nonce: nonce.clone(),
  })
  .map_err(|_| "تعذر تجهيز طلب اكتشاف الأجهزة.".to_string())?;
  let targets = broadcast_targets();
  if targets.is_empty() {
    return Err("لم يعثر التطبيق على شبكة محلية مناسبة. يمكنك الربط يدوياً بعنوان IP.".into());
  }
  let mut sent_any = false;
  for target in targets {
    sent_any |= socket.send_to(&query, target).await.is_ok();
  }
  if !sent_any {
    return Err("لم تسمح الشبكة بإرسال طلب الاكتشاف. جرّب الربط يدوياً أو شبكة أخرى.".into());
  }

  let deadline = tokio::time::Instant::now() + SCAN_WINDOW;
  let mut peers = HashMap::new();
  let mut buffer = [0_u8; MAX_PACKET_BYTES];
  loop {
    let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
    if remaining.is_zero() {
      break;
    }
    let received = timeout(remaining, socket.recv_from(&mut buffer)).await;
    let Ok(Ok((length, sender))) = received else {
      break;
    };
    let Ok(reply) = serde_json::from_slice::<DiscoveryReplyIn>(&buffer[..length]) else {
      continue;
    };
    if let Some(mut peer) = validate_reply(reply, &nonce, &own_id) {
      prioritize_reply_address(&mut peer, sender);
      match peers.entry(peer.device_id.clone()) {
        std::collections::hash_map::Entry::Vacant(entry) => {
          entry.insert(peer);
        }
        std::collections::hash_map::Entry::Occupied(mut entry) => {
          merge_peer_addresses(entry.get_mut(), peer);
        }
      }
    }
  }

  let mut peers = peers.into_values().collect::<Vec<_>>();
  peers.sort_by(|left, right| left.device_name.to_lowercase().cmp(&right.device_name.to_lowercase()));
  Ok(peers)
}

fn broadcast_targets() -> Vec<SocketAddr> {
  let mut targets = vec![SocketAddr::from(([255, 255, 255, 255], DISCOVERY_PORT))];
  let Ok(interfaces) = if_addrs::get_if_addrs() else {
    return targets;
  };
  for interface in interfaces {
    if let if_addrs::IfAddr::V4(address) = interface.addr {
      if address.ip.is_private() && !address.ip.is_loopback() {
        if let Some(broadcast) = address.broadcast {
          targets.push(SocketAddr::from((broadcast, DISCOVERY_PORT)));
        }
      }
    }
  }
  targets.sort();
  targets.dedup();
  targets
}

fn is_private_ipv4(ip: IpAddr) -> bool {
  matches!(ip, IpAddr::V4(address) if address.is_private() || address.is_link_local())
}

fn prioritize_reply_address(peer: &mut DiscoveredPeer, sender: SocketAddr) {
  let IpAddr::V4(sender_ip) = sender.ip() else { return };
  if !is_private_ipv4(IpAddr::V4(sender_ip)) {
    return;
  }

  // The packet source is the interface that actually reached this device.
  // Prefer it over the host's other VPN/virtual-adapter addresses.
  let observed_address = format!("{sender_ip}:{TLS_PORT}");
  peer.addresses.retain(|address| address != &observed_address);
  peer.addresses.insert(0, observed_address);
  peer.addresses.truncate(MAX_PEER_ADDRESSES);
}

fn merge_peer_addresses(existing: &mut DiscoveredPeer, incoming: DiscoveredPeer) {
  for address in incoming.addresses {
    if existing.addresses.len() >= MAX_PEER_ADDRESSES {
      break;
    }
    if !existing.addresses.contains(&address) {
      existing.addresses.push(address);
    }
  }
}

fn validate_reply(reply: DiscoveryReplyIn, nonce: &str, own_id: &str) -> Option<DiscoveredPeer> {
  if reply.protocol != PROTOCOL
    || reply.nonce != nonce
    || reply.device_id.is_empty()
    || reply.device_id.len() > 64
    || reply.device_id == own_id
    || reply.device_name.trim().is_empty()
    || reply.device_name.len() > 96
    || reply.device_type.len() > 32
    || reply.addresses.is_empty()
    || reply.addresses.len() > 8
    || reply.fingerprint.len() != 64
    || !reply.fingerprint.chars().all(|character| character.is_ascii_hexdigit())
  {
    return None;
  }

  let addresses = reply
    .addresses
    .into_iter()
    .filter_map(|address| {
      let socket = address.parse::<SocketAddr>().ok()?;
      let IpAddr::V4(ip) = socket.ip() else { return None };
      if !is_private_ipv4(IpAddr::V4(ip)) || socket.port() < 1024 || socket.port() == u16::MAX {
        return None;
      }
      Some(format!("{ip}:{}", socket.port()))
    })
    .collect::<Vec<_>>();
  if addresses.is_empty() {
    return None;
  }

  Some(DiscoveredPeer {
    device_id: reply.device_id,
    device_name: reply.device_name.trim().to_owned(),
    device_type: reply.device_type,
    addresses,
  })
}

#[cfg(test)]
mod tests {
  use super::{
    DiscoveryReplyIn, merge_peer_addresses, prioritize_reply_address, validate_reply,
  };
  use super::super::models::DiscoveredPeer;
  use std::net::SocketAddr;

  fn valid_reply() -> DiscoveryReplyIn {
    DiscoveryReplyIn {
      protocol: "aew-local-sync-v1".to_owned(),
      nonce: "request-123".to_owned(),
      device_id: "remote-device".to_owned(),
      device_name: "Windows".to_owned(),
      device_type: "windows".to_owned(),
      addresses: vec!["192.168.43.1:43872".to_owned()],
      fingerprint: "a".repeat(64),
    }
  }

  #[test]
  fn accepts_private_local_devices_only_for_the_current_scan() {
    let peer = validate_reply(valid_reply(), "request-123", "self").unwrap();
    assert_eq!(peer.addresses, vec!["192.168.43.1:43872"]);
    assert!(validate_reply(valid_reply(), "another-request", "self").is_none());
  }

  #[test]
  fn rejects_public_or_malformed_discovery_addresses() {
    let mut reply = valid_reply();
    reply.addresses = vec!["8.8.8.8:43872".to_owned()];
    assert!(validate_reply(reply, "request-123", "self").is_none());

    let mut oversized = valid_reply();
    oversized.addresses = vec!["192.168.43.1:43872".to_owned(); 9];
    assert!(validate_reply(oversized, "request-123", "self").is_none());
  }

  #[test]
  fn never_lists_this_device_as_a_nearby_peer() {
    assert!(validate_reply(valid_reply(), "request-123", "remote-device").is_none());
  }

  #[test]
  fn prefers_the_address_that_replied_on_the_active_lan() {
    let mut peer = validate_reply(valid_reply(), "request-123", "self").unwrap();
    prioritize_reply_address(&mut peer, "192.168.1.24:43873".parse::<SocketAddr>().unwrap());

    assert_eq!(peer.addresses[0], "192.168.1.24:43872");
    assert_eq!(peer.addresses[1], "192.168.43.1:43872");
  }

  #[test]
  fn ignores_non_private_discovery_sources() {
    let mut peer = validate_reply(valid_reply(), "request-123", "self").unwrap();
    prioritize_reply_address(&mut peer, "8.8.8.8:43873".parse::<SocketAddr>().unwrap());

    assert_eq!(peer.addresses[0], "192.168.43.1:43872");
  }

  #[test]
  fn merges_other_interfaces_without_duplicate_addresses() {
    let mut existing = DiscoveredPeer {
      device_id: "remote-device".to_owned(),
      device_name: "Windows".to_owned(),
      device_type: "windows".to_owned(),
      addresses: vec!["192.168.1.24:43872".to_owned()],
    };
    let incoming = DiscoveredPeer {
      device_id: existing.device_id.clone(),
      device_name: existing.device_name.clone(),
      device_type: existing.device_type.clone(),
      addresses: vec![
        "192.168.1.24:43872".to_owned(),
        "10.0.0.5:43872".to_owned(),
      ],
    };

    merge_peer_addresses(&mut existing, incoming);

    assert_eq!(existing.addresses, ["192.168.1.24:43872", "10.0.0.5:43872"]);
  }
}
