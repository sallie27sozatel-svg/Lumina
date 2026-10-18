mod fs_engine;
mod fuse_mount;
mod models;
mod stream;

use anyhow::{Context, Result};
use clap::{Parser, Subcommand};
use fs_engine::{MmapSystemStore, NativeSpanshFs};
use std::env;
use std::path::PathBuf;
use std::time::Instant;
use stream::{open_spansh_gzip_stream, stream_spansh_records, DEFAULT_SPANSH_URL};

/// Pure Rust Native Filesystem Materializer & FUSE Driver for https://downloads.spansh.co.uk/systems.json.gz
/// Operates directly inside the current working directory (`std::env::current_dir()`).
#[derive(Parser, Debug)]
#[command(name = "spansh-fs", version, about)]
struct Cli {
    #[command(subcommand)]
    command: Option<Commands>,

    /// Source URL or local path to systems.json.gz
    #[arg(short, long, default_value = DEFAULT_SPANSH_URL)]
    source: String,

    /// Maximum number of star systems to materialize (0 = unlimited full galaxy stream)
    #[arg(short, long, default_value_t = 0)]
    limit: usize,

    /// Write individual `.json` files into `./by_id64/`, `./by_sector/`, and `./by_name/`
    #[arg(short, long, default_value_t = true)]
    materialize_files: bool,

    /// 3D spatial sector cube size in Light Years (LY)
    #[arg(long, default_value_t = 100.0)]
    sector_grid_ly: f64,
}

#[derive(Subcommand, Debug)]
enum Commands {
    /// Stream https://downloads.spansh.co.uk/systems.json.gz and build the native filesystem in the current directory
    Sync {
        #[arg(short, long, default_value = DEFAULT_SPANSH_URL)]
        source: String,
        #[arg(short, long, default_value_t = 0)]
        limit: usize,
        #[arg(short, long, default_value_t = true)]
        materialize_files: bool,
    },
    /// Query a star system in O(1) time from the current directory's mmap binary index
    Query {
        /// Star system name (e.g. "Sol", "Colonia") or 64-bit id64
        key: String,
    },
    /// Mount the zero-overhead FUSE virtual filesystem at `./mount` in the current working directory
    Mount,
}

fn run_sync(
    cwd: &PathBuf,
    source: &str,
    limit: usize,
    materialize_files: bool,
    sector_grid_ly: f64,
) -> Result<()> {
    println!(
        "[spansh-fs] Initializing native Rust filesystem in working directory: {}",
        cwd.display()
    );
    println!("[spansh-fs] Streaming source: {}", source);

    let start = Instant::now();
    let mut fs_builder = NativeSpanshFs::init_in_directory(cwd, materialize_files, sector_grid_ly)?;
    let reader = open_spansh_gzip_stream(source, None)?;

    let total = stream_spansh_records(reader, limit, |raw_json| {
        fs_builder.ingest_system_json(raw_json)?;
        let count = fs_builder.systems_indexed();
        if count % 10_000 == 0 {
            let elapsed = start.elapsed().as_secs_f64().max(0.001);
            let rate = (count as f64) / elapsed;
            let mb = (fs_builder.bytes_written() as f64) / (1024.0 * 1024.0);
            println!(
                "[spansh-fs] Indexed {:>10} systems | {:>8.2} MiB written | {:>8.0} sys/sec",
                count, mb, rate
            );
        }
        Ok(true)
    })?;

    fs_builder.finalize()?;
    let elapsed = start.elapsed();
    println!(
        "[spansh-fs] Completed: {} star systems materialized in {:.2?} inside {}",
        total,
        elapsed,
        cwd.display()
    );
    Ok(())
}

fn main() -> Result<()> {
    let cli = Cli::parse();
    // Always execute relative to the directory the binary is running in
    let cwd = env::current_dir().context("Failed to determine current working directory")?;

    match cli.command {
        Some(Commands::Sync {
            source,
            limit,
            materialize_files,
        }) => {
            run_sync(&cwd, &source, limit, materialize_files, cli.sector_grid_ly)?;
        }
        Some(Commands::Query { key }) => {
            let store = MmapSystemStore::open_in_directory(&cwd)?;
            let payload = if let Ok(id64) = key.parse::<u64>() {
                store.find_by_id64(id64)
            } else {
                store.find_by_name(&key)
            };

            match payload {
                Some(bytes) => {
                    let text = std::str::from_utf8(bytes)?;
                    println!("{}", text);
                }
                None => {
                    anyhow::bail!("System '{}' not found in {}", key, cwd.display());
                }
            }
        }
        Some(Commands::Mount) => {
            #[cfg(feature = "fuse")]
            {
                println!(
                    "[spansh-fs] Mounting FUSE virtual filesystem at {}/mount ...",
                    cwd.display()
                );
                fuse_mount::fuse_impl::mount_in_current_dir(&cwd)?;
            }
            #[cfg(not(feature = "fuse"))]
            {
                anyhow::bail!(
                    "FUSE support requires compiling with `cargo build --release --features fuse`"
                );
            }
        }
        None => {
            // Default behavior when invoked directly with `./spansh-fs` in a directory:
            // stream `https://downloads.spansh.co.uk/systems.json.gz` into the running directory.
            run_sync(
                &cwd,
                &cli.source,
                cli.limit,
                cli.materialize_files,
                cli.sector_grid_ly,
            )?;
        }
    }

    Ok(())
}
