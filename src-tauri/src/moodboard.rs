//! Local-first JSON persistence & rich link preview fetcher for Pavilion Moodboard.
//! Stores all boards and embedded image data URLs atomically under %APPDATA%\PavilionSpace\moodboards\.

use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use serde::Serialize;
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::Command;

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Debug, Clone, Serialize)]
pub struct LinkPreview {
    pub url: String,
    pub title: String,
    pub site_name: String,
    pub image: Option<String>,
    pub favicon: Option<String>,
    pub is_youtube: bool,
}

fn boards_file_path() -> Result<PathBuf, String> {
    let base = std::env::var("APPDATA")
        .or_else(|_| std::env::var("LOCALAPPDATA"))
        .map_err(|_| "Could not resolve APPDATA directory".to_string())?;
    let dir = PathBuf::from(base).join("PavilionSpace").join("moodboards");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create moodboards dir: {e}"))?;
    Ok(dir.join("boards.json"))
}

pub fn load_boards() -> Option<String> {
    let path = boards_file_path().ok()?;
    fs::read_to_string(path).ok()
}

pub fn save_boards(data: &str) -> Result<(), String> {
    let path = boards_file_path()?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, data).map_err(|e| format!("Failed to write moodboards temp file: {e}"))?;
    fs::rename(&tmp, &path).map_err(|e| format!("Failed to replace moodboards file: {e}"))?;
    Ok(())
}

fn url_encode_minimal(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 2);
    for b in input.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{:02X}", b));
        }
    }
    out
}

fn extract_host_and_origin(url: &str) -> (String, String) {
    let rest = url
        .strip_prefix("https://")
        .or_else(|| url.strip_prefix("http://"))
        .unwrap_or(url);
    let scheme = if url.starts_with("http://") { "http" } else { "https" };
    let host_part = rest.split('/').next().unwrap_or(rest);
    let host = host_part.split('?').next().unwrap_or(host_part).split('#').next().unwrap_or(host_part);
    let clean_host = host.strip_prefix("www.").unwrap_or(host).to_string();
    (clean_host, format!("{scheme}://{host}"))
}

