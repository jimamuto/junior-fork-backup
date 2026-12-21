#![windows_subsystem = "windows"]
use gpui::{
    App, Bounds, Context, FontWeight, KeyBinding, Window, WindowBounds, WindowOptions, actions,
    div, prelude::*, px, rgb, size,
};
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
const BAR: f32 = 42.;
actions!(bolty, [FullScreen]);
struct Workspace {
    web: Option<WebView>,
    _context: WebContext,
    focus: gpui::FocusHandle,
}
fn bounds(w: &Window) -> Rect {
    let view = w.viewport_size();
    Rect {
        position: LogicalPosition::new(0., BAR).into(),
        size: LogicalSize::new(
            f32::from(view.width),
            (f32::from(view.height) - BAR).max(1.),
        )
        .into(),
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
        let (tx, rx) = async_channel::bounded(1);
        let web = WebViewBuilder::new_with_web_context(&mut context)
            .with_bounds(bounds(w))
            .with_background_color((12, 12, 12, 255))
            .with_navigation_handler({
                let ticket = url.clone();
                move |dest| dest == ticket || dest.starts_with(HOST)
            })
            .with_initialization_script(
                r#"
 if (window===window.top && location.origin==="http://127.0.0.1:18573") {
   window.addEventListener("keydown", e=>{
     if(e.key==="F11"){e.preventDefault();if(!e.repeat)window.ipc.postMessage("fullscreen")}
   },true)
 }
 "#,
            )
            .with_ipc_handler(move |request| {
                if request.body() == "fullscreen" {
                    let _ = tx.try_send(());
                }
            })
            .with_url(url)
            .build_as_child(&*w)
            .map_err(|e| eprintln!("WebView2 failed: {e}"))
            .ok();
        cx.spawn_in(w, async move |_, cx| {
            while rx.recv().await.is_ok() {
                if cx.update(|w, _| w.toggle_fullscreen()).is_err() {
                    break;
                }
            }
        })
        .detach();
        cx.observe_window_bounds(w, |s, w, cx| {
            if let Some(web) = &s.web {
                let _ = web.set_bounds(bounds(w));
            }
            cx.notify()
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
    fn render(&mut self, w: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let mut bar = div()
            .flex()
            .items_center()
            .w_full()
            .h(px(BAR))
            .px(px(14.))
            .gap(px(8.))
            .bg(rgb(0x141516))
            .border_b_1()
            .border_color(rgb(0x292a2c))
            .child(
                div()
                    .font_family("Segoe Fluent Icons")
                    .text_color(rgb(0xc3f67a))
                    .text_size(px(19.))
                    .child("\u{e945}"),
            )
            .child(
                div()
                    .font_weight(FontWeight::BOLD)
                    .text_size(px(16.))
                    .mr(px(14.))
                    .child("Bolty"),
            );
        for (id, icon, js) in [
            ("back", "\u{e72b}", "history.back()"),
            ("forward", "\u{e72a}", "history.forward()"),
            ("refresh", "\u{e72c}", "location.reload()"),
        ] {
            bar = bar.child(
                div()
                    .id(id)
                    .font_family("Segoe Fluent Icons")
                    .cursor_pointer()
                    .rounded(px(5.))
                    .p(px(6.))
                    .hover(|d| d.bg(rgb(0x303234)))
                    .on_click(cx.listener(move |s, _, _, _| {
                        if let Some(web) = &s.web {
                            let _ = web.evaluate_script(js);
                        }
                    }))
                    .child(icon),
            );
        }
        let full = w.is_fullscreen();
        bar = bar.child(div().flex_1()).child(
            div()
                .id("fullscreen")
                .flex()
                .items_center()
                .gap(px(9.))
                .px(px(9.))
                .py(px(5.))
                .cursor_pointer()
                .rounded(px(6.))
                .hover(|d| d.bg(rgb(0x303234)))
                .on_click(|_, w, _| w.toggle_fullscreen())
                .child(if full {
                    "Exit full screen"
                } else {
                    "Full screen"
                })
                .child(div().text_color(rgb(0xa1a3a5)).child("F11"))
                .child(div().font_family("Segoe Fluent Icons").child(if full {
                    "\u{e73f}"
                } else {
                    "\u{e740}"
                })),
        );
        div()
            .size_full()
            .bg(rgb(0x0b0b0b))
            .font_family("Segoe UI")
            .text_size(px(13.))
            .text_color(rgb(0xf4f4f4))
            .track_focus(&self.focus)
            .on_action(|_: &FullScreen, w, _| w.toggle_fullscreen())
            .child(bar)
            .when(self.web.is_none(), |d| {
                d.child(div().p(px(30.)).child(
                    "Unable to open the workspace. Check Microsoft Edge WebView2 and reopen Bolty.",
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
                window_bounds: Some(WindowBounds::Windowed(initial)),
                window_min_size: Some(size(px(720.), px(480.))),
                ..Default::default()
            },
            move |w, cx| {
                w.set_window_title("Bolty");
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
