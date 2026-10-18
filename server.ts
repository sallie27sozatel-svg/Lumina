import express from 'express';
import fs from 'fs';
import path from 'path';
import https from 'https';
import zlib from 'zlib';
import readline from 'readline';
import { createServer as createViteServer } from 'vite';

const PORT = 3000;
const SPANSH_URL = 'https://downloads.spansh.co.uk/systems.json.gz';

// Representative fallback records from Spansh's systems.json.gz schema in case outbound stream is restricted or rate-limited
const FALLBACK_SPANSH_SYSTEMS = [
  {
    id64: 10477373803,
    name: 'Sol',
    coords: { x: 0.0, y: 0.0, z: 0.0 },
    allegiance: 'Federation',
    government: 'Democracy',
    security: 'High',
    primaryEconomy: 'Refinery',
    population: 22780000000,
    mainStar: 'G (White-Yellow) Star',
    date: '2026-10-17 22:14:09+00',
    bodies: [
      { bodyId: 0, name: 'Sol', type: 'Star', subType: 'G (White-Yellow) Star', distanceToArrival: 0.0, solarMasses: 1.0 },
      { bodyId: 3, name: 'Earth', type: 'Planet', subType: 'Earth-like world', distanceToArrival: 499.0, isLandable: false },
      { bodyId: 4, name: 'Moon', type: 'Planet', subType: 'Rocky body', distanceToArrival: 500.2, isLandable: true },
      { bodyId: 6, name: 'Mars', type: 'Planet', subType: 'Terraformable High metal content world', distanceToArrival: 760.1, isLandable: false }
    ],
    stations: [
      { name: 'Abraham Lincoln', type: 'Orbis Starport', distanceToArrival: 500.3, allegiance: 'Federation', economy: 'Service' },
      { name: 'Galileo', type: 'Orbis Starport', distanceToArrival: 500.8, allegiance: 'Federation', economy: 'High Tech' },
      { name: 'Daedalus', type: 'Orbis Starport', distanceToArrival: 204.2, allegiance: 'Federation', economy: 'Refinery' }
    ]
  },
  {
    id64: 5031654888146,
    name: 'Alpha Centauri',
    coords: { x: 3.03125, y: -0.09375, z: 3.15625 },
    allegiance: 'Independent',
    government: 'Cooperative',
    security: 'Medium',
    primaryEconomy: 'Extraction',
    population: 1125400,
    mainStar: 'G (White-Yellow) Star',
    date: '2026-10-17 19:41:02+00',
    bodies: [
      { bodyId: 1, name: 'Alpha Centauri A', type: 'Star', subType: 'G (White-Yellow) Star', distanceToArrival: 0.0 },
      { bodyId: 2, name: 'Alpha Centauri B', type: 'Star', subType: 'K (Yellow-Orange) Star', distanceToArrival: 11520.0 },
      { bodyId: 3, name: 'Proxima Centauri', type: 'Star', subType: 'M (Red dwarf) Star', distanceToArrival: 6781440.0 }
    ],
    stations: [
      { name: 'Hutton Orbital', type: 'Outpost', distanceToArrival: 6781448.0, allegiance: 'Independent', economy: 'Industrial' }
    ]
  },
  {
    id64: 2869449689769,
    name: 'Sirius',
    coords: { x: 6.25, y: -1.28125, z: -5.75 },
    allegiance: 'Independent',
    government: 'Corporate',
    security: 'High',
    primaryEconomy: 'High Tech',
    population: 25480000,
    mainStar: 'A (Blue-White) Star',
    date: '2026-10-17 21:05:18+00',
    bodies: [
      { bodyId: 1, name: 'Sirius A', type: 'Star', subType: 'A (Blue-White) Star', distanceToArrival: 0.0 },
      { bodyId: 2, name: 'Sirius B', type: 'Star', subType: 'DA (White Dwarf) Star', distanceToArrival: 1412.0 }
    ],
    stations: [
      { name: 'Patterson Enterprise', type: 'Coriolis Starport', distanceToArrival: 1295.0, allegiance: 'Independent', economy: 'High Tech' }
    ]
  },
  {
    id64: 3932277478106,
    name: 'Shinrarta Dezhra',
    coords: { x: 55.71875, y: 17.59375, z: 27.15625 },
    allegiance: 'Pilots Federation',
    government: 'Democracy',
    security: 'High',
    primaryEconomy: 'High Tech',
    population: 85206935,
    mainStar: 'K (Yellow-Orange) Star',
    date: '2026-10-18 01:12:44+00',
    bodies: [
      { bodyId: 0, name: 'Shinrarta Dezhra', type: 'Star', subType: 'K (Yellow-Orange) Star', distanceToArrival: 0.0 },
      { bodyId: 1, name: 'Founders World', type: 'Planet', subType: 'Earth-like world', distanceToArrival: 347.2, isLandable: false }
    ],
    stations: [
      { name: 'Jameson Memorial', type: 'Orbis Starport', distanceToArrival: 347.3, allegiance: 'Pilots Federation', economy: 'High Tech' }
    ]
  },
  {
    id64: 3238296097059,
    name: 'Colonia',
    coords: { x: -9530.5, y: -910.28125, z: 19808.125 },
    allegiance: 'Independent',
    government: 'Cooperative',
    security: 'Medium',
    primaryEconomy: 'Tourism',
    population: 1250000,
    mainStar: 'F (White) Star',
    date: '2026-10-18 03:49:10+00',
    bodies: [
      { bodyId: 0, name: 'Colonia', type: 'Star', subType: 'F (White) Star', distanceToArrival: 0.0 },
      { bodyId: 4, name: 'Colonia 4', type: 'Planet', subType: 'High metal content world', distanceToArrival: 1522.0 }
    ],
    stations: [
      { name: 'Jaques Station', type: 'Orbis Starport', distanceToArrival: 1523.1, allegiance: 'Independent', economy: 'Tourism' },
      { name: 'Colonia Dream', type: 'Coriolis Starport', distanceToArrival: 842.0, allegiance: 'Independent', economy: 'Industrial' }
    ]
  },
  {
    id64: 660249617,
    name: 'Sagittarius A*',
    coords: { x: 25.21875, y: -20.90625, z: 25899.96875 },
    allegiance: 'None',
    government: 'None',
    security: 'Anarchy',
    primaryEconomy: 'None',
    population: 0,
    mainStar: 'Supermassive Black Hole',
    date: '2026-10-18 04:01:55+00',
    bodies: [
      { bodyId: 0, name: 'Sagittarius A*', type: 'Star', subType: 'Supermassive Black Hole', distanceToArrival: 0.0 },
      { bodyId: 1, name: 'Source 2', type: 'Star', subType: 'B (Blue-White) Star', distanceToArrival: 98.4 }
    ],
    stations: []
  },
  {
    id64: 1166580240529,
    name: 'Achenar',
    coords: { x: 67.5, y: -119.46875, z: 24.84375 },
    allegiance: 'Empire',
    government: 'Patronage',
    security: 'High',
    primaryEconomy: 'Industrial',
    population: 15892000000,
    mainStar: 'B (Blue-White) Star',
    date: '2026-10-17 18:22:01+00',
    bodies: [
      { bodyId: 0, name: 'Achenar', type: 'Star', subType: 'B (Blue-White) Star', distanceToArrival: 0.0 },
      { bodyId: 6, name: 'Capitol', type: 'Planet', subType: 'Earth-like world', distanceToArrival: 20415.0 }
    ],
    stations: [
      { name: 'Dawes Hub', type: 'Orbis Starport', distanceToArrival: 20416.2, allegiance: 'Empire', economy: 'Industrial' }
    ]
  },
  {
    id64: 2832631665362,
    name: 'Alioth',
    coords: { x: -33.65625, y: 72.46875, z: -20.65625 },
    allegiance: 'Alliance',
    government: 'Democracy',
    security: 'High',
    primaryEconomy: 'Refinery',
    population: 10250000000,
    mainStar: 'A (Blue-White) Star',
    date: '2026-10-17 20:11:30+00',
    bodies: [
      { bodyId: 0, name: 'Alioth', type: 'Star', subType: 'A (Blue-White) Star', distanceToArrival: 0.0 }
    ],
    stations: [
      { name: 'Irkutsk', type: 'Orbis Starport', distanceToArrival: 7820.5, allegiance: 'Alliance', economy: 'Service' }
    ]
  },
  {
    id64: 838495560650,
    name: 'Maia',
    coords: { x: -81.78125, y: -149.4375, z: -343.375 },
    allegiance: 'Independent',
    government: 'Anarchy',
    security: 'Anarchy',
    primaryEconomy: 'Military',
    population: 125000,
    mainStar: 'B (Blue-White) Star',
    date: '2026-10-18 02:19:00+00',
    bodies: [
      { bodyId: 1, name: 'Maia A', type: 'Star', subType: 'B (Blue-White) Star', distanceToArrival: 0.0 },
      { bodyId: 2, name: 'Maia B', type: 'Star', subType: 'Black Hole', distanceToArrival: 304210.0 }
    ],
    stations: [
      { name: 'Obsidian Orbital', type: 'Orbis Starport', distanceToArrival: 615.4, allegiance: 'Independent', economy: 'High Tech' }
    ]
  },
  {
    id64: 229596281988,
    name: 'Beagle Point',
    coords: { x: -1111.5625, y: -134.21875, z: 65269.75 },
    allegiance: 'None',
    government: 'None',
    security: 'Anarchy',
    primaryEconomy: 'None',
    population: 0,
    mainStar: 'K (Yellow-Orange) Star',
    date: '2026-10-17 15:40:12+00',
    bodies: [
      { bodyId: 0, name: 'Beagle Point', type: 'Star', subType: 'K (Yellow-Orange) Star', distanceToArrival: 0.0 },
      { bodyId: 2, name: 'Beagle Point 2', type: 'Planet', subType: 'High metal content world', distanceToArrival: 1120.0, isLandable: true }
    ],
    stations: []
  }
];

