use serde::{Deserialize, Serialize};
use serde_json::value::RawValue;

/// Coordinates in light-years relative to Sol (0, 0, 0)
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct Coordinates {
    pub x: f64,
    pub y: f64,
    pub z: f64,
}

impl Coordinates {
    /// Computes the 3D spatial sector bucket key (e.g., 100 LY cube grid)
    #[inline]
    pub fn sector_bucket(&self, grid_size_ly: f64) -> (i64, i64, i64) {
        (
            (self.x / grid_size_ly).floor() as i64 * (grid_size_ly as i64),
            (self.y / grid_size_ly).floor() as i64 * (grid_size_ly as i64),
            (self.z / grid_size_ly).floor() as i64 * (grid_size_ly as i64),
        )
    }

    /// Distance in light-years from Sol (0, 0, 0)
    #[inline]
    pub fn distance_from_sol(&self) -> f64 {
        (self.x * self.x + self.y * self.y + self.z * self.z).sqrt()
    }
}

/// Zero-copy deserialized view of a single line record from Spansh `systems.json.gz`
#[derive(Debug, Deserialize)]
pub struct SpanshSystemBorrowed<'a> {
    pub id64: u64,
    pub name: &'a str,
    pub coords: Coordinates,
    #[serde(default)]
    pub date: Option<&'a str>,
    #[serde(default, rename = "mainStar")]
    pub main_star: Option<&'a str>,
    #[serde(default)]
    pub population: Option<u64>,
    #[serde(default)]
    pub allegiance: Option<&'a str>,
    #[serde(default)]
    pub government: Option<&'a str>,
    #[serde(default)]
    pub security: Option<&'a str>,
    #[serde(default, rename = "primaryEconomy")]
    pub primary_economy: Option<&'a str>,
    #[serde(default)]
    pub bodies: Option<&'a RawValue>,
    #[serde(default)]
    pub stations: Option<&'a RawValue>,
}

/// Owned representation of a star system for indexing and FUSE inode tables
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StarSystemRecord {
    pub id64: u64,
    pub name: String,
    pub coords: Coordinates,
    pub date: String,
    pub main_star: Option<String>,
    pub population: u64,
    pub allegiance: Option<String>,
    pub security: Option<String>,
}

/// Fixed-size 32-byte binary index entry written to `./index/id64_offsets.bin`
/// Allows O(1) binary search and `pread` directly into `./systems_data.ndjson`
/// without loading millions of strings into RAM.
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct BinaryIndexEntry {
    /// Elite Dangerous 64-bit system address (`id64`)
    pub id64: u64,
    /// Byte offset inside `./systems_data.ndjson` or shard file
    pub byte_offset: u64,
    /// Exact byte length of the system's JSON payload
    pub byte_len: u32,
    /// Spatial sector hash for quick filtering
    pub sector_hash: i32,
    /// CRC32 / fast FNV-1a checksum of the system name
    pub name_hash: u64,
}

impl BinaryIndexEntry {
    pub const SIZE: usize = 32;

    #[inline]
    pub fn to_le_bytes(&self) -> [u8; Self::SIZE] {
        let mut buf = [0u8; Self::SIZE];
        buf[0..8].copy_from_slice(&self.id64.to_le_bytes());
        buf[8..16].copy_from_slice(&self.byte_offset.to_le_bytes());
        buf[16..20].copy_from_slice(&self.byte_len.to_le_bytes());
        buf[20..24].copy_from_slice(&self.sector_hash.to_le_bytes());
        buf[24..32].copy_from_slice(&self.name_hash.to_le_bytes());
        buf
    }

    #[inline]
    pub fn from_le_bytes(buf: &[u8; Self::SIZE]) -> Self {
        Self {
            id64: u64::from_le_bytes(buf[0..8].try_into().unwrap()),
            byte_offset: u64::from_le_bytes(buf[8..16].try_into().unwrap()),
            byte_len: u32::from_le_bytes(buf[16..20].try_into().unwrap()),
            sector_hash: i32::from_le_bytes(buf[20..24].try_into().unwrap()),
            name_hash: u64::from_le_bytes(buf[24..32].try_into().unwrap()),
        }
    }
}

/// Computes deterministic 64-bit FNV-1a hash of a normalized lowercase system name
#[inline]
pub fn fnv1a_hash_lowercase(name: &str) -> u64 {
    const FNV_OFFSET: u64 = 0xcbf29ce484222325;
    const FNV_PRIME: u64 = 0x00000100000001b3;
    let mut hash = FNV_OFFSET;
    for byte in name.bytes() {
        let lower = byte.to_ascii_lowercase();
        hash ^= lower as u64;
        hash = hash.wrapping_mul(FNV_PRIME);
    }
    hash
}

/// Sanitizes a star system name into a safe POSIX/NTFS filename while preserving readability
pub fn sanitize_system_filename(name: &str) -> String {
    let mut out = String::with_capacity(name.len());
    for ch in name.chars() {
        match ch {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' | '\0' => out.push('_'),
            c if c.is_control() => {}
            c => out.push(c),
        }
    }
    let trimmed = out.trim().trim_matches('.');
    if trimmed.is_empty() {
        "unnamed_system".to_string()
    } else {
        trimmed.to_string()
    }
}
