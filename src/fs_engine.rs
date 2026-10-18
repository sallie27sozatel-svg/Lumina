use crate::models::{
    fnv1a_hash_lowercase, sanitize_system_filename, BinaryIndexEntry, SpanshSystemBorrowed,
};
use anyhow::{Context, Result};
use memmap2::MmapOptions;
use std::fs::{self, File, OpenOptions};
use std::io::{BufWriter, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};

/// Materializes `systems.json.gz` directly into the current working directory (or target root)
/// using a 2-level hex-sharded native directory tree, spatial sector symlinks/files, and an
/// O(1) memory-mapped binary index (`./index/id64_offsets.bin`).
pub struct NativeSpanshFs {
    root_dir: PathBuf,
    data_log_writer: BufWriter<File>,
    index_writer: BufWriter<File>,
    current_data_offset: u64,
    materialize_individual_files: bool,
    sector_grid_ly: f64,
    systems_indexed: u64,
    bytes_written: u64,
}

impl NativeSpanshFs {
    /// Initializes the native filesystem tree inside `root_dir` (defaults to `std::env::current_dir()`).
    pub fn init_in_directory(
        root_dir: &Path,
        materialize_individual_files: bool,
        sector_grid_ly: f64,
    ) -> Result<Self> {
        let by_id_dir = root_dir.join("by_id64");
        let by_sector_dir = root_dir.join("by_sector");
        let by_name_dir = root_dir.join("by_name");
        let index_dir = root_dir.join("index");

        fs::create_dir_all(&by_id_dir)
            .with_context(|| format!("Failed to create {}", by_id_dir.display()))?;
        fs::create_dir_all(&by_sector_dir)
            .with_context(|| format!("Failed to create {}", by_sector_dir.display()))?;
        fs::create_dir_all(&by_name_dir)
            .with_context(|| format!("Failed to create {}", by_name_dir.display()))?;
        fs::create_dir_all(&index_dir)
            .with_context(|| format!("Failed to create {}", index_dir.display()))?;

        // Open contiguous append-only NDJSON data store in the running directory
        let data_log_path = root_dir.join("systems_data.ndjson");
        let mut data_file = OpenOptions::new()
            .create(true)
            .write(true)
            .truncate(true)
            .open(&data_log_path)
            .with_context(|| format!("Failed to open {}", data_log_path.display()))?;
        data_file.seek(SeekFrom::Start(0))?;

        // Open binary index file in `./index/id64_offsets.bin`
        let index_path = index_dir.join("id64_offsets.bin");
        let index_file = OpenOptions::new()
            .create(true)
            .write(true)
            .truncate(true)
            .open(&index_path)
            .with_context(|| format!("Failed to open {}", index_path.display()))?;

        Ok(Self {
            root_dir: root_dir.to_path_buf(),
            data_log_writer: BufWriter::with_capacity(4 * 1024 * 1024, data_file),
            index_writer: BufWriter::with_capacity(1024 * 1024, index_file),
            current_data_offset: 0,
            materialize_individual_files,
            sector_grid_ly,
            systems_indexed: 0,
            bytes_written: 0,
        })
    }

    /// Computes the 2-level hexadecimal shard path inside `./by_id64/<aa>/<bb>/<id64>.json`
    /// Prevents ext4/NTFS/XFS directory inode exhaustion when storing millions of star systems.
    #[inline]
    pub fn sharded_id64_path(&self, id64: u64) -> PathBuf {
        let byte_a = (id64 & 0xFF) as u8;
        let byte_b = ((id64 >> 8) & 0xFF) as u8;
        self.root_dir
            .join("by_id64")
            .join(format!("{:02x}", byte_a))
            .join(format!("{:02x}", byte_b))
            .join(format!("{}.json", id64))
    }

    /// Computes the 3D spatial sector directory path inside `./by_sector/x_<X>_y_<Y>_z_<Z>/`
    #[inline]
    pub fn spatial_sector_dir(&self, x: f64, y: f64, z: f64) -> PathBuf {
        let gx = (x / self.sector_grid_ly).floor() as i64 * (self.sector_grid_ly as i64);
        let gy = (y / self.sector_grid_ly).floor() as i64 * (self.sector_grid_ly as i64);
        let gz = (z / self.sector_grid_ly).floor() as i64 * (self.sector_grid_ly as i64);
        self.root_dir
            .join("by_sector")
            .join(format!("x_{}_y_{}_z_{}", gx, gy, gz))
    }