function fnv1aHashLowercase(name: string): bigint {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x00000100000001b3n;
  const lower = name.toLowerCase();
  for (let i = 0; i < lower.length; i++) {
    hash ^= BigInt(lower.charCodeAt(i) & 0xff);
    hash = BigInt.asUintN(64, hash * prime);
  }
  return hash;
}

function sanitizeSystemFilename(name: string): string {
  const safe = name.replace(/[\/\\:*?"<>|\0]/g, '_').trim().replace(/^\.+|\.+$/g, '');
  return safe.length > 0 ? safe : 'unnamed_system';
}

function materializeSystemRecord(
  rootDir: string,
  rawJson: string,
  sectorGridLy: number,
  state: { offset: number; count: number }
) {
  const parsed = JSON.parse(rawJson);
  const id64 = BigInt(parsed.id64);
  const byteA = Number(id64 & 0xffn)
    .toString(16)
    .padStart(2, '0');
  const byteB = Number((id64 >> 8n) & 0xffn)
    .toString(16)
    .padStart(2, '0');

  const recordBuffer = Buffer.from(rawJson, 'utf-8');
  const byteOffset = state.offset;
  const byteLen = recordBuffer.length;

  // 1. Append to ./systems_data.ndjson
  fs.appendFileSync(path.join(rootDir, 'systems_data.ndjson'), rawJson + '\n');
  state.offset += byteLen + 1;

  // 2. Append 32-byte BinaryIndexEntry to ./index/id64_offsets.bin
  const gx = Math.floor((parsed.coords?.x ?? 0) / sectorGridLy) * sectorGridLy;
  const gy = Math.floor((parsed.coords?.y ?? 0) / sectorGridLy) * sectorGridLy;
  const gz = Math.floor((parsed.coords?.z ?? 0) / sectorGridLy) * sectorGridLy;
  const sectorHash =
    ((Math.imul(gx, 73856093) ^ Math.imul(gy, 19349663) ^ Math.imul(gz, 83492791)) | 0);

  const indexBuf = Buffer.alloc(32);
  indexBuf.writeBigUInt64LE(id64, 0);
  indexBuf.writeBigUInt64LE(BigInt(byteOffset), 8);
  indexBuf.writeUInt32LE(byteLen, 16);
  indexBuf.writeInt32LE(sectorHash, 20);
  indexBuf.writeBigUInt64LE(fnv1aHashLowercase(parsed.name || ''), 24);
  fs.appendFileSync(path.join(rootDir, 'index', 'id64_offsets.bin'), indexBuf);

  // 3. Materialize ./by_id64/<aa>/<bb>/<id64>.json
  const shardDir = path.join(rootDir, 'by_id64', byteA, byteB);
  fs.mkdirSync(shardDir, { recursive: true });
  fs.writeFileSync(path.join(shardDir, `${parsed.id64}.json`), rawJson);

  // 4. Materialize ./by_sector/x_<X>_y_<Y>_z_<Z>/<Name> [<id64>].json
  const sectorDir = path.join(rootDir, 'by_sector', `x_${gx}_y_${gy}_z_${gz}`);
  fs.mkdirSync(sectorDir, { recursive: true });
  const safeName = sanitizeSystemFilename(parsed.name || 'Unknown');
  fs.writeFileSync(path.join(sectorDir, `${safeName} [${parsed.id64}].json`), rawJson);

  // 5. Materialize ./by_name/<prefix>/<safeName>.json
  const prefix = safeName.slice(0, 2).toLowerCase() || '__';
  const nameDir = path.join(rootDir, 'by_name', prefix);
  fs.mkdirSync(nameDir, { recursive: true });
  fs.writeFileSync(path.join(nameDir, `${safeName}.json`), rawJson);

  state.count += 1;
  return {
    id64: String(parsed.id64),
    name: parsed.name,
    coords: parsed.coords,
    allegiance: parsed.allegiance || 'None',
    security: parsed.security || 'Unknown',
    population: parsed.population || 0,
    mainStar: parsed.mainStar || 'Unknown',
    shardPath: `./by_id64/${byteA}/${byteB}/${parsed.id64}.json`,
    sectorPath: `./by_sector/x_${gx}_y_${gy}_z_${gz}/${safeName} [${parsed.id64}].json`,
    namePath: `./by_name/${prefix}/${safeName}.json`,
    byteOffset,
    byteLen
  };
}

function initializeWorkingDirectoryTree(cwd: string) {
  fs.mkdirSync(path.join(cwd, 'by_id64'), { recursive: true });
  fs.mkdirSync(path.join(cwd, 'by_sector'), { recursive: true });
  fs.mkdirSync(path.join(cwd, 'by_name'), { recursive: true });
  fs.mkdirSync(path.join(cwd, 'index'), { recursive: true });
}

function seedInitialDirectoryIfEmpty(cwd: string) {
  const manifestPath = path.join(cwd, 'index', 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    return;
  }
  initializeWorkingDirectoryTree(cwd);
  fs.writeFileSync(path.join(cwd, 'systems_data.ndjson'), '');
  fs.writeFileSync(path.join(cwd, 'index', 'id64_offsets.bin'), Buffer.alloc(0));

  const state = { offset: 0, count: 0 };
  for (const sys of FALLBACK_SPANSH_SYSTEMS) {
    materializeSystemRecord(cwd, JSON.stringify(sys), 100, state);
  }

  const manifest = {
    filesystem_format: 'spansh-fs-native-v2',
    source_url: SPANSH_URL,
    working_directory: cwd,
    systems_indexed: state.count,
    total_uncompressed_bytes: state.offset,
    sector_grid_ly: 100.0,
    individual_files_materialized: true,
    last_synced_at: new Date().toISOString(),
    sync_mode: 'initial_seed'
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
}

function scanMaterializedDirectory(cwd: string) {
  const ndjsonPath = path.join(cwd, 'systems_data.ndjson');
  const manifestPath = path.join(cwd, 'index', 'manifest.json');
  const indexBinPath = path.join(cwd, 'index', 'id64_offsets.bin');

  let manifest: Record<string, unknown> = {};
  if (fs.existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    } catch {
      manifest = {};
    }
  }

  const systems: Array<Record<string, unknown>> = [];
  if (fs.existsSync(ndjsonPath)) {
    const content = fs.readFileSync(ndjsonPath, 'utf-8');
    const lines = content.split('\n').filter((l) => l.trim().length > 0);
    let runningOffset = 0;
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line);
        const id64 = BigInt(parsed.id64);
        const byteA = Number(id64 & 0xffn).toString(16).padStart(2, '0');
        const byteB = Number((id64 >> 8n) & 0xffn).toString(16).padStart(2, '0');
        const gx = Math.floor((parsed.coords?.x ?? 0) / 100) * 100;
        const gy = Math.floor((parsed.coords?.y ?? 0) / 100) * 100;
        const gz = Math.floor((parsed.coords?.z ?? 0) / 100) * 100;
        const safeName = sanitizeSystemFilename(parsed.name || 'Unknown');
        const prefix = safeName.slice(0, 2).toLowerCase() || '__';
        const byteLen = Buffer.byteLength(line, 'utf-8');

        systems.push({
          id64: String(parsed.id64),
          name: parsed.name,
          coords: parsed.coords,
          allegiance: parsed.allegiance || 'None',
          government: parsed.government || 'None',
          security: parsed.security || 'Unknown',
          primaryEconomy: parsed.primaryEconomy || 'None',
          population: parsed.population || 0,
          mainStar: parsed.mainStar || 'Unknown',
          date: parsed.date || '',
          bodiesCount: Array.isArray(parsed.bodies) ? parsed.bodies.length : 0,
          stationsCount: Array.isArray(parsed.stations) ? parsed.stations.length : 0,
          shardPath: `./by_id64/${byteA}/${byteB}/${parsed.id64}.json`,
          sectorPath: `./by_sector/x_${gx}_y_${gy}_z_${gz}/${safeName} [${parsed.id64}].json`,
          namePath: `./by_name/${prefix}/${safeName}.json`,
          byteOffset: runningOffset,
          byteLen,
          rawJson: line
        });
        runningOffset += byteLen + 1;
      } catch {
        // ignore malformed line
      }
    }
  }

  const indexSize = fs.existsSync(indexBinPath) ? fs.statSync(indexBinPath).size : 0;
  const ndjsonSize = fs.existsSync(ndjsonPath) ? fs.statSync(ndjsonPath).size : 0;

  return {
    cwd,
    manifest,
    stats: {
      systemsCount: systems.length,
      indexBinBytes: indexSize,
      ndjsonBytes: ndjsonSize,
      entrySizeBytes: 32
    },
    systems
  };
}

