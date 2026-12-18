use std::cell::RefCell;

use serde::Serialize;
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession,
    GlobalSystemMediaTransportControlsSessionManager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus,
};
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

#[derive(Serialize, Clone, PartialEq, Eq)]
pub struct MediaInfo {
    pub title: String,
    pub artist: String,
    pub playing: bool,
}

thread_local! {
    static SESSION_MANAGER: RefCell<Option<GlobalSystemMediaTransportControlsSessionManager>> =
        const { RefCell::new(None) };
}

fn get_manager() -> Option<GlobalSystemMediaTransportControlsSessionManager> {
    if let Some(cached) = SESSION_MANAGER.with(|cell| cell.borrow().clone()) {
        return Some(cached);
    }

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }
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

    Some(MediaInfo {
        title,
        artist,
        playing,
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
