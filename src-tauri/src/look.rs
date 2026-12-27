// How the window itself looks. The app and its setup program both use this.
use tauri::window::{Color, Effect, EffectsBuilder};
use tauri::Theme;
use windows_sys::Win32::Graphics::Dwm::{
    DwmSetWindowAttribute, DWMWA_CAPTION_COLOR, DWMWA_TEXT_COLOR,
};

// Tells Windows to leave the title bar unpainted, so the blur shows through it.
const UNPAINTED: u32 = 0xFFFF_FFFE;

// Keeps the window itself in step with the interface: the title bar takes the
// background color, and with glassmorphism Windows blurs what is behind it all.
#[tauri::command]
pub fn set_look(window: tauri::WebviewWindow, glass: bool, color: String) -> Result<(), String> {
    let value = color
        .strip_prefix('#')
        .filter(|hex| hex.len() == 6)
        .and_then(|hex| u32::from_str_radix(hex, 16).ok())
        .ok_or("not a color")?;
    let [_, red, green, blue] = value.to_be_bytes();
    let light = red > 127;

    // Picks dark or light window buttons.
    window
        .set_theme(Some(if light { Theme::Light } else { Theme::Dark }))
        .map_err(|e| e.to_string())?;
    let shade = if light { 255 } else { 9 };
    let effects = glass.then(|| {
        EffectsBuilder::new()
            .effect(Effect::Acrylic)
            .color(Color(shade, shade, shade, 110))
            .build()
    });
    window.set_effects(effects).map_err(|e| e.to_string())?;

    // Windows wants these as blue, green, red.
    let caption = if glass {
        UNPAINTED
    } else {
        u32::from_le_bytes([red, green, blue, 0])
    };
    let text: u32 = if light { 0x0017_1717 } else { 0x00FA_FAFA };
    let handle = window.hwnd().map_err(|e| e.to_string())?.0 as _;
    for (attribute, painted) in [(DWMWA_CAPTION_COLOR, caption), (DWMWA_TEXT_COLOR, text)] {
        // Windows 10 has no such settings and keeps its own title bar.
        unsafe { DwmSetWindowAttribute(handle, attribute as u32, (&raw const painted).cast(), 4) };
    }
    Ok(())
}
