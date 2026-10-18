import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Check,
  Download,
  FolderTree,
  HardDrive,
  Search,
  RefreshCw,
  FileCode,
  Database,
  Terminal,
  ChevronRight
} from 'lucide-react';

interface RustSourceFile {
  path: string;
  description: string;
  content: string;
  lines: number;
  bytes: number;
}

interface SystemEntry {
  id64: string;
  name: string;
  coords: { x: number; y: number; z: number };
  allegiance: string;
  government: string;
  security: string;
  primaryEconomy: string;
  population: number;
  mainStar: string;
  date: string;
  bodiesCount: number;
  stationsCount: number;
  shardPath: string;
  sectorPath: string;
  namePath: string;
  byteOffset: number;
  byteLen: number;
  rawJson: string;
}

interface FsStateResponse {
  cwd: string;
  manifest: {
    filesystem_format?: string;
    source_url?: string;
    working_directory?: string;
    systems_indexed?: number;
    total_uncompressed_bytes?: number;
    sector_grid_ly?: number;
    last_synced_at?: string;
    sync_mode?: string;
  };
  stats: {
    systemsCount: number;
    indexBinBytes: number;
    ndjsonBytes: number;
    entrySizeBytes: number;
  };
  systems: SystemEntry[];
}

export default function App() {
  const [activeSection, setActiveSection] = useState<'rust-code' | 'directory-tree' | 'index-inspector' | 'build-cli'>('rust-code');
  const [rustFiles, setRustFiles] = useState<RustSourceFile[]>([]);
  const [selectedRustPath, setSelectedRustPath] = useState<string>('src/main.rs');
  const [fsState, setFsState] = useState<FsStateResponse | null>(null);
  const [selectedSystemId, setSelectedSystemId] = useState<string>('');
  const [activePathType, setActivePathType] = useState<'shard' | 'sector' | 'name'>('shard');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [syncLimit, setSyncLimit] = useState<number>(25);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [copiedFile, setCopiedFile] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sourcesRes, stateRes] = await Promise.all([
        fetch('/api/rust-sources'),
        fetch('/api/fs-state')
      ]);
      if (sourcesRes.ok) {
        const sourcesData = await sourcesRes.json();
        setRustFiles(sourcesData.files || []);
      }
      if (stateRes.ok) {
        const stateData: FsStateResponse = await stateRes.json();
        setFsState(stateData);
        if (stateData.systems.length > 0 && !selectedSystemId) {
          setSelectedSystemId(stateData.systems[0].id64);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSyncStream = async () => {
    setIsSyncing(true);
    try {
      const res = await fetch('/api/fs-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ limit: syncLimit, sectorGridLy: 100 })
      });
      if (res.ok) {
        const data = await res.json();
        setFsState(data.state);
        if (data.state.systems.length > 0) {
          setSelectedSystemId(data.state.systems[0].id64);
        }
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCopyCode = (path: string, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedFile(path);
    setTimeout(() => setCopiedFile(null), 1800);
  };

  const handleDownloadCrateBundle = () => {
    const shLines: string[] = [
      '#!/usr/bin/env sh',
      '# Pure Rust spansh-fs Self-Extracting Crate Bundle',
      '# Run `sh install_spansh_fs.sh && cargo build --release` in your target directory',
      'set -e',
      'mkdir -p src',
      ''
    ];

    for (const file of rustFiles) {
      shLines.push(`cat << 'EOF_RUST_FILE' > ${file.path}`);
      shLines.push(file.content);
      shLines.push('EOF_RUST_FILE');
      shLines.push('');
    }

    shLines.push('echo "[spansh-fs] Rust crate extracted into $(pwd). Run: cargo run --release"');
    const blob = new Blob([shLines.join('\n')], { type: 'text/x-shellscript' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'install_spansh_fs_rust.sh';
    a.click();
    URL.revokeObjectURL(url);
  };

  const currentRustFile = useMemo(
    () => rustFiles.find((f) => f.path === selectedRustPath) || rustFiles[0],
    [rustFiles, selectedRustPath]
  );

  const filteredSystems = useMemo(() => {
    if (!fsState) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return fsState.systems;
    return fsState.systems.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.id64.includes(q) ||
        s.allegiance.toLowerCase().includes(q) ||
        s.shardPath.toLowerCase().includes(q)
    );
  }, [fsState, searchQuery]);

  const selectedSystem = useMemo(() => {
    if (!fsState || fsState.systems.length === 0) return null;
    return fsState.systems.find((s) => s.id64 === selectedSystemId) || fsState.systems[0];
  }, [fsState, selectedSystemId]);

  const formattedJson = useMemo(() => {
    if (!selectedSystem) return '';
    try {
      return JSON.stringify(JSON.parse(selectedSystem.rawJson), null, 2);
    } catch {
      return selectedSystem.rawJson;
    }
  }, [selectedSystem]);

  return (
    <div className="min-h-screen bg-[#0F172A] text-slate-100 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="flex items-center justify-between gap-8 px-6 py-4 border-b border-slate-800 bg-[#0F172A]">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveSection('rust-code');
          }}
          className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          spansh-fs
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
          <button
            onClick={() => setActiveSection('rust-code')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === 'rust-code' ? 'text-white underline underline-offset-8' : ''
            }`}
          >
            Rust Crate Source
          </button>
          <button
            onClick={() => setActiveSection('directory-tree')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === 'directory-tree' ? 'text-white underline underline-offset-8' : ''
            }`}
          >
            Working Directory Tree
          </button>
          <button
            onClick={() => setActiveSection('index-inspector')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === 'index-inspector' ? 'text-white underline underline-offset-8' : ''
            }`}
          >
            Mmap Binary Index
          </button>
          <button
            onClick={() => setActiveSection('build-cli')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === 'build-cli' ? 'text-white underline underline-offset-8' : ''
            }`}
          >
            Build & FUSE CLI
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={handleDownloadCrateBundle}
            className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 rounded-lg hover:bg-amber-500 transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Rust Crate (.sh)
          </button>
        </div>
      </header>

      {/* Workspace Body */}
      <div className="flex-1 flex flex-col lg:flex-row max-w-[1440px] w-full mx-auto">
        {/* Left Sidebar Navigation & Working Directory Telemetry */}
        <aside className="w-full lg:w-[280px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800 p-5 flex flex-col justify-between gap-6 bg-[#0F172A]">
          <div className="space-y-6">
            <div>
              <h1 className="text-base font-semibold text-white tracking-tight">
                Pure Rust Spansh Filesystem
              </h1>
              <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                Zero-Python, pure Rust (Edition 2021) streaming filesystem engine for{' '}
                <span className="font-mono text-slate-300">downloads.spansh.co.uk/systems.json.gz</span>{' '}
                materialized directly inside <span className="font-mono text-slate-300">std::env::current_dir()</span>.
              </p>
            </div>

            {/* Primary Mode Selector */}
            <div className="space-y-1">
              <div className="text-xs font-medium text-slate-400 pb-1.5">Workspace Views</div>
              <button
                onClick={() => setActiveSection('rust-code')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'rust-code'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <FileCode className="w-4 h-4 text-amber-500" />
                  Rust Source Files
                </span>
                <span className="font-mono text-slate-400">{rustFiles.length}</span>
              </button>

              <button
                onClick={() => setActiveSection('directory-tree')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'directory-tree'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <FolderTree className="w-4 h-4 text-amber-500" />
                  Materialized Directory
                </span>
                <span className="font-mono text-slate-400 tabular-nums">
                  {fsState?.stats.systemsCount ?? 0}
                </span>
              </button>

              <button
                onClick={() => setActiveSection('index-inspector')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'index-inspector'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Database className="w-4 h-4 text-amber-500" />
                  32-Byte Mmap Index
                </span>
                <span className="font-mono text-slate-400 tabular-nums">
                  {fsState?.stats.indexBinBytes ?? 0} B
                </span>
              </button>

              <button
                onClick={() => setActiveSection('build-cli')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'build-cli'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Terminal className="w-4 h-4 text-amber-500" />
                  Build & FUSE Mount
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
              </button>
            </div>

            {/* Live Stream Synchronizer into Current Working Directory */}
            <div className="pt-4 border-t border-slate-800 space-y-3">
              <div className="text-xs font-medium text-slate-300">
                Stream <span className="font-mono">systems.json.gz</span> to CWD
              </div>
              <div className="text-xs text-slate-400 leading-relaxed">
                Streams gzipped NDJSON records from Spansh and writes sharded paths into{' '}
                <span className="font-mono text-slate-200">{fsState?.cwd || '.'}</span>.
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="record-limit" className="text-xs text-slate-400 whitespace-nowrap">
                  Batch Limit:
                </label>
                <select
                  id="record-limit"
                  value={syncLimit}
                  onChange={(e) => setSyncLimit(Number(e.target.value))}
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-md px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                >
                  <option value={10}>10 systems</option>
                  <option value={25}>25 systems</option>
                  <option value={50}>50 systems</option>
                  <option value={100}>100 systems</option>
                </select>
              </div>
              <button
                onClick={handleSyncStream}
                disabled={isSyncing}
                className="w-full py-2 px-4 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white text-xs font-medium rounded-lg border border-slate-700 transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Streaming Gzip Chunk...' : 'Sync Stream into CWD'}
              </button>
            </div>
          </div>

          {/* Working Directory Metadata Summary */}
          <div className="pt-4 border-t border-slate-800 space-y-2 text-xs text-slate-400">
            <div className="flex items-center justify-between">
              <span>Running Directory</span>
              <span className="font-mono text-slate-200 truncate max-w-[140px]" title={fsState?.cwd}>
                {fsState?.cwd || '/'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>NDJSON Store</span>
              <span className="font-mono text-slate-200 tabular-nums">
                {((fsState?.stats.ndjsonBytes ?? 0) / 1024).toFixed(2)} KiB
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Binary Index</span>
              <span className="font-mono text-slate-200 tabular-nums">
                {fsState?.stats.indexBinBytes ?? 0} bytes
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Language Runtime</span>
              <span className="font-mono text-amber-400">100% Rust (2021)</span>
            </div>
          </div>
        </aside>

        {/* Main Viewport Canvas */}
        <main className="flex-1 p-6 lg:p-8 overflow-y-auto space-y-6">
          {/* Top Metrics Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-6 border-b border-slate-800">
            <div className="p-4 rounded-lg border border-slate-800 bg-[#1E293B]/50">
              <div className="text-xs text-slate-400">Target Archive Endpoint</div>
              <div className="mt-1 text-sm font-mono font-semibold text-white truncate">
                downloads.spansh.co.uk/systems.json.gz
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Multi-member Gzip stream · <span className="font-mono">flate2 + reqwest</span>
              </div>
            </div>

            <div className="p-4 rounded-lg border border-slate-800 bg-[#1E293B]/50">
              <div className="text-xs text-slate-400">Directory Sharding Geometry</div>
              <div className="mt-1 text-sm font-mono font-semibold text-white">
                ./by_id64/&lt;aa&gt;/&lt;bb&gt;/&lt;id64&gt;.json
              </div>
              <div className="mt-1 text-xs text-slate-400">
                65,536 hex buckets · Prevents inode exhaustion
              </div>
            </div>

            <div className="p-4 rounded-lg border border-slate-800 bg-[#1E293B]/50">
              <div className="text-xs text-slate-400">Materialized Systems in CWD</div>
              <div className="mt-1 text-lg font-mono font-semibold text-white tabular-nums">
                {fsState?.stats.systemsCount ?? 0} systems
              </div>
              <div className="mt-1 text-xs text-slate-400">
                <span className="font-mono tabular-nums">{fsState?.stats.ndjsonBytes ?? 0}</span> bytes in{' '}
                <span className="font-mono">systems_data.ndjson</span>
              </div>
            </div>

            <div className="p-4 rounded-lg border border-slate-800 bg-[#1E293B]/50">
              <div className="text-xs text-slate-400">O(1) Mmap Index Record Size</div>
              <div className="mt-1 text-lg font-mono font-semibold text-amber-400 tabular-nums">
                32 Bytes (#[repr(C)])
              </div>
              <div className="mt-1 text-xs text-slate-400">
                <span className="font-mono">id64 + offset + len + sector + fnv1a</span>
              </div>
            </div>
          </div>

          {/* VIEW 1: PURE RUST SOURCE CODE INSPECTOR */}
          {activeSection === 'rust-code' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-white">
                    01. Pure Rust Crate Architecture (Zero Python)
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Every file below is written strictly in Rust and resides in the workspace root directory.
                  </p>
                </div>

                {/* File Tabs */}
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
                  {rustFiles.map((file) => (
                    <button
                      key={file.path}
                      onClick={() => setSelectedRustPath(file.path)}
                      className={`px-3 py-1.5 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedRustPath === file.path
                          ? 'bg-amber-600 text-white font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {file.path}
                    </button>
                  ))}
                </div>
              </div>

              {currentRustFile && (
                <div className="rounded-lg border border-slate-800 bg-[#0B1120] overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-900/70">
                    <div className="flex items-center gap-2 text-xs text-slate-300">
                      <span className="font-mono font-semibold text-white">{currentRustFile.path}</span>
                      <span aria-hidden="true">·</span>
                      <span>{currentRustFile.description}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        {currentRustFile.lines} lines ({currentRustFile.bytes} B)
                      </span>
                    </div>

                    <button
                      onClick={() => handleCopyCode(currentRustFile.path, currentRustFile.content)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md border border-slate-700 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedFile === currentRustFile.path ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy Rust Source
                        </>
                      )}
                    </button>
                  </div>

                  <pre className="p-5 text-xs font-mono leading-relaxed text-slate-200 overflow-x-auto max-h-[620px]">
                    <code>{currentRustFile.content}</code>
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* VIEW 2: WORKING DIRECTORY TREE & SHARDED FILE INSPECTOR */}
          {activeSection === 'directory-tree' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-white">
                    02. Live Working Directory Filesystem Explorer
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Inspect the actual files materialized inside <span className="font-mono text-slate-300">{fsState?.cwd}</span> across{' '}
                    <span className="font-mono">./by_id64/</span>, <span className="font-mono">./by_sector/</span>, and{' '}
                    <span className="font-mono">./by_name/</span>.
                  </p>
                </div>

                {/* Search Input */}
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter by star name, id64, or shard..."
                    className="w-full pl-9 pr-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {loading ? (
                <div className="p-8 rounded-lg border border-slate-800 text-center text-xs text-slate-400">
                  Scanning working directory inodes...
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left 7 Columns: High-Density Sharded Inode Table */}
                  <div className="lg:col-span-7 rounded-lg border border-slate-800 overflow-hidden bg-[#1E293B]/30">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-900/60">
                      <span className="text-xs font-medium text-slate-300">
                        Materialized Star System Files ({filteredSystems.length})
                      </span>
                      <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-md border border-slate-800">
                        <button
                          onClick={() => setActivePathType('shard')}
                          className={`px-2 py-1 text-xs font-mono rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            activePathType === 'shard'
                              ? 'bg-slate-800 text-amber-400'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          ./by_id64
                        </button>
                        <button
                          onClick={() => setActivePathType('sector')}
                          className={`px-2 py-1 text-xs font-mono rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            activePathType === 'sector'
                              ? 'bg-slate-800 text-amber-400'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          ./by_sector
                        </button>
                        <button
                          onClick={() => setActivePathType('name')}
                          className={`px-2 py-1 text-xs font-mono rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            activePathType === 'name'
                              ? 'bg-slate-800 text-amber-400'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          ./by_name
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-800 text-xs text-slate-400 bg-slate-900/40">
                            <th className="py-2.5 px-3 font-medium">System Name</th>
                            <th className="py-2.5 px-3 font-medium">Relative Path in CWD</th>
                            <th className="py-2.5 px-3 font-medium text-right">Coords (LY)</th>
                            <th className="py-2.5 px-3 font-medium text-right">Size</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70 text-xs">
                          {filteredSystems.map((sys) => {
                            const isSelected = selectedSystem?.id64 === sys.id64;
                            const displayedPath =
                              activePathType === 'shard'
                                ? sys.shardPath
                                : activePathType === 'sector'
                                ? sys.sectorPath
                                : sys.namePath;
                            return (
                              <tr
                                key={sys.id64}
                                onClick={() => setSelectedSystemId(sys.id64)}
                                className={`cursor-pointer transition-colors ${
                                  isSelected
                                    ? 'bg-amber-500/10 text-white'
                                    : 'hover:bg-slate-800/50 text-slate-300'
                                }`}
                              >
                                <td className="py-2.5 px-3 font-medium whitespace-nowrap">
                                  <div className="text-white">{sys.name}</div>
                                  <div className="text-slate-400 font-mono text-[11px]">
                                    id64: {sys.id64}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 font-mono text-slate-300 truncate max-w-[230px]" title={displayedPath}>
                                  {displayedPath}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-right text-slate-400 tabular-nums whitespace-nowrap">
                                  {sys.coords.x.toFixed(1)}, {sys.coords.y.toFixed(1)}, {sys.coords.z.toFixed(1)}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-right text-slate-300 tabular-nums whitespace-nowrap">
                                  {sys.byteLen} B
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Right 5 Columns: Selected File Content on Disk */}
                  <div className="lg:col-span-5 rounded-lg border border-slate-800 bg-[#0B1120] overflow-hidden">
                    {selectedSystem ? (
                      <>
                        <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/70 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-white">
                              {selectedSystem.name}
                            </span>
                            <span className="text-xs font-mono text-amber-400 tabular-nums">
                              offset #{selectedSystem.byteOffset} · {selectedSystem.byteLen} bytes
                            </span>
                          </div>
                          <div className="text-xs font-mono text-slate-400 truncate">
                            {selectedSystem.shardPath}
                          </div>
                        </div>

                        <div className="p-4 border-b border-slate-800 grid grid-cols-2 gap-3 text-xs bg-slate-900/20">
                          <div>
                            <span className="text-slate-400">Main Star:</span>{' '}
                            <span className="text-slate-200">{selectedSystem.mainStar}</span>
                          </div>
                          <div>
                            <span className="text-slate-400">Allegiance:</span>{' '}
                            <span className="text-slate-200">{selectedSystem.allegiance}</span>
                          </div>
                          <div>
                            <span className="text-slate-400">Population:</span>{' '}
                            <span className="font-mono text-slate-200 tabular-nums">
                              {selectedSystem.population.toLocaleString()}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400">Bodies / Stations:</span>{' '}
                            <span className="font-mono text-slate-200 tabular-nums">
                              {selectedSystem.bodiesCount} / {selectedSystem.stationsCount}
                            </span>
                          </div>
                        </div>

                        <pre className="p-4 text-xs font-mono text-slate-200 overflow-x-auto max-h-[420px]">
                          <code>{formattedJson}</code>
                        </pre>
                      </>
                    ) : (
                      <div className="p-6 text-xs text-slate-400">
                        Select a star system row to inspect its materialized JSON file on disk.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* VIEW 3: 32-BYTE MMAP BINARY INDEX INSPECTOR */}
          {activeSection === 'index-inspector' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-white">
                  03. Memory-Mapped Binary Index (<span className="font-mono">./index/id64_offsets.bin</span>)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Each star system in <span className="font-mono">systems.json.gz</span> is indexed as a packed 32-byte{' '}
                  <span className="font-mono">#[repr(C)] BinaryIndexEntry</span> enabling zero-allocation{' '}
                  <span className="font-mono">memmap2::Mmap</span> lookups directly into{' '}
                  <span className="font-mono">./systems_data.ndjson</span>.
                </p>
              </div>

              <div className="rounded-lg border border-slate-800 overflow-hidden bg-[#1E293B]/30">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 text-xs text-slate-400 bg-slate-900/60">
                        <th className="py-2.5 px-4 font-medium">Slot</th>
                        <th className="py-2.5 px-4 font-medium">System Name</th>
                        <th className="py-2.5 px-4 font-medium text-right">id64 (u64 LE)</th>
                        <th className="py-2.5 px-4 font-medium text-right">byte_offset (u64 LE)</th>
                        <th className="py-2.5 px-4 font-medium text-right">byte_len (u32 LE)</th>
                        <th className="py-2.5 px-4 font-medium text-right">Hex Shard Bucket</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
                      {(fsState?.systems || []).map((sys, idx) => (
                        <tr key={sys.id64} className="hover:bg-slate-800/40 text-slate-300">
                          <td className="py-2.5 px-4 text-slate-400 tabular-nums">
                            #{idx} ({idx * 32}..{(idx + 1) * 32})
                          </td>
                          <td className="py-2.5 px-4 font-sans font-medium text-white">
                            {sys.name}
                          </td>
                          <td className="py-2.5 px-4 text-right text-amber-400 tabular-nums">
                            {sys.id64}
                          </td>
                          <td className="py-2.5 px-4 text-right text-slate-200 tabular-nums">
                            {sys.byteOffset}
                          </td>
                          <td className="py-2.5 px-4 text-right text-slate-200 tabular-nums">
                            {sys.byteLen} B
                          </td>
                          <td className="py-2.5 px-4 text-right text-slate-400">
                            {sys.shardPath}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 4: BUILD & FUSE CLI INSTRUCTIONS */}
          {activeSection === 'build-cli' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-white">
                  04. Compiling & Running <span className="font-mono">spansh-fs</span> in Any Directory
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  The Rust crate uses <span className="font-mono">std::env::current_dir()</span> so whichever directory you invoke the binary inside becomes the root of the native Spansh filesystem.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-5 rounded-lg border border-slate-800 bg-[#0B1120] space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <HardDrive className="w-4 h-4 text-amber-500" />
                    1. Native Sharded Materialization Mode
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Streams <span className="font-mono">https://downloads.spansh.co.uk/systems.json.gz</span> on the fly with constant ~2 MiB RAM and populates the running directory with 2-level hex-sharded JSON files and an O(1) mmap index.
                  </p>
                  <pre className="p-3.5 rounded bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200 overflow-x-auto">
{`# Build optimized native Rust binary (LTO fat, strip=true)
cargo build --release

# Run directly in your target directory (streams live from Spansh)
./target/release/spansh-fs

# Or materialize the first 100,000 star systems into $(pwd)
./target/release/spansh-fs sync --limit 100000

# O(1) mmap lookup by star system name or 64-bit id64
./target/release/spansh-fs query "Sol"
./target/release/spansh-fs query 10477373803`}
                  </pre>
                </div>

                <div className="p-5 rounded-lg border border-slate-800 bg-[#0B1120] space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Terminal className="w-4 h-4 text-amber-500" />
                    2. Kernel FUSE Virtual Mount Mode (--features fuse)
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Avoids creating millions of individual physical files by indexing <span className="font-mono">./systems_data.ndjson</span> once and mounting a virtual POSIX filesystem at <span className="font-mono">./mount</span> inside the running directory.
                  </p>
                  <pre className="p-3.5 rounded bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200 overflow-x-auto">
{`# Compile with optional FUSE driver enabled
cargo build --release --features fuse

# Index without individual file creation (fast contiguous log)
./target/release/spansh-fs sync --materialize-files=false

# Mount virtual filesystem into ./mount in current directory
./target/release/spansh-fs mount

# Read any system directly as a virtual POSIX file
cat ./mount/by_id64/10477373803.json`}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
