Source: https://github.com/chromium/pdfium
Title: GitHub - chromium/pdfium: The PDF library used by the Chromium project · GitHub
Fetched: 2026-12-08T15:57:42.412Z

[Skip to content](https://github.com/chromium/pdfium#start-of-content)

You signed in with another tab or window. [Reload](https://github.com/chromium/pdfium) to refresh your session.You signed out in another tab or window. [Reload](https://github.com/chromium/pdfium) to refresh your session.You switched accounts on another tab or window. [Reload](https://github.com/chromium/pdfium) to refresh your session.Dismiss alert

{{ message }}

This repository was archived by the owner on Aug 4, 2023. It is now read-only.


main

[**5550** Branches](https://github.com/chromium/pdfium/branches) [**1** Tag](https://github.com/chromium/pdfium/tags)

[Go to Branches page](https://github.com/chromium/pdfium/branches)[Go to Tags page](https://github.com/chromium/pdfium/tags)

Go to file

Code

Open more actions menu

## Latest commit

![Victor Hugo Vianna Silva](https://github.githubassets.com/images/gravatars/gravatar-user-420.png?size=40)![Pdfium LUCI CQ](https://github.githubassets.com/images/gravatars/gravatar-user-420.png?size=40)

Victor Hugo Vianna Silva

and

Pdfium LUCI CQ

[Roll build, clang and rust DEPS](https://github.com/chromium/pdfium/commit/a84323421e94f484faca52dd9d027934eba42ab8)

Open commit details

last yearNov 19, 2025

[a843234](https://github.com/chromium/pdfium/commit/a84323421e94f484faca52dd9d027934eba42ab8) · last yearNov 19, 2025

## History

[17,737 Commits](https://github.com/chromium/pdfium/commits/main/)

Open commit details

[View commit history for this file.](https://github.com/chromium/pdfium/commits/main/) 17,737 Commits

## Folders and files

| Name | Name | Last commit message | Last commit date |
| --- | --- | --- | --- |
| [build\_overrides](https://github.com/chromium/pdfium/tree/main/build_overrides "build_overrides") | [build\_overrides](https://github.com/chromium/pdfium/tree/main/build_overrides "build_overrides") | [\[rust png\] Support using Rust-based PNG codec in XFA implementation.](https://github.com/chromium/pdfium/commit/7f43fd79213bd3e56fb793f1059c89fe82134633 "[rust png] Support using Rust-based PNG codec in XFA implementation.  After this CL, if `pdf_use_skia && pdf_enable_rust_png` then the Rust-based PNG codec will be used in XFA implementation.  Bug: 444045690 Change-Id: Ia6ec12d0335b1fa74c278acc94973e97aaa30b60 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/135730 Commit-Queue: Łukasz Anforowicz <lukasza@google.com> Reviewed-by: Lei Zhang <thestig@chromium.org>") | last yearOct 31, 2025 |
| [constants](https://github.com/chromium/pdfium/tree/main/constants "constants") | [constants](https://github.com/chromium/pdfium/tree/main/constants "constants") | [Replace extern const with inline constexpr in //constants](https://github.com/chromium/pdfium/commit/1eb36c32e79a499ab0612b6be6006c563037bb3d "Replace extern const with inline constexpr in //constants  Follow modern practices and move a bunch of constants out of foo.cpp and into foo.h.  Change-Id: I49fab670e64ac82ff15761cf81d7789671aeb811 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/131310 Reviewed-by: Tom Sepez <tsepez@chromium.org> Commit-Queue: Lei Zhang <thestig@chromium.org>") | last yearMay 5, 2025 |
| [core](https://github.com/chromium/pdfium/tree/main/core "core") | [core](https://github.com/chromium/pdfium/tree/main/core "core") | [Update CFX\_Face::Open() Callers in CFPF\_SkiaFontMgr](https://github.com/chromium/pdfium/commit/59d8a31bf63078f912cb48d27af38e8eb831d23a "Update CFX_Face::Open() Callers in CFPF_SkiaFontMgr  This CL creates a new function CFX_Face::OpenFromFilePath() which constructs FT_Open_Args which is called in CFPF_SkiaFontMgr. This is done to avoid arg construction in the Callee and is a continuation of the effort to consolidate CFX_Face::Open() Callers and eventually make the previously mentioned method private.  Bug: 459848480 Change-Id: Ieeeccb66342a34b6c5826927ce6016449e93dcca Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/138250 Reviewed-by: Tom Sepez <tsepez@chromium.org> Commit-Queue: Lei Zhang <thestig@chromium.org> Reviewed-by: Lei Zhang <thestig@chromium.org>") | last yearNov 18, 2025 |
| [docs](https://github.com/chromium/pdfium/tree/main/docs "docs") | [docs](https://github.com/chromium/pdfium/tree/main/docs "docs") | [Use shared //third\_party/libpng dependency](https://github.com/chromium/pdfium/commit/e66603249a8a1ba0847c035821c9f1e94dcf0487 "Use shared //third_party/libpng dependency  Uses //third_party/libpng for the libpng dependency, instead of PDFium's private copy in //third_party/libpng16.  Bug: chromium:1130821 Change-Id: I749843df3f94363e20c14755e8b711c74b57acd5 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/101311 Commit-Queue: K. Moon <kmoon@chromium.org> Reviewed-by: Lei Zhang <thestig@chromium.org>") | 4 years agoNov 15, 2022 |
| [fpdfsdk](https://github.com/chromium/pdfium/tree/main/fpdfsdk "fpdfsdk") | [fpdfsdk](https://github.com/chromium/pdfium/tree/main/fpdfsdk "fpdfsdk") | [Add FPDF\_SYSFONTINFO version 2 for per-request font matching](https://github.com/chromium/pdfium/commit/c2e74df913f0ceb04faaf460b19ad688544b981f "Add FPDF_SYSFONTINFO version 2 for per-request font matching  This change adds support for version 2 of the FPDF_SYSFONTINFO interface, which enables per-request font matching instead of upfront font enumeration.  Bug: 449573621 Change-Id: I794d9d092219ce8ee7a94f977a9be69415c98d7d Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/136690 Reviewed-by: Lei Zhang <thestig@chromium.org> Reviewed-by: Nicolás Peña <npm@chromium.org> Commit-Queue: Lei Zhang <thestig@chromium.org>") | last yearNov 14, 2025 |
| [fxbarcode](https://github.com/chromium/pdfium/tree/main/fxbarcode "fxbarcode") | [fxbarcode](https://github.com/chromium/pdfium/tree/main/fxbarcode "fxbarcode") | [Fix UNSAFE\_TODO() in BC\_OnedCode128Writer\_unittest.cpp.](https://github.com/chromium/pdfium/commit/fd17f2f5f3d604a43c7c7273f9abb3577e108755 "Fix UNSAFE_TODO() in BC_OnedCode128Writer_unittest.cpp.  Apply first() to a deduced span rather than using two-arg constructor.  Change-Id: Id9882b0f0ed03bdc406a7e1851907468609343bd Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/133292 Commit-Queue: Tom Sepez <tsepez@chromium.org> Reviewed-by: Lei Zhang <thestig@chromium.org>") | last yearJun 16, 2025 |
| [fxjs](https://github.com/chromium/pdfium/tree/main/fxjs "fxjs") | [fxjs](https://github.com/chromium/pdfium/tree/main/fxjs "fxjs") | [Rename "iIndex" instances to "index"](https://github.com/chromium/pdfium/commit/0f689aaa20dfea04ff6ae8eee4db33f62912a2f7 "Rename \"iIndex\" instances to \"index\"  Mass rename a common variable name to follow Google C++ style via search and replace. Also rename \"iIndexFoo\" to \"index_foo\" or \"foo_index\", depending on which seems to read better.  Bug: 42271580 Change-Id: Iab04a0c52a4c03e35bd70067b550b8caccc0d6c8 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/137750 Commit-Queue: Lei Zhang <thestig@chromium.org> Reviewed-by: Tom Sepez <tsepez@chromium.org>") | last yearNov 7, 2025 |
| [infra](https://github.com/chromium/pdfium/tree/main/infra "infra") | [infra](https://github.com/chromium/pdfium/tree/main/infra "infra") | [Add checks for non-inclusive words in PRESUBMIT.py:ChecksCommon()](https://github.com/chromium/pdfium/commit/7f255778814c02851724b2c88743f94bdd1f7121 "Add checks for non-inclusive words in PRESUBMIT.py:ChecksCommon()  pdfium runs the checks with Tricium via pdfium_analysis. - https://source.chromium.org/chromium/infra/infra_superproject/+/main:build/recipes/recipes/pdfium_analysis.py;l=60  However, Tricium is going to be deprecated by EOY 2024. This CL adds the equivalent checks to the PRESUBMIT.py so that the Tricium analyzer can be removed from pdfium_analysis. - https://source.chromium.org/chromium/chromium/tools/depot_tools/+/main:presubmit_canned_checks.py;l=2518-2536;drc=0bc7c4832e4f2d453e4826c9a2e1197e11bd6ec7  Change-Id: I7d60c8b68dd54effd452c44735e471f2638b1c36 Bug: 369701326 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/124870 Commit-Queue: Lei Zhang <thestig@chromium.org> Reviewed-by: Lei Zhang <thestig@chromium.org>") | 2 years agoOct 4, 2024 |
| [public](https://github.com/chromium/pdfium/tree/main/public "public") | [public](https://github.com/chromium/pdfium/tree/main/public "public") | [Add FPDF\_SYSFONTINFO version 2 for per-request font matching](https://github.com/chromium/pdfium/commit/c2e74df913f0ceb04faaf460b19ad688544b981f "Add FPDF_SYSFONTINFO version 2 for per-request font matching  This change adds support for version 2 of the FPDF_SYSFONTINFO interface, which enables per-request font matching instead of upfront font enumeration.  Bug: 449573621 Change-Id: I794d9d092219ce8ee7a94f977a9be69415c98d7d Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/136690 Reviewed-by: Lei Zhang <thestig@chromium.org> Reviewed-by: Nicolás Peña <npm@chromium.org> Commit-Queue: Lei Zhang <thestig@chromium.org>") | last yearNov 14, 2025 |
| [samples](https://github.com/chromium/pdfium/tree/main/samples "samples") | [samples](https://github.com/chromium/pdfium/tree/main/samples "samples") | [Move pdfium\_test.cc from samples/ to testing/](https://github.com/chromium/pdfium/commit/7c7b4c704a33bb8d281551c70f2f157b4125e5c3 "Move pdfium_test.cc from samples/ to testing/  Allow future use of non-public APIs in the test programs. Also, this has become far too complex to serve as a useful sample.  Fixed: pdfium:1895 Change-Id: I8ff3113a4aebbaf24d1cbcc46746c37436f46dbb Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/118911 Reviewed-by: Thomas Sepez <tsepez@google.com> Commit-Queue: Lei Zhang <thestig@chromium.org> Reviewed-by: Lei Zhang <thestig@chromium.org>") | 2 years agoMay 9, 2024 |
| [skia](https://github.com/chromium/pdfium/tree/main/skia "skia") | [skia](https://github.com/chromium/pdfium/tree/main/skia "skia") | [Roll build, third\_party/rust, clang, and tools/rust](https://github.com/chromium/pdfium/commit/b3b74b1d18f1d21cfb7c2e1cf32fc8083fbaa2be "Roll build, third_party/rust, clang, and tools/rust  Update Skia font dependency versions to match http://crrev.com/1522294. Then roll.  Roll build/ f6b5f3e89..8c2e4caf4 (113 commits)  https://chromium.googlesource.com/chromium/src/build.git/+log/f6b5f3e896ae..8c2e4caf42ac  Created with:   roll-dep build   Roll third_party/rust/ ea2d1926a..84c4bbe80 (83 commits)  https://chromium.googlesource.com/chromium/src/third_party/rust/+log/ea2d1926aaa5..84c4bbe80381  Created with:   roll-dep third_party/rust   Roll tools/clang/ d2182ae5c..b82de5de2 (19 commits)  https://chromium.googlesource.com/chromium/src/tools/clang/+log/d2182ae5ccb9..b82de5de2691  Roll clang+rust llvmorg-22-init-8940-g4d4cb757-1:llvmorg-22-init-12326-g8a5f1533-1  Created with:   roll-dep tools/clang   Roll tools/rust/ 0eaaeed1c..f75012ad3 (5 commits)  https://chromium.googlesource.com/chromium/src/tools/rust/+log/0eaaeed1ca50..f75012ad317e  Created with:   roll-dep tools/rust  Change-Id: I6dd3cf3101c8f517b5486a425bfa851099b9ec12 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/137471 Commit-Queue: Lei Zhang <thestig@chromium.org> Auto-Submit: Andy Phan <andyphan@chromium.org> Reviewed-by: Lei Zhang <thestig@chromium.org>") | last yearNov 4, 2025 |
| [testing](https://github.com/chromium/pdfium/tree/main/testing "testing") | [testing](https://github.com/chromium/pdfium/tree/main/testing "testing") | [Overwrite the timezone for JS/pixel/corpus tests on Linux](https://github.com/chromium/pdfium/commit/21a5abba11669e5c1ebb28babccaee6108045583 "Overwrite the timezone for JS/pixel/corpus tests on Linux  Set the TZ environment variable in test_runner.py, so all test suites that use it run tests in the same TZ. Use America/Los_Angeles, AKA PST/PDT, as that is what the existing test expectations assume.  For now, just do this on Linux, since that is the platform currently failing the continuous build. Whereas trying to do this on Windows seems to have the opposite effect and actually triggers the issue.  Bug: 461544934 Change-Id: I7ed7e02fe14b1440cb45e15e66d9ba4d3212c0fb Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/138410 Reviewed-by: Tom Sepez <tsepez@chromium.org> Commit-Queue: Lei Zhang <thestig@chromium.org>") | last yearNov 18, 2025 |
| [third\_party](https://github.com/chromium/pdfium/tree/main/third_party "third_party") | [third\_party](https://github.com/chromium/pdfium/tree/main/third_party "third_party") | [Roll third\_party/freetype/src/ 36f917cc6..fc9cc5038 (17 commits)](https://github.com/chromium/pdfium/commit/450290147eccf04cd35620f22b4d25464b529e33 "Roll third_party/freetype/src/ 36f917cc6..fc9cc5038 (17 commits)  https://chromium.googlesource.com/chromium/src/third_party/freetype2.git/+log/36f917cc6ac8..fc9cc5038e05  Created with:   roll-dep third_party/freetype/src  Change-Id: Ib6c243eaf8ab058dbabefa6a01fd209b4feb5872 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/137890 Commit-Queue: Andy Phan <andyphan@chromium.org> Reviewed-by: Lei Zhang <thestig@chromium.org>") | last yearNov 10, 2025 |
| [tools](https://github.com/chromium/pdfium/tree/main/tools "tools") | [tools](https://github.com/chromium/pdfium/tree/main/tools "tools") | [Keep ubsan ignorelist.txt to use regex](https://github.com/chromium/pdfium/commit/f6fc06e8e46f4278f42c918ffe359ee2783d9da7 "Keep ubsan ignorelist.txt to use regex  Add \"#!special-case-list-v1\" in the file to use regex, otherwise it will use glob.  Bug: chromium:1515966 Change-Id: Idd7dd320695331fb33d5e80cbd627bc49be0cb3a Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/115430 Auto-Submit: Zequan Wu <zequanwu@google.com> Commit-Queue: Lei Zhang <thestig@chromium.org> Reviewed-by: Nigi <nigi@chromium.org>") | 2 years agoJan 16, 2024 |
| [xfa](https://github.com/chromium/pdfium/tree/main/xfa "xfa") | [xfa](https://github.com/chromium/pdfium/tree/main/xfa "xfa") | [Remove CFX\_Face::GetRec() callers from CFGAS\_FontMgr](https://github.com/chromium/pdfium/commit/99e950ba7e4671486df54c9fc7adf0fff424bd14 "Remove CFX_Face::GetRec() callers from CFGAS_FontMgr  Rewrite code that access struct FT_FaceRec_ fields directly.  1) Call CFX_Face::GetFamilyName() instead of accessing family_name. 2) Change CFGAS_FontMgr::RegisterFaces() to tell RegisterFace() the    face index, instead of retrieving the same value from face_index. 3) Add CFX_Face::GetNumFaces() to encapsulate the code that accesses    num_faces.  Bug: 460068801 Change-Id: I2b79ee6d13fb4ef76adf07e60a58ea8690b39d46 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/138172 Reviewed-by: Tom Sepez <tsepez@chromium.org> Commit-Queue: Lei Zhang <thestig@chromium.org>") | last yearNov 12, 2025 |
| [.clang-format](https://github.com/chromium/pdfium/blob/main/.clang-format ".clang-format") | [.clang-format](https://github.com/chromium/pdfium/blob/main/.clang-format ".clang-format") | [Remove TODO about upstreaming InsertBraces to Chromium clang-format](https://github.com/chromium/pdfium/commit/ae7d47693524cccc4ccbc3ae1214f7817d781494 "Remove TODO about upstreaming InsertBraces to Chromium clang-format  It looks like we're not gonna be able to upstream this anyway (https://crbug.com/40247920#comment20), so remove the TODO.  Bug: 40247920 Change-Id: If7e77f0364c008fb3c844481045838b4c5cec707 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/132290 Reviewed-by: Lei Zhang <thestig@chromium.org> Commit-Queue: Lei Zhang <thestig@chromium.org>") | last yearMay 22, 2025 |
| [.gitattributes](https://github.com/chromium/pdfium/blob/main/.gitattributes ".gitattributes") | [.gitattributes](https://github.com/chromium/pdfium/blob/main/.gitattributes ".gitattributes") | [Force LF line ending for the AUTHORS file](https://github.com/chromium/pdfium/commit/ba6031ad980ca72ff32fcb74acc9c1bce6a6762a "Force LF line ending for the AUTHORS file  Also sort the list using ASCII sort.  Change-Id: Iff92e6039d00e51afbed2d3f94784cfbae186ac7 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/116734 Commit-Queue: Lei Zhang <thestig@chromium.org> Reviewed-by: Thomas Sepez <tsepez@google.com> Reviewed-by: Tom Sepez <tsepez@chromium.org>") | 2 years agoFeb 16, 2024 |
| [.gitignore](https://github.com/chromium/pdfium/blob/main/.gitignore ".gitignore") | [.gitignore](https://github.com/chromium/pdfium/blob/main/.gitignore ".gitignore") | [Remove reference to third\_party/instrumented\_libraries](https://github.com/chromium/pdfium/commit/06df1a2952ab69bdf0a59ce10703e1240a888704 "Remove reference to third_party/instrumented_libraries  It has been replaced with /third_party/instrumented_libs.  Change-Id: I4b8e792e6417fa6587ad692613b2904b5b5bffe7 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/137794 Auto-Submit: Lei Zhang <thestig@chromium.org> Commit-Queue: Lei Zhang <thestig@chromium.org> Commit-Queue: Tom Sepez <tsepez@chromium.org> Reviewed-by: Tom Sepez <tsepez@chromium.org>") | last yearNov 7, 2025 |
| [.gn](https://github.com/chromium/pdfium/blob/main/.gn ".gn") | [.gn](https://github.com/chromium/pdfium/blob/main/.gn ".gn") | [Roll abseil, build, buildtools, libc++/src, and rust](https://github.com/chromium/pdfium/commit/7108af3841477d615447cc919a23d6f9584ab7ce "Roll abseil, build, buildtools, libc++/src, and rust  Set the macOS SDK min version, since the latest build roll expects SDK version 15.x but PDFium bots only have version 14.x.  Add DEPS entries for llvmobjdump, which is needed to successfully compile with the new rolls.  Roll third_party/abseil-cpp/ 0c63301c7..cae4b6a39 (11 commits)  https://chromium.googlesource.com/chromium/src/third_party/abseil-cpp.git/+log/0c63301c7ef3..cae4b6a3990e  Created with:   roll-dep third_party/abseil-cpp  Roll build/ 328089ed5..777cde7d7 (172 commits)  https://chromium.googlesource.com/chromium/src/build.git/+log/328089ed5e07..777cde7d7982  Created with:   roll-dep build  Roll buildtools/ c618f33e1..5f058f2af (33 commits)  https://chromium.googlesource.com/chromium/src/buildtools.git/+log/c618f33e12dd..5f058f2af10c  Created with:   roll-dep buildtools  Roll third_party/libc++/src/ a01c02c9d..7a36df3ac (135 commits)  https://chromium.googlesource.com/external/github.com/llvm/llvm-project/libcxx.git/+log/a01c02c9d4ac..7a36df3acb83  Created with:   roll-dep third_party/libc++/src  Roll tools/rust/ 11d67ba32..c52b68f9d (4 commits)  https://chromium.googlesource.com/chromium/src/tools/rust/+log/11d67ba3289d..c52b68f9dc69  Roll rust llvmorg-21-init-11777-gfd3fecfc : llvmorg-21-init-16348-gbd809ffb  Created with:   roll-dep tools/rust  Change-Id: I9d471afacce3a1b745b907c6422541f82ad8dbb6 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/133974 Reviewed-by: Lei Zhang <thestig@chromium.org> Commit-Queue: Andy Phan <andyphan@chromium.org> Commit-Queue: Lei Zhang <thestig@chromium.org>") | last yearJul 24, 2025 |
| [.style.yapf](https://github.com/chromium/pdfium/blob/main/.style.yapf ".style.yapf") | [.style.yapf](https://github.com/chromium/pdfium/blob/main/.style.yapf ".style.yapf") | [Update yapf style from "chromium" to "yapf"](https://github.com/chromium/pdfium/commit/96aa3bff602a34cf7d0240df6bc5e35f4988c4ca "Update yapf style from \"chromium\" to \"yapf\"  yapf v0.30.0 renamed \"chromium\" style to \"yapf\".  Bug: chromium:1306598 Change-Id: I2506226d92674639cbb9e27adfc281eb27096112 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/104030 Commit-Queue: Lei Zhang <thestig@chromium.org> Auto-Submit: Thiago Perrotta <tperrotta@google.com> Reviewed-by: Lei Zhang <thestig@chromium.org>") | 3 years agoFeb 24, 2023 |
| [.vpython3](https://github.com/chromium/pdfium/blob/main/.vpython3 ".vpython3") | [.vpython3](https://github.com/chromium/pdfium/blob/main/.vpython3 ".vpython3") | [Upgrade vpython3 and wheels](https://github.com/chromium/pdfium/commit/d82c698a1697501a6a3345858b41402a14840306 "Upgrade vpython3 and wheels  Upgrade vpython3 from 3.8 to 3.11. Update all the wheels to the latest versions, and switch from py2_py3 versions to py3 versions.  Change-Id: I070c49ab9287e7108c6bd1950752211691d41285 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/113610 Reviewed-by: Nigi <nigi@chromium.org> Commit-Queue: Lei Zhang <thestig@chromium.org>") | 3 years agoNov 14, 2023 |
| [AUTHORS](https://github.com/chromium/pdfium/blob/main/AUTHORS "AUTHORS") | [AUTHORS](https://github.com/chromium/pdfium/blob/main/AUTHORS "AUTHORS") | [Remove deprecated Skia SkPath API usage](https://github.com/chromium/pdfium/commit/b2e300aba716e5076350b3f07dee4b69416e2693 "Remove deprecated Skia SkPath API usage  Mostly this is a matter of changing SkPath -> SkPathBuilder but there was a little bit of surrounding code that needed simple updates.  Bug: skia:40040287 Bug: skia:454646294 Change-Id: I3bd4e393687aa54f8b28fd1ee8fffc6470e6d836 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/137250 Reviewed-by: Ben Wagner <bungeman@google.com> Commit-Queue: Ben Wagner <bungeman@google.com> Reviewed-by: Lei Zhang <thestig@chromium.org>") | last yearOct 23, 2025 |
| [BUILD.gn](https://github.com/chromium/pdfium/blob/main/BUILD.gn "BUILD.gn") | [BUILD.gn](https://github.com/chromium/pdfium/blob/main/BUILD.gn "BUILD.gn") | [\[rust png\] Use Rust-based PNG codec from PDFium tests.](https://github.com/chromium/pdfium/commit/ab7e415be954e458cab60abbf1a0c5e8cb61c99a "[rust png] Use Rust-based PNG codec from PDFium tests.  After this CL, if `pdf_enable_rust_png` GN arg is set, then PDFium tests will use Rust-based PNG codec (instead of `libpng`-based one) from `pdfium/testing/helpers/write.cc` and from `testing/image_diff/image_diff_png...`.  Switching the production code underneath `core/fxcodec/png/...` is deferred to a future CL (see https://pdfium-review.googlesource.com/135730).  CLs that demonstrate test coverage of PDFium CQ:  - https://pdfium-review.googlesource.com/136111 - is an ad-hoc,   non-landable CL, which replaces `SkPngEncoder` usage in `write.cc`with   `NOTREACHED` to discover which tests cover it.  All tests pass in this   CL (i.e. this path is not covered by CQ). - https://pdfium-review.googlesource.com/136392 is a similar CL for   encoding/decoding path under `testing/image_diff/...` (there are a few   failing tests) - https://pdfium-review.googlesource.com/136110 is a similar CL for   decoding path under `core/fxcodec/png/...` (there are a few failing   tests)  Bug: 444045690 Change-Id: Ica54e6e82d5646267242fd0a6d6538389bd18deb Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/135630 Reviewed-by: Lei Zhang <thestig@chromium.org> Commit-Queue: Łukasz Anforowicz <lukasza@google.com>") | last yearOct 13, 2025 |
| [CONTRIBUTING.md](https://github.com/chromium/pdfium/blob/main/CONTRIBUTING.md "CONTRIBUTING.md") | [CONTRIBUTING.md](https://github.com/chromium/pdfium/blob/main/CONTRIBUTING.md "CONTRIBUTING.md") | [Update PDFium eng review reference to ATL insteads](https://github.com/chromium/pdfium/commit/b8f41c99763347cd7d094f5006ba588fb185a924 "Update PDFium eng review reference to ATL insteads  Change-Id: Ia4e09e14666b4282678aade63b7d7bd9b9ccc599 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/103130 Auto-Submit: John Abd-El-Malek <jam@chromium.org> Commit-Queue: Tom Sepez <tsepez@chromium.org> Reviewed-by: Tom Sepez <tsepez@chromium.org>") | 4 years agoJan 6, 2023 |
| [DEPS](https://github.com/chromium/pdfium/blob/main/DEPS "DEPS") | [DEPS](https://github.com/chromium/pdfium/blob/main/DEPS "DEPS") | [Roll build, clang and rust DEPS](https://github.com/chromium/pdfium/commit/a84323421e94f484faca52dd9d027934eba42ab8 "Roll build, clang and rust DEPS  The CL adds No-Try because of the existing infra failures in the mac bots (crbug.com/461757070).  Besides rolling, also: * Remove the checkout_clang_coverage_tools, checkout_clang_tidy   and checkout_clangd variables, since they were not properly supported   anyways. * Make the conditions for each object in the   third_party/llvm-build/Release+Asserts dep consistent with the   chromium/src ones (so it's easier to match these objects in the   future).  Roll build/ 8c2e4caf42ac..371ecb089d96 (60 commits) https://chromium.googlesource.com/chromium/src/build/+log/8c2e4caf42ac..371ecb089d96  Roll tools/clang/ b82de5de2691..f0aeeca2d4ee (5 commits) https://chromium.googlesource.com/chromium/src/tools/clang/+log/b82de5de2691..f0aeeca2d4ee  Rolls tools/rust/ f75012ad317e..59ea51c9c56c (3 commits) https://chromium.googlesource.com/chromium/src/tools/rust/+log/f75012ad317e..59ea51c9c56c  Roll third_party/llvm-build/Release+Asserts/ binaries (including clang) from *-llvmorg-22-init-12326-g8a5f1533-1 to *-llvmorg-22-init-14273-gea10026b-1.  No-Try: true Change-Id: I55baf58e9599b2cab29be282445d267e99ca2e13 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/138490 Auto-Submit: Victor Vianna <victorvianna@google.com> Reviewed-by: Lei Zhang <thestig@chromium.org> Commit-Queue: Victor Vianna <victorvianna@google.com>") | last yearNov 19, 2025 |
| [DIR\_METADATA](https://github.com/chromium/pdfium/blob/main/DIR_METADATA "DIR_METADATA") | [DIR\_METADATA](https://github.com/chromium/pdfium/blob/main/DIR_METADATA "DIR_METADATA") | [Add buganizer component ID to DIR\_METADATA](https://github.com/chromium/pdfium/commit/54c3b26e6b394cf109727a76faaa1f9109a86fb0 "Add buganizer component ID to DIR_METADATA  Bug: 341800538 Change-Id: I53702d190ee7f86c7136e82db6c44d6ee4273f46 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/126230 Reviewed-by: Lei Zhang <thestig@chromium.org> Reviewed-by: Thomas Sepez <tsepez@google.com> Auto-Submit: Paul Semel <paulsemel@chromium.org> Commit-Queue: Thomas Sepez <tsepez@google.com>") | last yearApr 2, 2025 |
| [LICENSE](https://github.com/chromium/pdfium/blob/main/LICENSE "LICENSE") | [LICENSE](https://github.com/chromium/pdfium/blob/main/LICENSE "LICENSE") | [Update old-style copyright headers](https://github.com/chromium/pdfium/commit/832a694e52c44e206598eff8c7d1797d47117d1b "Update old-style copyright headers  Updates old-style copyright headers to the new style, by removing \"All rights reserved.\" Also inserts \"The\" before \"PDFium Authors\", which is required by both styles.  Mechanically generated by this command:   PATTERN='Copyright \([0-9]\+\) \(The \)\?PDFium Authors. All rights reserved.'   git grep -l \"$PATTERN\" \   | xargs sed \"s/$PATTERN/Copyright \1 The PDFium Authors/\" -i''  Fixed: pdfium:1884 Change-Id: I6f781d811df8839e2e21b85f716529b813828bcd Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/100371 Reviewed-by: Lei Zhang <thestig@chromium.org> Commit-Queue: K. Moon <kmoon@chromium.org>") | 4 years agoOct 31, 2022 |
| [OWNERS](https://github.com/chromium/pdfium/blob/main/OWNERS "OWNERS") | [OWNERS](https://github.com/chromium/pdfium/blob/main/OWNERS "OWNERS") | [Remove inactive OWNERS](https://github.com/chromium/pdfium/commit/bf4b888c8a146e23e5cae92546191c2e7d006252 "Remove inactive OWNERS  Change-Id: I82bb648ec444541d3119e859c51365a0a45f8b09 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/127070 Commit-Queue: Lei Zhang <thestig@chromium.org> Reviewed-by: Thomas Sepez <tsepez@google.com>") | 2 years agoDec 9, 2024 |
| [PRESUBMIT.py](https://github.com/chromium/pdfium/blob/main/PRESUBMIT.py "PRESUBMIT.py") | [PRESUBMIT.py](https://github.com/chromium/pdfium/blob/main/PRESUBMIT.py "PRESUBMIT.py") | [Ban abseil variant.h and utility.h libraries in pdfium](https://github.com/chromium/pdfium/commit/fb252723b0896d79a4b637c11b389aa980f0408a "Ban abseil variant.h and utility.h libraries in pdfium  These are just delegating to std now. All usages outside of third_party were migrated to use std directly.  https://chromium.googlesource.com/chromium/src/+/b3defd119a78557e3d5d10f0683c2380b635c67e/third_party/abseil-cpp/absl/types/variant.h#33  https://chromium.googlesource.com/chromium/src/+/b3defd119a78557e3d5d10f0683c2380b635c67e/third_party/abseil-cpp/absl/utility/utility.h#35  Bug: 40242126 Change-Id: I725308423b3f5872b39021c641ad930739b3baa1 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/129750 Reviewed-by: Lei Zhang <thestig@chromium.org> Commit-Queue: Victor Vianna <victorvianna@google.com>") | last yearMar 20, 2025 |
| [PRESUBMIT\_test.py](https://github.com/chromium/pdfium/blob/main/PRESUBMIT_test.py "PRESUBMIT_test.py") | [PRESUBMIT\_test.py](https://github.com/chromium/pdfium/blob/main/PRESUBMIT_test.py "PRESUBMIT_test.py") | [Skia: Call UnPreMultiply() in FPDF\_RenderPage()](https://github.com/chromium/pdfium/commit/5cdaf28d07a78d6b3d17aebf6efcc05cd8f2fec7 "Skia: Call UnPreMultiply() in FPDF_RenderPage()  Under certain conditions, FPDF_RenderPage() will render into a CPDF_WindowsRenderDevice directly. Otherwise, it renders into a bitmap first, and then render the bitmap into the CPDF_WindowsRenderDevice. In the latter case, when Skia is the default renderer, the bitmap needs to be un-premultiply before being passed to CPDF_WindowsRenderDevice. The bitmap also does not need to be cleared, like with AGG. Skia renders just fine into the newly created bitmap.  Unsuppress several pixel and corpus tests that are rendering better as a result of this change. The new expectation files are using the updated file name scheme from https://pdfium-review.googlesource.com/112092, so update the presubmit to allow these new names.  Using test expectation update by rolling DEPS for testing/corpus:  https://pdfium.googlesource.com/pdfium_tests/+log/dc2cd9afdd1b..dcc9273d7f2a  Bug: pdfium:2080 Change-Id: Icb04c4c7e06b5d44a9007305e73c9ab2f9096573 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/112091 Reviewed-by: Nigi <nigi@chromium.org> Commit-Queue: Lei Zhang <thestig@chromium.org>") | 3 years agoSep 30, 2023 |
| [PRESUBMIT\_test\_mocks.py](https://github.com/chromium/pdfium/blob/main/PRESUBMIT_test_mocks.py "PRESUBMIT_test_mocks.py") | [PRESUBMIT\_test\_mocks.py](https://github.com/chromium/pdfium/blob/main/PRESUBMIT_test_mocks.py "PRESUBMIT_test_mocks.py") | [Fix non-compliant copyright headers](https://github.com/chromium/pdfium/commit/f01a27d2b31a231b94d64828ec250b91eee8b65b "Fix non-compliant copyright headers  Fixes copyright headers that neither match the old nor the new style. In most of these cases, this is because the copyright header was copied from another project, such as Chromium.  Bug: pdfium:1884 Change-Id: I1943df9c2f8a0282be9f7691bdd38b054d237458 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/100391 Auto-Submit: K. Moon <kmoon@chromium.org> Commit-Queue: Lei Zhang <thestig@chromium.org> Reviewed-by: Lei Zhang <thestig@chromium.org>") | 4 years agoOct 31, 2022 |
| [README.md](https://github.com/chromium/pdfium/blob/main/README.md "README.md") | [README.md](https://github.com/chromium/pdfium/blob/main/README.md "README.md") | [Update README URLs for filing a new bug](https://github.com/chromium/pdfium/commit/3d8aaf4460d8141f064acdbed71925d0e2a3389e "Update README URLs for filing a new bug  Replace the old Monorail URLs with more intuitive links.  Also remove the obsolete guidance for applying a Monorail label to security bugs.  Change-Id: I7e57661a39284ca55490d661d03cec1ca3b6ed7e Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/130754 Reviewed-by: Lei Zhang <thestig@chromium.org> Commit-Queue: Alan Screen <awscreen@chromium.org>") | last yearApr 10, 2025 |
| [codereview.settings](https://github.com/chromium/pdfium/blob/main/codereview.settings "codereview.settings") | [codereview.settings](https://github.com/chromium/pdfium/blob/main/codereview.settings "codereview.settings") | [Remove BUG\_PREFIX from codereview.settings](https://github.com/chromium/pdfium/commit/47a7290da0a3159407f1a1b46f0b535a31000e7b "Remove BUG_PREFIX from codereview.settings  Since PDFium is no longer using Monorail, it no longer needs to add the \"pdfium:\" prefix to Bug: entries in commit message.  Change-Id: I464089bc332def199902aaf4aa9bdeb90587d556 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/119578 Reviewed-by: Thomas Sepez <tsepez@google.com> Commit-Queue: Lei Zhang <thestig@chromium.org>") | 2 years agoMay 25, 2024 |
| [navbar.md](https://github.com/chromium/pdfium/blob/main/navbar.md "navbar.md") | [navbar.md](https://github.com/chromium/pdfium/blob/main/navbar.md "navbar.md") | [Update old-style copyright headers](https://github.com/chromium/pdfium/commit/832a694e52c44e206598eff8c7d1797d47117d1b "Update old-style copyright headers  Updates old-style copyright headers to the new style, by removing \"All rights reserved.\" Also inserts \"The\" before \"PDFium Authors\", which is required by both styles.  Mechanically generated by this command:   PATTERN='Copyright \([0-9]\+\) \(The \)\?PDFium Authors. All rights reserved.'   git grep -l \"$PATTERN\" \   | xargs sed \"s/$PATTERN/Copyright \1 The PDFium Authors/\" -i''  Fixed: pdfium:1884 Change-Id: I6f781d811df8839e2e21b85f716529b813828bcd Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/100371 Reviewed-by: Lei Zhang <thestig@chromium.org> Commit-Queue: K. Moon <kmoon@chromium.org>") | 4 years agoOct 31, 2022 |
| [pdfium.gni](https://github.com/chromium/pdfium/blob/main/pdfium.gni "pdfium.gni") | [pdfium.gni](https://github.com/chromium/pdfium/blob/main/pdfium.gni "pdfium.gni") | [\[rust png\] Support using Rust-based PNG codec in XFA implementation.](https://github.com/chromium/pdfium/commit/7f43fd79213bd3e56fb793f1059c89fe82134633 "[rust png] Support using Rust-based PNG codec in XFA implementation.  After this CL, if `pdf_use_skia && pdf_enable_rust_png` then the Rust-based PNG codec will be used in XFA implementation.  Bug: 444045690 Change-Id: Ia6ec12d0335b1fa74c278acc94973e97aaa30b60 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/135730 Commit-Queue: Łukasz Anforowicz <lukasza@google.com> Reviewed-by: Lei Zhang <thestig@chromium.org>") | last yearOct 31, 2025 |
| [unsafe\_buffers\_paths.txt](https://github.com/chromium/pdfium/blob/main/unsafe_buffers_paths.txt "unsafe_buffers_paths.txt") | [unsafe\_buffers\_paths.txt](https://github.com/chromium/pdfium/blob/main/unsafe_buffers_paths.txt "unsafe_buffers_paths.txt") | [Enable new unsafe-buffers diagnostic for PDFium.](https://github.com/chromium/pdfium/commit/2fbebb9ef6f7d79f4aab4b85862fa3a5777e760d "Enable new unsafe-buffers diagnostic for PDFium.  Check for std::unique_ptr<T[]>::operator[]. The code should already be clean as we removed this idiom some time ago.  Change-Id: Ib74b39517cfe04e8bb96fc73ba19ed8d9fd816e2 Reviewed-on: https://pdfium-review.googlesource.com/c/pdfium/+/137710 Auto-Submit: Tom Sepez <tsepez@chromium.org> Reviewed-by: Lei Zhang <thestig@chromium.org> Commit-Queue: Lei Zhang <thestig@chromium.org>") | last yearNov 6, 2025 |
| View all files |

## Repository files navigation

# PDFium

[Permalink: PDFium](https://github.com/chromium/pdfium#pdfium)

## Prerequisites

[Permalink: Prerequisites](https://github.com/chromium/pdfium#prerequisites)

PDFium uses the same build tooling as Chromium. See the platform-specific
Chromium build instructions to get started, but replace Chromium's
"Get the code" instructions with [PDFium's](https://github.com/chromium/pdfium#get-the-code).

- [Chromium Linux build instructions](https://chromium.googlesource.com/chromium/src/+/main/docs/linux/build_instructions.md)
- [Chromium Mac build instructions](https://chromium.googlesource.com/chromium/src/+/main/docs/mac_build_instructions.md)
- [Chromium Windows build instructions](https://chromium.googlesource.com/chromium/src/+/main/docs/windows_build_instructions.md)

### CPU Architectures supported

[Permalink: CPU Architectures supported](https://github.com/chromium/pdfium#cpu-architectures-supported)

The default architecture for Windows, Linux, and Mac is "`x64`". On Windows,
"`x86`" is also supported. GN parameter "`target_cpu = "x86"`" can be used to
override the default value. If you specify Android build, the default CPU
architecture will be "`arm`".

It is expected that there are still some places lurking in the code which will
not function properly on big-endian architectures. Bugs and/or patches are
welcome, however providing this support is **not** a priority at this time.

### Compilers supported

[Permalink: Compilers supported](https://github.com/chromium/pdfium#compilers-supported)

PDFium aims to be compliant with the [Chromium policy](https://chromium.googlesource.com/chromium/src/+/main/docs/toolchain_support.md#existing-toolchain-support).

Currently this means Clang. Former MSVC users should consider using clang-cl
if needed. Community-contributed patches for gcc will be allowed. No MSVC
patches will be taken.

#### Google employees

[Permalink: Google employees](https://github.com/chromium/pdfium#google-employees)

Run: `download_from_google_storage --config` and follow the
authentication instructions. **Note that you must authenticate with your**
**@google.com credentials**. Enter "0" if asked for a project-id.

Once you've done this, the toolchain will be installed automatically for
you in the [Generate the build files](https://github.com/chromium/pdfium#generate-the-build-files) step below.

The toolchain will be in `depot_tools\win_toolchain\vs_files\<hash>`, and
windbg can be found in
`depot_tools\win_toolchain\vs_files\<hash>\win_sdk\Debuggers`.

If you want the IDE for debugging and editing, you will need to install
it separately, but this is optional and not needed for building PDFium.

## Get the code

[Permalink: Get the code](https://github.com/chromium/pdfium#get-the-code)

The name of the top-level directory does not matter. In the following example,
the directory name is "repo". This directory must not have been used before by
`gclient config` as each directory can only house a single gclient
configuration.

```
mkdir repo
cd repo
gclient config --unmanaged https://pdfium.googlesource.com/pdfium.git
gclient sync
cd pdfium
```

On Linux, additional build dependencies need to be installed by running the
following from the `pdfium` directory.

```
./build/install-build-deps.sh
```

## Generate the build files

[Permalink: Generate the build files](https://github.com/chromium/pdfium#generate-the-build-files)

PDFium uses GN to generate the build files and [Ninja](https://ninja-build.org/)
to execute the build files. Both of these are included with the
depot\_tools checkout.

### Selecting build configuration

[Permalink: Selecting build configuration](https://github.com/chromium/pdfium#selecting-build-configuration)

PDFium may be built either with or without JavaScript support, and with
or without XFA forms support. Both of these features are enabled by
default. Also note that the XFA feature requires JavaScript.

Configuration is done by executing `gn args <directory>` to configure the build.
This will launch an editor in which you can set the following arguments.
By convention, `<directory>` should be named `out/foo`, and some tools / test
support code only works if one follows this convention.
A typical `<directory>` name is `out/Debug`.

```
use_remoteexec = false # Approved users only.  Do necessary setup & authentication first.
is_debug = true  # Enable debugging features.

# Set true to enable experimental Skia backend.
pdf_use_skia = false

# Set true to enable experimental Fontations backend.
pdf_enable_fontations = false

pdf_enable_xfa = true  # Set false to remove XFA support (implies JS support).
pdf_enable_v8 = true  # Set false to remove Javascript support.
pdf_is_standalone = true  # Set for a non-embedded build.
is_component_build = false # Disable component build (Though it should work)
```

For test applications like `pdfium_test` to build, one must set
`pdf_is_standalone = true`.

By default, the entire project builds with C++20.

By default, PDFium expects to build with a clang compiler that provides
additional chrome plugins. To build against a vanilla one lacking these,
one must set
`clang_use_chrome_plugins = false`.

When complete the arguments will be stored in `<directory>/args.gn`, and
GN will automatically use the new arguments to generate build files.
Should your files fail to generate, please double-check that you have set
use\_sysroot as indicated above.

## Building the code

[Permalink: Building the code](https://github.com/chromium/pdfium#building-the-code)

You can build the standalone test program by running:
`ninja -C <directory> pdfium_test`
You can build the entire product (which includes a few unit tests) by running:
`ninja -C <directory> pdfium_all`

## Running the standalone test program

[Permalink: Running the standalone test program](https://github.com/chromium/pdfium#running-the-standalone-test-program)

The pdfium\_test program supports reading, parsing, and rasterizing the pages of
a .pdf file to .ppm or .png output image files (Windows supports two other
formats). For example: `<directory>/pdfium_test --ppm path/to/myfile.pdf`. Note
that this will write output images to `path/to/myfile.pdf.<n>.ppm`.
Run `pdfium_test --help` to see all the options.

## Testing

[Permalink: Testing](https://github.com/chromium/pdfium#testing)

There are currently several test suites that can be run:

- pdfium\_unittests
- pdfium\_embeddertests
- testing/tools/run\_corpus\_tests.py
- testing/tools/run\_javascript\_tests.py
- testing/tools/run\_pixel\_tests.py

It is possible the tests in the `testing` directory can fail due to font
differences on the various platforms. These tests are reliable on the bots. If
you see failures, it can be a good idea to run the tests on the tip-of-tree
checkout to see if the same failures appear.

### Pixel Tests

[Permalink: Pixel Tests](https://github.com/chromium/pdfium#pixel-tests)

If your change affects rendering, a pixel test should be added. Simply add a
`.in` or `.pdf` file in `testing/resources/pixel` and the pixel runner will
pick it up at the next run.

Make sure that your test case doesn't have any copyright issues. It should also
be a minimal test case focusing on the bug that renders the same way in many
PDF viewers. Try to avoid binary data in streams by using the `ASCIIHexDecode`
simply because it makes the PDF more readable in a text editor.

To try out your new test, you can call the `run_pixel_tests.py` script:

```
$ ./testing/tools/run_pixel_tests.py your_new_file.in
```

To generate the expected image, you can use the `make_expected.sh` script:

```
$ ./testing/tools/make_expected.sh your_new_file.pdf
```

Please make sure to have `optipng` installed which optimized the file size of
the resulting png.

### `.in` files

[Permalink: .in files](https://github.com/chromium/pdfium#in-files)

`.in` files are PDF template files. PDF files contain many byte offsets that
have to be kept correct or the file won't be valid. The template makes this
easier by replacing the byte offsets with certain keywords.

This saves space and also allows an easy way to reduce the test case to the
essentials as you can simply remove everything that is not necessary.

A simple example can be found [here](https://pdfium.googlesource.com/pdfium/+/refs/heads/main/testing/resources/rectangles.in).

To transform this into a PDF, you can use the `fixup_pdf_template.py` tool:

```
$ ./testing/tools/fixup_pdf_template.py your_file.in
```

This will create a `your_file.pdf` in the same directory as `your_file.in`.

There is no official style guide for the .in file, but a consistent style is
preferred simply to help with readability. If possible, object numbers should
be consecutive and `/Type` and `/SubType` should be on top of a dictionary to
make object identification easier.

## Embedding PDFium in your own projects

[Permalink: Embedding PDFium in your own projects](https://github.com/chromium/pdfium#embedding-pdfium-in-your-own-projects)

The public/ directory contains header files for the APIs available for use by
embedders of PDFium. The PDFium project endeavors to keep these as stable as
possible.

Outside of the public/ directory, code may change at any time, and embedders
should not directly call these routines.

## Code Coverage

[Permalink: Code Coverage](https://github.com/chromium/pdfium#code-coverage)

Code coverage reports for PDFium can be generated in Linux development
environments. Details can be found [here](https://github.com/chromium/pdfium/blob/main/docs/code-coverage.md).

Chromium provides code coverage reports for PDFium
[here](https://chromium-coverage.appspot.com/). PDFium is located in
`third_party/pdfium` in Chromium's source code.
This includes code coverage from PDFium's fuzzers.

## Waterfall

[Permalink: Waterfall](https://github.com/chromium/pdfium#waterfall)

The current health of the source tree can be found
[here](https://ci.chromium.org/p/pdfium/g/main/console).

## Community

[Permalink: Community](https://github.com/chromium/pdfium#community)

There are several mailing lists that are setup:

- [PDFium](https://groups.google.com/forum/#!forum/pdfium)
- [PDFium Reviews](https://groups.google.com/forum/#!forum/pdfium-reviews)
- [PDFium Bugs](https://groups.google.com/forum/#!forum/pdfium-bugs)

Note, the Reviews and Bugs lists are typically read-only.

## Bugs

[Permalink: Bugs](https://github.com/chromium/pdfium#bugs)

PDFium uses this [bug tracker](https://crbug.com/pdfium/new), but for security
bugs, please use
[Chromium's security bug template](https://crbug.com/new?component=1586257&noWizard=True&template=1922342).

## Contributing code

[Permalink: Contributing code](https://github.com/chromium/pdfium#contributing-code)

See the [CONTRIBUTING](https://github.com/chromium/pdfium/blob/main/CONTRIBUTING.md) document for more information on
contributing to the PDFium project.

## About

The PDF library used by the Chromium project

### Resources

[Readme](https://github.com/chromium/pdfium#readme-ov-file)

[License](https://github.com/chromium/pdfium#License-1-ov-file)

### Contributing

[Contributing](https://github.com/chromium/pdfium#contributing-ov-file)

[Activity](https://github.com/chromium/pdfium/activity)

[Custom properties](https://github.com/chromium/pdfium/custom-properties)

### Stars

**541** stars

### Watchers

**2** watching

### Forks

[**127** forks](https://github.com/chromium/pdfium/forks)

[Report repository](https://github.com/contact/report-content?content_url=https%3A%2F%2Fgithub.com%2Fchromium%2Fpdfium&report=chromium+%28user%29)

## [Releases](https://github.com/chromium/pdfium/releases)

[1tag](https://github.com/chromium/pdfium/tags)

## [Contributors](https://github.com/chromium/pdfium/graphs/contributors) 119 (119)

- [![@leizleiz](https://avatars.githubusercontent.com/u/12983898?s=64&v=4)](https://github.com/leizleiz)
- [![@tsepez](https://avatars.githubusercontent.com/u/9299399?s=64&v=4)](https://github.com/tsepez)
- [![@dj2](https://avatars.githubusercontent.com/u/9611?s=64&v=4)](https://github.com/dj2)
- [![@npm1](https://avatars.githubusercontent.com/u/25042744?s=64&v=4)](https://github.com/npm1)
- [![@weili0](https://avatars.githubusercontent.com/u/22326779?s=64&v=4)](https://github.com/weili0)
- [![@oliverchang](https://avatars.githubusercontent.com/u/759062?s=64&v=4)](https://github.com/oliverchang)
- [![@nico](https://avatars.githubusercontent.com/u/3487?s=64&v=4)](https://github.com/nico)
- [![@cary-clark](https://avatars.githubusercontent.com/u/14073612?s=64&v=4)](https://github.com/cary-clark)
- [![@jabdelmalek](https://avatars.githubusercontent.com/u/6488928?s=64&v=4)](https://github.com/jabdelmalek)
- [![@randomascii](https://avatars.githubusercontent.com/u/10800041?s=64&v=4)](https://github.com/randomascii)
- [![@janeliulwq](https://avatars.githubusercontent.com/u/12726491?s=64&v=4)](https://github.com/janeliulwq)
- [![@anforowicz](https://avatars.githubusercontent.com/u/12191912?s=64&v=4)](https://github.com/anforowicz)
- [![@jeisinger](https://avatars.githubusercontent.com/u/195826?s=64&v=4)](https://github.com/jeisinger)
- [![@kmoon-work](https://avatars.githubusercontent.com/u/64815805?s=64&v=4)](https://github.com/kmoon-work)

[\+ 105 contributors](https://github.com/chromium/pdfium/graphs/contributors)

## Languages

- [C++82%](https://github.com/chromium/pdfium/search?l=c%2B%2B)
- [Pawn14.9%](https://github.com/chromium/pdfium/search?l=pawn)
- [C2.1%](https://github.com/chromium/pdfium/search?l=c)
- [Python1%](https://github.com/chromium/pdfium/search?l=python)
- [JavaScript0%](https://github.com/chromium/pdfium/search?l=javascript)
- [Objective-C++0%](https://github.com/chromium/pdfium/search?l=objective-c%2B%2B)

You can’t perform that action at this time.