    /// Ingests a single raw JSON system line from `systems.json.gz` into the native filesystem
    pub fn ingest_system_json(&mut self, raw_json: &str) -> Result<()> {
        let parsed: SpanshSystemBorrowed = serde_json::from_str(raw_json)
            .context("Failed to deserialize Spansh system JSON record")?;

        let record_bytes = raw_json.as_bytes();
        let byte_offset = self.current_data_offset;
        let byte_len = record_bytes.len() as u32;

        // 1. Append to contiguous `./systems_data.ndjson`
        self.data_log_writer.write_all(record_bytes)?;
        self.data_log_writer.write_all(b"\n")?;
        self.current_data_offset += (byte_len as u64) + 1;

        // 2. Write 32-byte binary index entry to `./index/id64_offsets.bin`
        let (sx, sy, sz) = parsed.coords.sector_bucket(self.sector_grid_ly);
        let sector_hash = ((sx.wrapping_mul(73856093))
            ^ (sy.wrapping_mul(19349663))
            ^ (sz.wrapping_mul(83492791))) as i32;

        let entry = BinaryIndexEntry {
            id64: parsed.id64,
            byte_offset,
            byte_len,
            sector_hash,
            name_hash: fnv1a_hash_lowercase(parsed.name),
        };
        self.index_writer.write_all(&entry.to_le_bytes())?;

        // 3. Optionally materialize individual `.json` files in `./by_id64/`, `./by_sector/`, and `./by_name/`
        if self.materialize_individual_files {
            let shard_file = self.sharded_id64_path(parsed.id64);
            if let Some(parent) = shard_file.parent() {
                fs::create_dir_all(parent)?;
            }
            fs::write(&shard_file, record_bytes)?;

            // Write spatial sector entry
            let sector_dir = self.spatial_sector_dir(parsed.coords.x, parsed.coords.y, parsed.coords.z);
            fs::create_dir_all(&sector_dir)?;
            let safe_name = sanitize_system_filename(parsed.name);
            let sector_file = sector_dir.join(format!("{} [{}].json", safe_name, parsed.id64));
            fs::write(&sector_file, record_bytes)?;

            // Write prefix-sharded name entry `./by_name/<prefix>/<safe_name>.json`
            let prefix: String = safe_name
                .chars()
                .take(2)
                .collect::<String>()
                .to_lowercase();
            let prefix_dir = self.root_dir.join("by_name").join(if prefix.is_empty() {
                "__".to_string()
            } else {
                prefix
            });
            fs::create_dir_all(&prefix_dir)?;
            fs::write(prefix_dir.join(format!("{}.json", safe_name)), record_bytes)?;
        }

        self.systems_indexed += 1;
        self.bytes_written += (byte_len as u64) + 1;
        Ok(())
    }

    /// Flushes all buffered writers and writes `./index/manifest.json` in the running directory
    pub fn finalize(&mut self) -> Result<()> {
        self.data_log_writer.flush()?;
        self.index_writer.flush()?;

        let manifest = serde_json::json!({
            "filesystem_format": "spansh-fs-native-v2",
            "source_url": "https://downloads.spansh.co.uk/systems.json.gz",
            "systems_indexed": self.systems_indexed,
            "total_uncompressed_bytes": self.bytes_written,
            "sector_grid_ly": self.sector_grid_ly,
            "individual_files_materialized": self.materialize_individual_files,
        });

        let manifest_path = self.root_dir.join("index").join("manifest.json");
        fs::write(&manifest_path, serde_json::to_string_pretty(&manifest)?)?;
        Ok(())
    }

    pub fn systems_indexed(&self) -> u64 {
        self.systems_indexed
    }

    pub fn bytes_written(&self) -> u64 {
        self.bytes_written
    }
}

/// Zero-copy memory-mapped reader for querying any star system by `id64` or `name`
/// from the running directory's `./index/id64_offsets.bin` and `./systems_data.ndjson`.
pub struct MmapSystemStore {
    data_mmap: memmap2::Mmap,
    index_mmap: memmap2::Mmap,
    entry_count: usize,
}

impl MmapSystemStore {
    pub fn open_in_directory(root_dir: &Path) -> Result<Self> {
        let data_file = File::open(root_dir.join("systems_data.ndjson"))
            .context("Failed to open ./systems_data.ndjson in working directory")?;
        let index_file = File::open(root_dir.join("index").join("id64_offsets.bin"))
            .context("Failed to open ./index/id64_offsets.bin in working directory")?;

        let data_mmap = unsafe { MmapOptions::new().map(&data_file)? };
        let index_mmap = unsafe { MmapOptions::new().map(&index_file)? };
        let entry_count = index_mmap.len() / BinaryIndexEntry::SIZE;

        Ok(Self {
            data_mmap,
            index_mmap,
            entry_count,
        })
    }

    pub fn len(&self) -> usize {
        self.entry_count
    }

    #[inline]
    pub fn get_entry(&self, idx: usize) -> Option<BinaryIndexEntry> {
        if idx >= self.entry_count {
            return None;
        }
        let start = idx * BinaryIndexEntry::SIZE;
        let slice: &[u8; BinaryIndexEntry::SIZE] = self.index_mmap[start..start + BinaryIndexEntry::SIZE]
            .try_into()
            .ok()?;
        Some(BinaryIndexEntry::from_le_bytes(slice))
    }

    /// Reads the raw JSON slice directly from the memory-mapped `./systems_data.ndjson` file
    #[inline]
    pub fn read_payload(&self, entry: &BinaryIndexEntry) -> Option<&[u8]> {
        let start = entry.byte_offset as usize;
        let end = start + (entry.byte_len as usize);
        self.data_mmap.get(start..end)
    }

    /// Look up a star system by its 64-bit `id64` address
    pub fn find_by_id64(&self, target_id64: u64) -> Option<&[u8]> {
        for i in 0..self.entry_count {
            let entry = self.get_entry(i)?;
            if entry.id64 == target_id64 {
                return self.read_payload(&entry);
            }
        }
        None
    }

    /// Look up a star system by case-insensitive star system name using FNV-1a hash filtering
    pub fn find_by_name(&self, name: &str) -> Option<&[u8]> {
        let target_hash = fnv1a_hash_lowercase(name);
        for i in 0..self.entry_count {
            let entry = self.get_entry(i)?;
            if entry.name_hash == target_hash {
                return self.read_payload(&entry);
            }
        }
        None
    }
}
