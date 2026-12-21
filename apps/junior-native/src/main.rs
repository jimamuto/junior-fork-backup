#![windows_subsystem = "windows"]
use gpui::{
    App, Bounds, Context, KeyBinding, Window, WindowBounds, WindowOptions, actions, div,
    prelude::*, px, rgb, size,
};
use raw_window_handle::{HasWindowHandle, RawWindowHandle};
use std::{
    io::{BufRead, BufReader},
    os::windows::process::CommandExt,
    path::PathBuf,
    process::{Command, Stdio},
};
use wry::{
    Rect, WebContext, WebView, WebViewBuilder,
    dpi::{LogicalPosition, LogicalSize},
};
const HOST: &str = "http://127.0.0.1:18573/";
actions!(junior, [FullScreen]);
struct Workspace {
    web: Option<WebView>,
    _context: WebContext,
    focus: gpui::FocusHandle,
}
fn bounds(w: &Window) -> Rect {
    let view = w.viewport_size();
    Rect {
        position: LogicalPosition::new(0., 0.).into(),
        size: LogicalSize::new(f32::from(view.width), f32::from(view.height).max(1.)).into(),
    }
}
fn drag_window(w: &Window) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetMessagePos, HTCAPTION, PostMessageW, WM_NCLBUTTONDOWN,
    };
    let Ok(handle) = HasWindowHandle::window_handle(w) else {
        return;
    };
    if let RawWindowHandle::Win32(win) = handle.as_raw() {
        // Forward a caption drag to the GPUI parent so Windows handles snapping.
        unsafe {
            PostMessageW(
                win.hwnd.get() as _,
                WM_NCLBUTTONDOWN,
                HTCAPTION as _,
                GetMessagePos() as _,
            );
        }
    }
}
fn session() -> String {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..");
    let profile = std::env::var_os("BOLTY_PROFILE")
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            let dir = root.join("windows-local");
            if dir.join("profile.dpapi").is_file() {
                dir
            } else {
                root.join("../local")
            }
        });
    if !profile.join("profile.dpapi").is_file() {
        return HOST.into();
    }
    let Ok(mut child) = Command::new("node")
        .arg(root.join("windows-local/open.mjs"))
        .arg("--native")
        .env("BOLTY_PROFILE", profile)
        .creation_flags(0x08000000)
        .stdout(Stdio::piped())
        .spawn()
    else {
        return HOST.into();
    };
    let mut line = String::new();
    if let Some(out) = child.stdout.take() {
        let _ = BufReader::new(out).read_line(&mut line);
    }
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    if line.starts_with("http://127.0.0.1:") {
        line.trim().to_owned()
    } else {
        HOST.into()
    }
}
impl Workspace {
    fn open(w: &mut Window, cx: &mut Context<Self>, url: String) -> Self {
        let focus = cx.focus_handle();
        w.focus(&focus, cx);
        let mut context = WebContext::new(
            std::env::var_os("LOCALAPPDATA").map(|s| PathBuf::from(s).join("Bolty/Workspace")),
        );
        let (tx, rx) = async_channel::bounded(8);
        let web = WebViewBuilder::new_with_web_context(&mut context)
            .with_bounds(bounds(w))
            .with_background_color((12, 12, 12, 255))
            .with_navigation_handler({
                let ticket = url.clone();
                move |dest| dest == ticket || dest.starts_with(HOST)
            })
            .with_initialization_script(concat!(
                r#"
 if (window===window.top && location.origin==="http://127.0.0.1:18573") {
   // Published server images can predate the desktop workspace stylesheet.
   document.addEventListener("DOMContentLoaded", () => {
     const style = document.createElement("style");
     style.textContent = `"#,
                include_str!("../../web/src/workspace-desktop.css"),
                include_str!("window.css"),
                r#"`;
     document.head.append(style);
   }, {once:true});
   window.addEventListener("keydown", e=>{
     if(e.key==="F11"){e.preventDefault();if(!e.repeat)window.ipc.postMessage("fullscreen")}
   },true)
 }
 "#,
            ))
            .with_initialization_script(include_str!("window.js"))
            .with_ipc_handler(move |request| {
                if request.uri().to_string().starts_with(HOST) {
                    let _ = tx.try_send(request.into_body());
                }
            })
            .with_url(url)
            .build_as_child(&*w)
            .map_err(|e| eprintln!("WebView2 failed: {e}"))
            .ok();
        cx.spawn_in(w, async move |_, cx| {
            while let Ok(command) = rx.recv().await {
                if cx
                    .update(|w, _| match command.as_str() {
                        "fullscreen" => w.toggle_fullscreen(),
                        "minimize" => w.minimize_window(),
                        "maximize" => w.zoom_window(),
                        "close" => w.remove_window(),
                        "drag" if !w.is_fullscreen() => drag_window(w),
                        _ => {}
                    })
                    .is_err()
                {
                    break;
                }
            }
        })
        .detach();
        cx.observe_window_bounds(w, |s, w, _| {
            if let Some(web) = &s.web {
                let _ = web.set_bounds(bounds(w));
            }
        })
        .detach();
        Self {
            web,
            _context: context,
            focus,
        }
    }
}
impl Render for Workspace {
    fn render(&mut self, _: &mut Window, _: &mut Context<Self>) -> impl IntoElement {
        div()
            .size_full()
            .bg(rgb(0x0b0b0b))
            .font_family("Segoe UI")
            .text_size(px(13.))
            .text_color(rgb(0xf4f4f4))
            .track_focus(&self.focus)
            .on_action(|_: &FullScreen, w, _| w.toggle_fullscreen())
            .when(self.web.is_none(), |d| {
                d.child(div().p(px(30.)).child(
                    "Unable to open the workspace. Check Microsoft Edge WebView2 and reopen Junior.",
                ))
            })
    }
}
fn main() {
    let url = session();
    gpui_platform::application().run(move |cx: &mut App| {
        cx.bind_keys([KeyBinding::new("f11", FullScreen, None)]);
        let initial = Bounds::centered(None, size(px(1160.), px(640.)), cx);
        cx.open_window(
            WindowOptions {
                titlebar: None,
                window_bounds: Some(WindowBounds::Maximized(initial)),
                window_min_size: Some(size(px(720.), px(480.))),
                ..Default::default()
            },
            move |w, cx| {
                w.set_window_title("Junior");
                cx.new(|cx| Workspace::open(w, cx, url))
            },
        )
        .detach_and_log_err(cx);
        cx.on_window_closed(|cx, _| {
            if cx.windows().is_empty() {
                cx.quit()
            }
        })
        .detach();
        cx.activate(true);
    });
}