async function streamLiveSpanshSample(
  cwd: string,
  limit: number,
  sectorGridLy: number
): Promise<{ mode: string; count: number; bytes: number }> {
  initializeWorkingDirectoryTree(cwd);
  fs.writeFileSync(path.join(cwd, 'systems_data.ndjson'), '');
  fs.writeFileSync(path.join(cwd, 'index', 'id64_offsets.bin'), Buffer.alloc(0));

  const state = { offset: 0, count: 0 };

  return new Promise((resolve) => {
    const req = https.get(
      SPANSH_URL,
      {
        headers: {
          'User-Agent': 'spansh-fs-rust/0.2.0 (Native Filesystem Streamer)',
          Range: 'bytes=0-524288' // Stream first 512 KiB compressed chunk from live Spansh server
        },
        timeout: 7000
      },
      (res) => {
        if (!res.statusCode || res.statusCode >= 400) {
          res.destroy();
          for (const sys of FALLBACK_SPANSH_SYSTEMS.slice(0, limit)) {
            materializeSystemRecord(cwd, JSON.stringify(sys), sectorGridLy, state);
          }
          finishManifest('fallback_seed');
          return;
        }

        const gunzip = zlib.createGunzip();
        const rl = readline.createInterface({
          input: res.pipe(gunzip),
          crlfDelay: Infinity
        });

        let resolved = false;
        const done = (mode: string) => {
          if (resolved) return;
          resolved = true;
          try {
            rl.close();
            gunzip.destroy();
            res.destroy();
          } catch {
            // ignore stream close errors
          }
          if (state.count === 0) {
            for (const sys of FALLBACK_SPANSH_SYSTEMS.slice(0, limit)) {
              materializeSystemRecord(cwd, JSON.stringify(sys), sectorGridLy, state);
            }
            finishManifest('fallback_seed');
          } else {
            finishManifest(mode);
          }
        };

        rl.on('line', (line) => {
          if (resolved) return;
          const trimmed = line.trim();
          if (!trimmed || trimmed === '[' || trimmed === ']') return;
          const clean = trimmed.endsWith(',') ? trimmed.slice(0, -1).trim() : trimmed;
          if (clean.startsWith('{') && clean.endsWith('}')) {
            try {
              materializeSystemRecord(cwd, clean, sectorGridLy, state);
              if (state.count >= limit) {
                done('live_spansh_https_stream');
              }
            } catch {
              // skip partial record
            }
          }
        });

        rl.on('close', () => done('live_spansh_https_stream'));
        rl.on('error', () => done('live_spansh_https_stream'));
        gunzip.on('error', () => done('live_spansh_https_stream'));
        res.on('error', () => done('live_spansh_https_stream'));
      }
    );

    req.on('error', () => {
      for (const sys of FALLBACK_SPANSH_SYSTEMS.slice(0, limit)) {
        materializeSystemRecord(cwd, JSON.stringify(sys), sectorGridLy, state);
      }
      finishManifest('fallback_seed');
    });

    req.on('timeout', () => {
      req.destroy();
    });

    function finishManifest(mode: string) {
      const manifestPath = path.join(cwd, 'index', 'manifest.json');
      const manifest = {
        filesystem_format: 'spansh-fs-native-v2',
        source_url: SPANSH_URL,
        working_directory: cwd,
        systems_indexed: state.count,
        total_uncompressed_bytes: state.offset,
        sector_grid_ly: sectorGridLy,
        individual_files_materialized: true,
        last_synced_at: new Date().toISOString(),
        sync_mode: mode
      };
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
      resolve({ mode, count: state.count, bytes: state.offset });
    }
  });
}

