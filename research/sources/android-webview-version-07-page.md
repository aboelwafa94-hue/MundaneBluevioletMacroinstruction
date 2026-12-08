Source: https://developer.chrome.com/blog/chrome-two-week-release
Title: Get features faster with Chrome's two-week release cycle  |  Blog  |  Chrome for Developers
Fetched: 2026-12-08T10:05:04.940Z

[Skip to main content](https://developer.chrome.com/blog/chrome-two-week-release#main-content)

[![Chrome for Developers](https://www.gstatic.com/devrel-devsite/prod/v120d3c4e276f271b79aaf2dcc89d85cd9db6e92c926faacb6ab914495e98c4d6/chrome/images/lockup.svg)](https://developer.chrome.com/)

`/`

Language

- [English](https://developer.chrome.com/blog/chrome-two-week-release)
- [Deutsch](https://developer.chrome.com/blog/chrome-two-week-release?hl=de)
- [Español – América Latina](https://developer.chrome.com/blog/chrome-two-week-release?hl=es-419)
- [Français](https://developer.chrome.com/blog/chrome-two-week-release?hl=fr)
- [Indonesia](https://developer.chrome.com/blog/chrome-two-week-release?hl=id)
- [Italiano](https://developer.chrome.com/blog/chrome-two-week-release?hl=it)
- [Nederlands](https://developer.chrome.com/blog/chrome-two-week-release?hl=nl)
- [Polski](https://developer.chrome.com/blog/chrome-two-week-release?hl=pl)
- [Português – Brasil](https://developer.chrome.com/blog/chrome-two-week-release?hl=pt-br)
- [Tiếng Việt](https://developer.chrome.com/blog/chrome-two-week-release?hl=vi)
- [Türkçe](https://developer.chrome.com/blog/chrome-two-week-release?hl=tr)
- [Русский](https://developer.chrome.com/blog/chrome-two-week-release?hl=ru)
- [עברית](https://developer.chrome.com/blog/chrome-two-week-release?hl=he)
- [العربيّة](https://developer.chrome.com/blog/chrome-two-week-release?hl=ar)
- [فارسی](https://developer.chrome.com/blog/chrome-two-week-release?hl=fa)
- [हिंदी](https://developer.chrome.com/blog/chrome-two-week-release?hl=hi)
- [বাংলা](https://developer.chrome.com/blog/chrome-two-week-release?hl=bn)
- [ภาษาไทย](https://developer.chrome.com/blog/chrome-two-week-release?hl=th)
- [中文 – 简体](https://developer.chrome.com/blog/chrome-two-week-release?hl=zh-cn)
- [中文 – 繁體](https://developer.chrome.com/blog/chrome-two-week-release?hl=zh-tw)
- [日本語](https://developer.chrome.com/blog/chrome-two-week-release?hl=ja)
- [한국어](https://developer.chrome.com/blog/chrome-two-week-release?hl=ko)

[Sign in](https://developer.chrome.com/_d/signin?continue=https%3A%2F%2Fdeveloper.chrome.com%2Fblog%2Fchrome-two-week-release&prompt=select_account)

- [Blog](https://developer.chrome.com/blog)

- On this page
- [No change to Extended Stable](https://developer.chrome.com/blog/chrome-two-week-release#no_change_to_extended_stable)
- [Keep up to date](https://developer.chrome.com/blog/chrome-two-week-release#keep_up_to_date)

**Modern Web Guidance is now stable!** Upgrade your coding agents with expert-vetted web development best practices. [Read the announcement](https://developer.chrome.com/blog/modern-web-guidance-v1).


- [Chrome for Developers](https://developer.chrome.com/)
- [Blog](https://developer.chrome.com/blog)

Was this helpful?

# Get features faster with Chrome's two-week release cycle    Stay organized with collections      Save and categorize content based on your preferences.

- On this page
- [No change to Extended Stable](https://developer.chrome.com/blog/chrome-two-week-release#no_change_to_extended_stable)
- [Keep up to date](https://developer.chrome.com/blog/chrome-two-week-release#keep_up_to_date)

![Ben Mason](https://web.dev/images/authors/benmason.jpg)


Ben Mason


![Deepak Ravichandran](https://web.dev/images/authors/deepakr.jpg)


Deepak Ravichandran


Published: March 3, 2026

**Starting September 2026, Chrome will move to a two-week release cycle, from the**
**current four-week cycle.**

[Since 2021](https://blog.chromium.org/2021/03/speeding-up-release-cycle.html),
Chrome has shipped a new milestone every four weeks—delivering
security, stability, speed and simplicity to our users and the web. In 2023, we
initiated a weekly security update to further improve our patch gap and
introduced an
[early stable](https://developer.chrome.com/blog/early-stable) release to improve release quality.

The web platform is constantly advancing, and our goal is to ensure developers
and users have immediate access to the latest performance improvements, fixes
and new capabilities. Building on our history of adapting our release process to
match the demands of a modern web, Chrome is moving to a two-week release cycle.
While releases will be more frequent, their smaller scope minimizes disruption
and simplifies post-release debugging. And thanks to recent process
enhancements, we are confident this shift will maintain our high standards for
stability.

The new release cycle means that a new beta and stable version of Chrome will
ship every two weeks, starting from the stable release of Chrome 153 on
September 8th. This applies to all platforms—Desktop, Android, and iOS. There
will be no changes to the Dev and the Canary channels.

The following table illustrates the impact of this change for the 153 through
154 releases:

| **Stage** | **M153 (Old)** | **M153 (New)** | **M154 (Old)** | **M154 (New)** |
| --- | --- | --- | --- | --- |
| **Branch** | Mon, Aug 24 | **Mon, Aug 17** | Mon, Sep 21 | **Mon, Aug 31** |
| **Beta Promotion** | Wed, Aug 26 | **Wed, Aug 19** | Wed, Sep 23 | **Wed, Sep 2** |
| **Stable Cut** | Tue, Sep 8 | **Tue, Aug 25** | Tue, Oct 6 | **Tue, Sep 8** |
| **Early Stable Release** | Wed, Sep 9 | **Wed, Aug 26** | Wed, Oct 7 | **Wed, Sep 9** |
| **Stable Release** | Tue, Sep 22 | **Tue, Sep 8** | Tue, Oct 20 | **Tue, Sep 22** |

## No change to Extended Stable

We introduced Extended Stable in 2021, providing a longer release schedule for
enterprise administrators and Chromium embedders who need additional time to
manage updates. Extended Stable will continue with its existing eight-week
cycle. You can find more information on the [Chrome Enterprise site](https://support.google.com/chrome/a/answer/16942104). We will
continue to offer extended release options for Chromebook users. Our priority is
a seamless experience, so the latest Chrome releases will roll out to
Chromebooks after dedicated platform testing. We are adapting these channels for
the new two-week browser cycle and we will share more details soon regarding
milestone updates for managed devices.

## Keep up to date

Keep track of upcoming release dates and included features on the Chrome Status
Roadmap and on the [Chromium\\
Dashboard](https://chromiumdash.appspot.com/schedule). We publish [Chrome\\
release notes](https://developer.chrome.com/release-notes) on this site. Posts detailing features included
in the beta can be found [on the blog](https://developer.chrome.com/blog) as each beta is released. A
[Chrome Beta](https://www.google.com/chrome/beta/) for each version will ship
three weeks before the stable release. We recommend developers test with the
beta to keep up to date with any upcoming changes that might impact your sites
and applications.

Was this helpful?

Except as otherwise noted, the content of this page is licensed under the [Creative Commons Attribution 4.0 License](https://creativecommons.org/licenses/by/4.0/), and code samples are licensed under the [Apache 2.0 License](https://www.apache.org/licenses/LICENSE-2.0). For details, see the [Google Developers Site Policies](https://developers.google.com/site-policies). Java is a registered trademark of Oracle and/or its affiliates.

Last updated 2026-03-03 UTC.




\[\[\["Easy to understand","easyToUnderstand","thumb-up"\],\["Solved my problem","solvedMyProblem","thumb-up"\],\["Other","otherUp","thumb-up"\]\],\[\["Missing the information I need","missingTheInformationINeed","thumb-down"\],\["Too complicated / too many steps","tooComplicatedTooManySteps","thumb-down"\],\["Out of date","outOfDate","thumb-down"\],\["Samples / code issue","samplesCodeIssue","thumb-down"\],\["Other","otherDown","thumb-down"\]\],\["Last updated 2026-03-03 UTC."\],\[\],\[\]\]