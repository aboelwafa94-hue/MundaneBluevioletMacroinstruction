Source: https://v2.tauri.app/blog/tauri-2.13/
Title: Announcing Tauri 2.13 | Tauri
Fetched: 2026-12-08T15:39:56.273Z

[Skip to content](https://v2.tauri.app/blog/tauri-2.13/#_top)

# Announcing Tauri 2.13

Dec 7, 2026

![Tony](https://v2.tauri.app/authors/tony.jpeg)

Tony

Tauri Development

**Tauri 2.13 is here!**

## GTK 0.19

[Section titled “GTK 0.19”](https://v2.tauri.app/blog/tauri-2.13/#gtk-019)

Finally, now that [gtk3-rs](https://github.com/gtk-rs/gtk3-rs) is maintained again and with our new MSRV policy,
we’re able to update the chain `gtk > glib` to fix the [Unsoundness in `Iterator` and `DoubleEndedIterator` impls for `glib::VariantStrIter`](https://github.com/advisories/GHSA-wrw7-89jp-8q8g) vulnerability.

We have also raised the MSRV to 1.92 to match this.

## New features

[Section titled “New features”](https://v2.tauri.app/blog/tauri-2.13/#new-features)

### `RunEvent::ActivityRequested` on Android

[Section titled “RunEvent::ActivityRequested on Android”](https://v2.tauri.app/blog/tauri-2.13/#runeventactivityrequested-on-android)

Added `RunEvent::ActivityRequested` on Android,
emitted when the system creates an activity that is not attached to a window,
for instance when the app is launched again while a foreground service kept its process alive.
Pass its `activity_id` to the new `WebviewWindowBuilder::activity_id` (or `WindowBuilder::activity_id`) to attach a window to that activity.

For example:

```
#[cfg_attr(mobile, tauri::mobile_entry_point)]

pub fn run() {

    tauri::Builder::default()

        .build(tauri::generate_context!())

        .unwrap()

        .run(|app, event| {

            #[cfg(target_os = "android")]

            if let tauri::RunEvent::ActivityRequested { activity_id, .. } = event {

                tauri::WebviewWindowBuilder::new(

                    app,

                    format!("activity-{activity_id}"),

                    tauri::WebviewUrl::default(),

                )

                .activity_id(activity_id)

                .build()

                .unwrap();

            }

        });

}
```

### `androidTauriProtocolHostname`

[Section titled “androidTauriProtocolHostname”](https://v2.tauri.app/blog/tauri-2.13/#androidtauriprotocolhostname)

Added `app > androidTauriProtocolHostname` config to serve the Android app from `https://<androidTauriProtocolHostname>` instead of `http(s)://tauri.localhost`,
so autofill services can link webview credentials to the app through Digital Asset Links.
The other custom protocols keep following `useHttpsScheme`.

### Pacman packaging on Arch Linux

[Section titled “Pacman packaging on Arch Linux”](https://v2.tauri.app/blog/tauri-2.13/#pacman-packaging-on-arch-linux)

Add the `pacman` bundle target for Arch Linux. It produces a `.tar.gz` archive with a `PKGBUILD` and `.SRCINFO` ready to be published to the AUR;
see `bundle > linux > pacman` for the package name (`<name>-bin` by default), release, dependencies, install script, changelog and source options. `bundle > licenseFile` is installed to `/usr/share/licenses/<pkgname>/`.

The `pacman` target is part of `"all"`, so Linux builds that bundle all targets now also produce the pacman package; list the targets explicitly in `bundle > targets` to opt out.

### Audio and video elements can now play `asset://` URLs on Linux

[Section titled “Audio and video elements can now play asset:// URLs on Linux”](https://v2.tauri.app/blog/tauri-2.13/#audio-and-video-elements-can-now-play-asset-urls-on-linux)

The `deb`, `rpm` and `pacman` bundles ship a GStreamer plugin in `/usr/lib/<productName>/gstreamer-1.0`, the `appimage` bundle includes it when `bundle > linux > appimage > bundleMediaFramework` is enabled,
and `tauri dev` downloads it to the tools directory, where development binaries load it from. The plugin is downloaded at bundle time.

The plugin is only used when `app > security > assetProtocol > enable` is set. It reads the requested file directly, so media playback is not restricted by `assetProtocol > scope`.

### `run_mobile_plugin_with_webview`

[Section titled “run\_mobile\_plugin\_with\_webview”](https://v2.tauri.app/blog/tauri-2.13/#run_mobile_plugin_with_webview)

Added `PluginHandle::run_mobile_plugin_with_webview` and `PluginHandle::run_mobile_plugin_with_webview_async` to run a mobile plugin command on behalf of a webview. The native plugin gets the `UIViewController` (iOS) or `Activity` (Android) hosting that webview through `invoke.viewController` / `invoke.activity`, and `invoke.isContextual` is set, so plugins can present UI using the calling webview’s controller or activity. If the webview is gone before the call reaches the native plugin, the call is rejected with the `ORIGIN_UNAVAILABLE` error code.

Plugins get the view controller or activity to present from with `Invoke.presentingViewController()` (iOS) and `Plugin.presentingActivity(invoke)` (Android): contextual calls get the calling one, or `nil`/`null` when the origin is unavailable. Without a webview context, these helpers preserve the existing behavior: iOS uses the controller of the most recently registered webview, and Android uses the activity the plugin was created with. The existing `run_mobile_plugin` APIs and plugin callbacks keep their current behavior.

On Android, `startActivityForResult` and `startIntentSenderForResult` launch contextual calls from the calling activity, rejecting with `RESULT_PENDING` while that activity already has a request of the same kind pending, and with `ORIGIN_UNAVAILABLE` if it is destroyed before the result arrives. Other calls keep using the existing launchers and callbacks.

### `MenuItemBuilder::handler`

[Section titled “MenuItemBuilder::handler”](https://v2.tauri.app/blog/tauri-2.13/#menuitembuilderhandler)

Add `handler` to `MenuItemBuilder`, `CheckMenuItemBuilder`, and `IconMenuItemBuilder` to register a callback when a menu item is activated.

For example:

```
MenuItemBuilder::new("item")

    .handler(|item, _event| {

        dbg!(item.text().unwrap());

    })

    .build(app)?;
```

This is similar to how the JavaScript API works and much more ergonomic than the `on_menu_event` API before.

## Notable changes

[Section titled “Notable changes”](https://v2.tauri.app/blog/tauri-2.13/#notable-changes)

- On Android, Tauri’s back callback is now enabled only while the webview can go back or a `back-button` listener is registered
so Android 16 and above can now play its predictive back-to-home animation.
- On Windows, link the Windows resource file, including the application manifest, into all targets of the package instead of only into binaries,
so tests that link Tauri no longer fail with `STATUS_ENTRYPOINT_NOT_FOUND`.

## Other changes

[Section titled “Other changes”](https://v2.tauri.app/blog/tauri-2.13/#other-changes)

[View all changes](https://v2.tauri.app/release/core/#213x)

[Announcing Tauri 2.12](https://v2.tauri.app/blog/tauri-2.12/)

* * *

[Support on Open Collective](https://opencollective.com/tauri) [Sponsor on GitHub](https://github.com/sponsors/tauri-apps)

© 2026 Tauri Contributors. CC-BY / MIT