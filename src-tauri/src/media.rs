use std::cell::RefCell;

use base64::Engine;
use serde::Serialize;
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession,
    GlobalSystemMediaTransportControlsSessionManager,
    GlobalSystemMediaTransportControlsSessionMediaProperties,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus,
};
use windows::Storage::Streams::DataReader;
use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};

struct ComGuard(bool);
impl ComGuard {
    fn enter() -> Self {
        Self(unsafe { CoInitializeEx(None, COINIT_MULTITHREADED).is_ok() })
    }
}
impl Drop for ComGuard {
    fn drop(&mut self) {
        if self.0 {
            unsafe {
                CoUninitialize();
            }
        }
    }
}

#[derive(Serialize, Clone, PartialEq, Eq)]
pub struct MediaInfo {
    pub title: String,
    pub artist: String,
    pub playing: bool,
    pub position_secs: Option<u64>,
    pub duration_secs: Option<u64>,
    pub thumbnail: Option<String>,
}

thread_local! {
    static SESSION_MANAGER: RefCell<Option<GlobalSystemMediaTransportControlsSessionManager>> =
        const { RefCell::new(None) };
    static THUMB_CACHE: RefCell<Option<(String, String, Option<String>, u8)>> =
        const { RefCell::new(None) };
}

fn get_manager() -> Option<GlobalSystemMediaTransportControlsSessionManager> {
    if let Some(cached) = SESSION_MANAGER.with(|cell| cell.borrow().clone()) {
        return Some(cached);
    }

    let _com = ComGuard::enter();
    let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .ok()?
        .get()
        .ok()?;

    SESSION_MANAGER.with(|cell| {
        *cell.borrow_mut() = Some(manager.clone());
    });
    Some(manager)
}

fn current_session() -> Option<GlobalSystemMediaTransportControlsSession> {
    get_manager()?.GetCurrentSession().ok()
}

fn read_thumbnail_data_url(
    props: &GlobalSystemMediaTransportControlsSessionMediaProperties,
) -> Option<String> {
    let thumb_ref = props.Thumbnail().ok()?;
    let stream = thumb_ref.OpenReadAsync().ok()?.get().ok()?;
    let size = stream.Size().ok()?;
    if size == 0 || size > 1_048_576 {
        return None;
    }
    let input = stream.GetInputStreamAt(0).ok()?;
    let reader = DataReader::CreateDataReader(&input).ok()?;
    let loaded = reader.LoadAsync(size as u32).ok()?.get().ok()? as usize;
    if loaded == 0 {
        return None;
    }
    let mut buf = vec![0u8; loaded];
    reader.ReadBytes(&mut buf).ok()?;

    let mime = if buf.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
        "image/png".to_string()
    } else if buf.starts_with(&[0xFF, 0xD8]) {
        "image/jpeg".to_string()
    } else if buf.len() >= 12 && &buf[0..4] == b"RIFF" && &buf[8..12] == b"WEBP" {
        "image/webp".to_string()
    } else {
        stream
            .ContentType()
            .ok()
            .map(|ct| ct.to_string())
            .filter(|ct| ct.starts_with("image/"))
            .unwrap_or_else(|| "image/png".to_string())
    };

    let b64 = base64::engine::general_purpose::STANDARD.encode(&buf);
    Some(format!("data:{};base64,{}", mime, b64))
}

pub fn read_media_info() -> Option<MediaInfo> {
    let session = current_session()?;
    let playback_info = session.GetPlaybackInfo().ok()?;
    let status = playback_info.PlaybackStatus().ok()?;

    if status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Closed {
        return None;
    }

    let props = session.TryGetMediaPropertiesAsync().ok()?.get().ok()?;
    let title = props.Title().ok()?.to_string().trim().to_string();
    if title.is_empty() {
        return None;
    }

    let artist = props
        .Artist()
        .ok()
        .map(|a| a.to_string().trim().to_string())
        .unwrap_or_default();

    let playing = status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing;

    let (position_secs, duration_secs) = session
        .GetTimelineProperties()
        .ok()
        .map(|tl| {
            let start = tl.StartTime().map(|t| t.Duration).unwrap_or(0);
            let end = tl.EndTime().map(|t| t.Duration).unwrap_or(0);
            let pos = tl.Position().map(|t| t.Duration).unwrap_or(0);
            let dur_ticks = (end - start).max(0) as u64;
            let pos_ticks = (pos - start).max(0) as u64;
            if dur_ticks >= 10_000_000 {
                (Some(pos_ticks / 10_000_000), Some(dur_ticks / 10_000_000))
            } else {
                (None, None)
            }
        })
        .unwrap_or((None, None));

    let cached = THUMB_CACHE.with(|cell| {
        if let Some((ct, ca, thumb, tries)) = cell.borrow().as_ref() {
            if ct == &title && ca == &artist && (thumb.is_some() || *tries >= 2) {
                return Some(thumb.clone());
            }
        }
        None
    });

    let thumbnail = match cached {
        Some(t) => t,
        None => {
            let fetched = read_thumbnail_data_url(&props);
            THUMB_CACHE.with(|cell| {
                let prev_tries = match cell.borrow().as_ref() {
                    Some((ct, ca, _, tries)) if ct == &title && ca == &artist => *tries,
                    _ => 0,
                };
                *cell.borrow_mut() = Some((
                    title.clone(),
                    artist.clone(),
                    fetched.clone(),
                    prev_tries.saturating_add(1),
                ));
            });
            fetched
        }
    };

    Some(MediaInfo {
        title,
        artist,
        playing,
        position_secs,
        duration_secs,
        thumbnail,
    })
}

pub fn media_control(action: &str) -> Result<Option<MediaInfo>, String> {
    let session = current_session().ok_or_else(|| "No active media session".to_string())?;

    let op = match action {
        "play_pause" => session.TryTogglePlayPauseAsync(),
        "next" => session.TrySkipNextAsync(),
        "prev" => session.TrySkipPreviousAsync(),
        other => return Err(format!("Unsupported media action: {other}")),
    };

    op.map_err(|e| format!("Media control failed: {e}"))?
        .get()
        .map_err(|e| format!("Media control wait failed: {e}"))?;

    Ok(read_media_info())
}
