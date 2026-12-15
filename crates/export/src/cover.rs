//! Album art: what we accept, and how it is attached to the output.

use crate::{Error, Result};
use std::io::Read;
use std::path::Path;

/// Larger than this is almost certainly not cover art, and every player would load it with the tag.
pub const MAX_BYTES: u64 = 8 * 1024 * 1024;

/// Checks that `path` is a JPEG or PNG of a sensible size. ffmpeg would copy any file into the tag
/// as is, so a wrong pick (a .gif, a text file renamed .jpg) must be caught here.
pub fn check(path: &Path) -> Result<()> {
    let bad = |why: &str| Error::Cover(format!("{}: {why}", path.display()));
    let meta = std::fs::metadata(path).map_err(|e| bad(&e.to_string()))?;
    if !meta.is_file() {
        return Err(bad("not a file"));
    }
    if meta.len() > MAX_BYTES {
        return Err(bad("larger than 8 MB; use a smaller image"));
    }
    let mut head = [0u8; 8];
    let n = std::fs::File::open(path)
        .and_then(|mut f| f.read(&mut head))
        .map_err(|e| bad(&e.to_string()))?;
    let head = &head[..n];
    let jpeg = head.starts_with(&[0xFF, 0xD8, 0xFF]);
    let png = head.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]);
    if jpeg || png {
        Ok(())
    } else {
        Err(bad("only JPEG and PNG images can be used as cover art"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn file(bytes: &[u8]) -> (tempfile::TempDir, std::path::PathBuf) {
        let d = tempfile::tempdir().unwrap();
        let p = d.path().join("c.bin");
        std::fs::write(&p, bytes).unwrap();
        (d, p)
    }

    #[test]
    fn accepts_jpeg_and_png_by_content_not_by_name() {
        assert!(check(&file(&[0xFF, 0xD8, 0xFF, 0xE0, 0, 0]).1).is_ok());
        assert!(check(&file(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]).1).is_ok());
    }

    #[test]
    fn rejects_other_files_missing_files_and_huge_ones() {
        assert!(matches!(
            check(&file(b"GIF89a....").1),
            Err(Error::Cover(_))
        ));
        assert!(matches!(check(&file(b"").1), Err(Error::Cover(_))));
        assert!(matches!(
            check(Path::new("definitely/not/here.jpg")),
            Err(Error::Cover(_))
        ));
        let (_d, p) = file(&[0xFF, 0xD8, 0xFF]);
        std::fs::OpenOptions::new()
            .write(true)
            .open(&p)
            .unwrap()
            .set_len(MAX_BYTES + 1)
            .unwrap();
        assert!(matches!(check(&p), Err(Error::Cover(_))));
    }
}