fn extract_youtube_id(url: &str) -> Option<String> {
    let lower = url.to_ascii_lowercase();
    if let Some(pos) = lower.find("youtu.be/") {
        let rest = &url[pos + 9..];
        let id: String = rest.chars().take_while(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').collect();
        if id.len() >= 6 {
            return Some(id);
        }
    }
    if lower.contains("youtube.com") {
        if let Some(pos) = lower.find("v=") {
            let rest = &url[pos + 2..];
            let id: String = rest.chars().take_while(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').collect();
            if id.len() >= 6 {
                return Some(id);
            }
        }
        if let Some(pos) = lower.find("/shorts/") {
            let rest = &url[pos + 8..];
            let id: String = rest.chars().take_while(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').collect();
            if id.len() >= 6 {
                return Some(id);
            }
        }
    }
    None
}

fn curl_get(url: &str, max_bytes: usize) -> Option<String> {
    let output = Command::new("curl.exe")
        .args([
            "-sL",
            "--proto",
            "=http,https",
            "--max-redirs",
            "5",
            "--max-time",
            "6",
            "--max-filesize",
            &max_bytes.to_string(),
            "-A",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            "--",
            url,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    if !output.status.success() || output.stdout.is_empty() {
        return None;
    }
    let slice = if output.stdout.len() > max_bytes {
        &output.stdout[..max_bytes]
    } else {
        &output.stdout[..]
    };
    Some(String::from_utf8_lossy(slice).into_owned())
}

fn decode_html_entities(s: &str) -> String {
    s.replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&#x27;", "'")
        .replace("&nbsp;", " ")
        .trim()
        .to_string()
}

fn extract_meta_content(html: &str, key: &str) -> Option<String> {
    let lower = html.to_ascii_lowercase();
    let needle_prop = format!("property=\"{key}\"");
    let needle_name = format!("name=\"{key}\"");
    let needle_prop_sq = format!("property='{key}'");
    let needle_name_sq = format!("name='{key}'");

    for needle in [&needle_prop, &needle_name, &needle_prop_sq, &needle_name_sq] {
        if let Some(idx) = lower.find(needle.as_str()) {
            let tag_start = lower[..idx].rfind('<').unwrap_or(idx);
            let mut tag_end = lower[idx..].find('>').map(|e| idx + e + 1).unwrap_or(html.len().min(idx + 400));
            while tag_end > tag_start && !html.is_char_boundary(tag_end) {
                tag_end -= 1;
            }
            let tag = &html[tag_start..tag_end];
            let tag_lower = tag.to_ascii_lowercase();
            for (c_key, quote) in [("content=\"", '"'), ("content='", '\'')] {
                if let Some(ci) = tag_lower.find(c_key) {
                    let val_start = ci + c_key.len();
                    if let Some(val_end) = tag[val_start..].find(quote) {
                        let val = decode_html_entities(&tag[val_start..val_start + val_end]);
                        if !val.is_empty() {
                            return Some(val);
                        }
                    }
                }
            }
        }
    }
    None
}

fn extract_title_tag(html: &str) -> Option<String> {
    let lower = html.to_ascii_lowercase();
    let start = lower.find("<title")?;
    let after_open = lower[start..].find('>')? + start + 1;
    let end = lower[after_open..].find("</title>")? + after_open;
    let title = decode_html_entities(&html[after_open..end]);
    if title.is_empty() { None } else { Some(title) }
}

fn resolve_url(maybe_rel: &str, origin: &str) -> String {
    let trimmed = maybe_rel.trim();
    if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        trimmed.to_string()
    } else if trimmed.starts_with("//") {
        format!("https:{trimmed}")
    } else if trimmed.starts_with('/') {
        format!("{origin}{trimmed}")
    } else {
        format!("{origin}/{trimmed}")
    }
}

pub fn fetch_link_preview(raw_url: &str) -> Result<LinkPreview, String> {
    let url = raw_url.trim();
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err("URL must start with http:// or https://".to_string());
    }
    let (host, origin) = extract_host_and_origin(url);
    let fallback_favicon = Some(format!("https://www.google.com/s2/favicons?sz=64&domain={}", url_encode_minimal(&host)));

    if let Some(yt_id) = extract_youtube_id(url) {
        let oembed_url = format!(
            "https://www.youtube.com/oembed?url={}&format=json",
            url_encode_minimal(url)
        );
        let mut title = format!("YouTube ({yt_id})");
        let mut image = Some(format!("https://i.ytimg.com/vi/{yt_id}/hqdefault.jpg"));
        if let Some(body) = curl_get(&oembed_url, 65_536) {
            if let Ok(json) = serde_json::from_str::<serde_json::Value>(&body) {
                if let Some(t) = json.get("title").and_then(|v| v.as_str()) {
                    if !t.trim().is_empty() {
                        title = t.trim().to_string();
                    }
                }
                if let Some(thumb) = json.get("thumbnail_url").and_then(|v| v.as_str()) {
                    if !thumb.trim().is_empty() {
                        image = Some(thumb.trim().to_string());
                    }
                }
            }
        }
        return Ok(LinkPreview {
            url: url.to_string(),
            title,
            site_name: "YouTube".to_string(),
            image,
            favicon: Some("https://www.youtube.com/favicon.ico".to_string()),
            is_youtube: true,
        });
    }

    let mut title = host.clone();
    let mut site_name = host.clone();
    let mut image = None;

    if let Some(html) = curl_get(url, 300_000) {
        if let Some(t) = extract_meta_content(&html, "og:title")
            .or_else(|| extract_meta_content(&html, "twitter:title"))
            .or_else(|| extract_title_tag(&html))
        {
            title = t;
        }
        if let Some(sn) = extract_meta_content(&html, "og:site_name") {
            site_name = sn;
        }
        if let Some(img) = extract_meta_content(&html, "og:image")
            .or_else(|| extract_meta_content(&html, "twitter:image"))
        {
            image = Some(resolve_url(&img, &origin));
        }
    }

    Ok(LinkPreview {
        url: url.to_string(),
        title,
        site_name,
        image,
        favicon: fallback_favicon,
        is_youtube: false,
    })
}

pub fn fetch_image_data_url(raw_url: &str) -> Result<String, String> {
    let url = raw_url.trim();
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err("Invalid image URL".to_string());
    }
    let output = Command::new("curl.exe")
        .args([
            "-sL",
            "--proto",
            "=http,https",
            "--max-redirs",
            "5",
            "--max-time",
            "6",
            "--max-filesize",
            "4194304",
            "-A",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            "--",
            url,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| e.to_string())?;
    if !output.status.success() || output.stdout.is_empty() {
        return Err("Failed to fetch image".to_string());
    }
    let bytes = &output.stdout;
    let mime = if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
        "image/png"
    } else if bytes.starts_with(b"RIFF") && bytes.len() > 12 && &bytes[8..12] == b"WEBP" {
        "image/webp"
    } else {
        "image/jpeg"
    };
    Ok(format!("data:{mime};base64,{}", BASE64.encode(bytes)))
}
