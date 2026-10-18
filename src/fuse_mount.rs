//! Userspace FUSE Virtual Filesystem implementation (`--features fuse`)
//! Mounts `./systems_data.ndjson` and `./index/id64_offsets.bin` directly into `./mount/`
//! inside the running directory without creating millions of physical disk inodes.

#[cfg(feature = "fuse")]
pub mod fuse_impl {
    use crate::fs_engine::MmapSystemStore;
    use fuser::{
        FileAttr, FileType, Filesystem, MountOption, ReplyAttr, ReplyData, ReplyDirectory,
        ReplyEntry, Request,
    };
    use libc::ENOENT;
    use std::collections::HashMap;
    use std::ffi::OsStr;
    use std::path::Path;
    use std::time::{Duration, UNIX_EPOCH};

    const TTL: Duration = Duration::from_secs(3600);
    const ROOT_INO: u64 = 1;
    const BY_ID64_DIR_INO: u64 = 2;
    const README_INO: u64 = 3;
    const DYNAMIC_INO_BASE: u64 = 1000;

    pub struct SpanshFuseFs {
        store: MmapSystemStore,
        id64_to_idx: HashMap<u64, usize>,
    }

    impl SpanshFuseFs {
        pub fn new(store: MmapSystemStore) -> Self {
            let mut id64_to_idx = HashMap::with_capacity(store.len());
            for idx in 0..store.len() {
                if let Some(entry) = store.get_entry(idx) {
                    id64_to_idx.insert(entry.id64, idx);
                }
            }
            Self { store, id64_to_idx }
        }

        fn dir_attr(ino: u64) -> FileAttr {
            FileAttr {
                ino,
                size: 0,
                blocks: 0,
                atime: UNIX_EPOCH,
                mtime: UNIX_EPOCH,
                ctime: UNIX_EPOCH,
                crtime: UNIX_EPOCH,
                kind: FileType::Directory,
                perm: 0o755,
                nlink: 2,
                uid: 1000,
                gid: 1000,
                rdev: 0,
                flags: 0,
                blksize: 512,
            }
        }

        fn file_attr(ino: u64, size: u64) -> FileAttr {
            FileAttr {
                ino,
                size,
                blocks: (size + 511) / 512,
                atime: UNIX_EPOCH,
                mtime: UNIX_EPOCH,
                ctime: UNIX_EPOCH,
                crtime: UNIX_EPOCH,
                kind: FileType::RegularFile,
                perm: 0o444,
                nlink: 1,
                uid: 1000,
                gid: 1000,
                rdev: 0,
                flags: 0,
                blksize: 512,
            }
        }
    }

    impl Filesystem for SpanshFuseFs {
        fn lookup(&mut self, _req: &Request, parent: u64, name: &OsStr, reply: ReplyEntry) {
            let name_str = match name.to_str() {
                Some(s) => s,
                None => {
                    reply.error(ENOENT);
                    return;
                }
            };

            if parent == ROOT_INO {
                match name_str {
                    "by_id64" => reply.entry(&TTL, &Self::dir_attr(BY_ID64_DIR_INO), 0),
                    "README.txt" => reply.entry(&TTL, &Self::file_attr(README_INO, 128), 0),
                    _ => reply.error(ENOENT),
                }
            } else if parent == BY_ID64_DIR_INO {
                if let Some(id_str) = name_str.strip_suffix(".json") {
                    if let Ok(id64) = id_str.parse::<u64>() {
                        if let Some(&idx) = self.id64_to_idx.get(&id64) {
                            if let Some(entry) = self.store.get_entry(idx) {
                                let ino = DYNAMIC_INO_BASE + (idx as u64);
                                reply.entry(&TTL, &Self::file_attr(ino, entry.byte_len as u64), 0);
                                return;
                            }
                        }
                    }
                }
                reply.error(ENOENT);
            } else {
                reply.error(ENOENT);
            }
        }

        fn getattr(&mut self, _req: &Request, ino: u64, _fh: Option<u64>, reply: ReplyAttr) {
            match ino {
                ROOT_INO | BY_ID64_DIR_INO => reply.attr(&TTL, &Self::dir_attr(ino)),
                README_INO => reply.attr(&TTL, &Self::file_attr(README_INO, 128)),
                _ if ino >= DYNAMIC_INO_BASE => {
                    let idx = (ino - DYNAMIC_INO_BASE) as usize;
                    if let Some(entry) = self.store.get_entry(idx) {
                        reply.attr(&TTL, &Self::file_attr(ino, entry.byte_len as u64));
                    } else {
                        reply.error(ENOENT);
                    }
                }
                _ => reply.error(ENOENT),
            }
        }

        fn read(
            &mut self,
            _req: &Request,
            ino: u64,
            _fh: u64,
            offset: i64,
            size: u32,
            _flags: i32,
            _lock: Option<u64>,
            reply: ReplyData,
        ) {
            if ino >= DYNAMIC_INO_BASE {
                let idx = (ino - DYNAMIC_INO_BASE) as usize;
                if let Some(entry) = self.store.get_entry(idx) {
                    if let Some(payload) = self.store.read_payload(&entry) {
                        let start = (offset as usize).min(payload.len());
                        let end = (start + size as usize).min(payload.len());
                        reply.data(&payload[start..end]);
                        return;
                    }
                }
            }
            reply.error(ENOENT);
        }

        fn readdir(
            &mut self,
            _req: &Request,
            ino: u64,
            _fh: u64,
            offset: i64,
            mut reply: ReplyDirectory,
        ) {
            if ino == ROOT_INO {
                let entries = vec![
                    (ROOT_INO, FileType::Directory, "."),
                    (ROOT_INO, FileType::Directory, ".."),
                    (BY_ID64_DIR_INO, FileType::Directory, "by_id64"),
                    (README_INO, FileType::RegularFile, "README.txt"),
                ];
                for (i, (e_ino, kind, name)) in entries.into_iter().enumerate().skip(offset as usize) {
                    if reply.add(e_ino, (i + 1) as i64, kind, name) {
                        break;
                    }
                }
                reply.ok();
            } else if ino == BY_ID64_DIR_INO {
                for idx in (offset as usize)..self.store.len() {
                    if let Some(entry) = self.store.get_entry(idx) {
                        let file_ino = DYNAMIC_INO_BASE + (idx as u64);
                        let filename = format!("{}.json", entry.id64);
                        if reply.add(file_ino, (idx + 1) as i64, FileType::RegularFile, filename) {
                            break;
                        }
                    }
                }
                reply.ok();
            } else {
                reply.error(ENOENT);
            }
        }
    }

    pub fn mount_in_current_dir(root_dir: &Path) -> anyhow::Result<()> {
        let mountpoint = root_dir.join("mount");
        std::fs::create_dir_all(&mountpoint)?;
        let store = MmapSystemStore::open_in_directory(root_dir)?;
        let fs = SpanshFuseFs::new(store);
        let options = vec![
            MountOption::RO,
            MountOption::FSName("spansh-fs".to_string()),
            MountOption::AutoUnmount,
        ];
        fuser::mount2(fs, &mountpoint, &options)?;
        Ok(())
    }
}