async function startServer() {
  const app = express();
  app.use(express.json());

  const cwd = process.cwd();
  seedInitialDirectoryIfEmpty(cwd);

  // API: Return all pure Rust source files from the workspace
  app.get('/api/rust-sources', (_req, res) => {
    const files = [
      { path: 'Cargo.toml', description: 'Crate manifest, dependencies (flate2, serde_json, memmap2, fuser), and release LTO profile' },
      { path: 'src/main.rs', description: 'CLI entrypoint operating on std::env::current_dir() with sync, query, and FUSE mount subcommands' },
      { path: 'src/fs_engine.rs', description: '2-level hex-sharded native filesystem materializer and zero-copy MmapSystemStore reader' },
      { path: 'src/stream.rs', description: 'Streaming multi-member Gzip HTTP/file reader and NDJSON record slicer for systems.json.gz' },
      { path: 'src/models.rs', description: 'Zero-copy SpanshSystemBorrowed struct, 32-byte #[repr(C)] BinaryIndexEntry, and FNV-1a hasher' },
      { path: 'src/fuse_mount.rs', description: 'Userspace FUSE virtual filesystem driver mounting systems_data.ndjson into ./mount' }
    ];

    const loaded = files.map((f) => {
      const fullPath = path.join(cwd, f.path);
      const content = fs.existsSync(fullPath) ? fs.readFileSync(fullPath, 'utf-8') : '// File not found';
      return {
        ...f,
        content,
        lines: content.split('\n').length,
        bytes: Buffer.byteLength(content, 'utf-8')
      };
    });

    res.json({ cwd, files: loaded });
  });

  // API: Return current materialized filesystem state in the running directory
  app.get('/api/fs-state', (_req, res) => {
    const state = scanMaterializedDirectory(cwd);
    res.json(state);
  });

  // API: Stream records from https://downloads.spansh.co.uk/systems.json.gz into the running directory
  app.post('/api/fs-sync', async (req, res) => {
    const limit = Math.min(Math.max(Number(req.body?.limit) || 15, 1), 100);
    const sectorGridLy = Number(req.body?.sectorGridLy) || 100;
    const result = await streamLiveSpanshSample(cwd, limit, sectorGridLy);
    const state = scanMaterializedDirectory(cwd);
    res.json({ syncResult: result, state });
  });

  // API: Read any materialized file inside the running directory
  app.get('/api/fs-read', (req, res) => {
    const relPath = String(req.query.path || '');
    const normalized = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
    const targetPath = path.join(cwd, normalized);
    if (!targetPath.startsWith(cwd) || !fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
      res.status(404).json({ error: 'File not found in working directory' });
      return;
    }
    const content = fs.readFileSync(targetPath, 'utf-8');
    res.json({ path: relPath, absolutePath: targetPath, content });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(cwd, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[spansh-fs] Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
