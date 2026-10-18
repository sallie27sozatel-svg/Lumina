use anyhow::{Context, Result};
use flate2::read::MultiGzDecoder;
use reqwest::blocking::Client;
use reqwest::header::{HeaderMap, RANGE, USER_AGENT};
use std::fs::File;
use std::io::{BufRead, BufReader, Read};
use std::path::Path;
use std::time::Duration;

pub const DEFAULT_SPANSH_URL: &str = "https://downloads.spansh.co.uk/systems.json.gz";

/// Opens a streaming reader over either a remote `.json.gz` URL or a local `.json.gz` file
/// in the current working directory, wrapping it in a multi-member Gzip decoder and a 1 MiB
/// `BufReader` so multi-gigabyte dumps stream with constant ~2 MiB heap memory.
pub fn open_spansh_gzip_stream(source: &str, resume_byte_offset: Option<u64>) -> Result<Box<dyn BufRead + Send>> {
    if source.starts_with("http://") || source.starts_with("https://") {
        let mut headers = HeaderMap::new();
        headers.insert(
            USER_AGENT,
            "spansh-fs-rust/0.2.0 (Native Rust Filesystem Engine)".parse().unwrap(),
        );
        if let Some(offset) = resume_byte_offset {
            if offset > 0 {
                headers.insert(RANGE, format!("bytes={}-", offset).parse().unwrap());
            }
        }

        let client = Client::builder()
            .default_headers(headers)
            .connect_timeout(Duration::from_secs(20))
            .timeout(None) // Streaming multi-GB dump requires unbounded read timeout
            .build()
            .context("Failed to initialize Rustls HTTP client")?;

        let response = client
            .get(source)
            .send()
            .with_context(|| format!("Failed to connect to {}", source))?
            .error_for_status()
            .with_context(|| format!("HTTP error returned by {}", source))?;

        let gz_decoder = MultiGzDecoder::new(response);
        let reader = BufReader::with_capacity(1024 * 1024, gz_decoder);
        Ok(Box::new(reader))
    } else {
        let path = Path::new(source);
        let file = File::open(path)
            .with_context(|| format!("Failed to open local file {}", path.display()))?;
        let gz_decoder = MultiGzDecoder::new(file);
        let reader = BufReader::with_capacity(1024 * 1024, gz_decoder);
        Ok(Box::new(reader))
    }
}

/// Cleans a raw line from Spansh's `systems.json.gz` array format:
/// Spansh dumps start with `[`, end with `]`, and put one JSON object per line with a trailing `,`.
#[inline]
pub fn trim_spansh_json_line(line: &str) -> Option<&str> {
    let trimmed = line.trim();
    if trimmed.is_empty() || trimmed == "[" || trimmed == "]" {
        return None;
    }
    let clean = trimmed.strip_suffix(',').unwrap_or(trimmed).trim();
    if clean.starts_with('{') && clean.ends_with('}') {
        Some(clean)
    } else {
        None
    }
}

/// Streams records one by one from `reader`, invoking `on_record(raw_json_str)` for each
/// valid star system object in the Spansh dump.
pub fn stream_spansh_records<R, F>(mut reader: R, limit: usize, mut on_record: F) -> Result<u64>
where
    R: BufRead,
    F: FnMut(&str) -> Result<bool>,
{
    let mut line_buf = String::with_capacity(64 * 1024);
    let mut count: u64 = 0;

    loop {
        line_buf.clear();
        let bytes_read = reader
            .read_line(&mut line_buf)
            .context("Error reading decompressed Gzip stream from systems.json.gz")?;
        if bytes_read == 0 {
            break; // EOF reached
        }

        if let Some(json_slice) = trim_spansh_json_line(&line_buf) {
            count += 1;
            let keep_going = on_record(json_slice)?;
            if !keep_going || (limit > 0 && count as usize >= limit) {
                break;
            }
        }
    }

    Ok(count)
}
