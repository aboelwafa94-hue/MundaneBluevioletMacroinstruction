Source: https://developer.android.com/guide/topics/providers/document-provider
Title: Open files using the Storage Access Framework  |  App data and files  |  Android Developers
Fetched: 2026-12-08T15:58:27.242Z

[Skip to main content](https://developer.android.com/guide/topics/providers/document-provider#main-content)

[![Android Developers](https://www.gstatic.com/devrel-devsite/prod/v120d3c4e276f271b79aaf2dcc89d85cd9db6e92c926faacb6ab914495e98c4d6/android/images/lockup.png)](https://developer.android.com/)

`/`

Language

- [English](https://developer.android.com/guide/topics/providers/document-provider)
- [Deutsch](https://developer.android.com/guide/topics/providers/document-provider?hl=de)
- [Español – América Latina](https://developer.android.com/guide/topics/providers/document-provider?hl=es-419)
- [Français](https://developer.android.com/guide/topics/providers/document-provider?hl=fr)
- [Indonesia](https://developer.android.com/guide/topics/providers/document-provider?hl=id)
- [Italiano](https://developer.android.com/guide/topics/providers/document-provider?hl=it)
- [Polski](https://developer.android.com/guide/topics/providers/document-provider?hl=pl)
- [Português – Brasil](https://developer.android.com/guide/topics/providers/document-provider?hl=pt-br)
- [Tiếng Việt](https://developer.android.com/guide/topics/providers/document-provider?hl=vi)
- [Türkçe](https://developer.android.com/guide/topics/providers/document-provider?hl=tr)
- [Русский](https://developer.android.com/guide/topics/providers/document-provider?hl=ru)
- [עברית](https://developer.android.com/guide/topics/providers/document-provider?hl=he)
- [العربيّة](https://developer.android.com/guide/topics/providers/document-provider?hl=ar)
- [فارسی](https://developer.android.com/guide/topics/providers/document-provider?hl=fa)
- [हिंदी](https://developer.android.com/guide/topics/providers/document-provider?hl=hi)
- [বাংলা](https://developer.android.com/guide/topics/providers/document-provider?hl=bn)
- [ภาษาไทย](https://developer.android.com/guide/topics/providers/document-provider?hl=th)
- [中文 – 简体](https://developer.android.com/guide/topics/providers/document-provider?hl=zh-cn)
- [中文 – 繁體](https://developer.android.com/guide/topics/providers/document-provider?hl=zh-tw)
- [日本語](https://developer.android.com/guide/topics/providers/document-provider?hl=ja)
- [한국어](https://developer.android.com/guide/topics/providers/document-provider?hl=ko)

[Android Studio](https://developer.android.com/studio)

[Sign in](https://developer.android.com/_d/signin?continue=https%3A%2F%2Fdeveloper.android.com%2Fguide%2Ftopics%2Fproviders%2Fdocument-provider&prompt=select_account)

- [Develop](https://developer.android.com/develop)
- [Core areas](https://developer.android.com/develop/core-areas)
- [App data and files](https://developer.android.com/training/data-storage)

- On this page
- [Overview](https://developer.android.com/guide/topics/providers/document-provider#overview)
- [Control flow](https://developer.android.com/guide/topics/providers/document-provider#flow)
- [Write a client app](https://developer.android.com/guide/topics/providers/document-provider#client)
- [Additional resources](https://developer.android.com/guide/topics/providers/document-provider#addt-resources)
  - [Samples](https://developer.android.com/guide/topics/providers/document-provider#addt-resources-samples)
  - [Videos](https://developer.android.com/guide/topics/providers/document-provider#addt-resources-videos)

- [Android Developers](https://developer.android.com/)
- [Develop](https://developer.android.com/develop)
- [Core areas](https://developer.android.com/develop/core-areas)
- [App data and files](https://developer.android.com/training/data-storage)

Was this helpful?

# Open files using the Storage Access Framework    Stay organized with collections      Save and categorize content based on your preferences.

- On this page
- [Overview](https://developer.android.com/guide/topics/providers/document-provider#overview)
- [Control flow](https://developer.android.com/guide/topics/providers/document-provider#flow)
- [Write a client app](https://developer.android.com/guide/topics/providers/document-provider#client)
- [Additional resources](https://developer.android.com/guide/topics/providers/document-provider#addt-resources)
  - [Samples](https://developer.android.com/guide/topics/providers/document-provider#addt-resources-samples)
  - [Videos](https://developer.android.com/guide/topics/providers/document-provider#addt-resources-videos)

Android 4.4 (API level 19) introduces the Storage Access Framework (SAF). The SAF
lets users browse and open documents, images, and other files
across all of their preferred document storage providers. A standard, easy-to-use UI
lets users browse files and access recent files in a consistent way across apps and providers.

Cloud or local storage services can participate in this ecosystem by implementing a
`DocumentsProvider` that encapsulates their services. Client
apps that need access to a provider's documents can integrate with the SAF with a few
lines of code.

The SAF includes the following:

- **Document provider:** a content provider that lets a
storage service, such as Google Drive, reveal the files it manages. A document provider is
implemented as a subclass of the `DocumentsProvider` class.
The document-provider schema is based on a traditional file hierarchy,
though how your document provider physically stores data is up to you.
The Android platform includes several built-in document providers, such as
Downloads, Images, and Videos.
- **Client app:** a custom app that invokes the
`ACTION_CREATE_DOCUMENT`,
`ACTION_OPEN_DOCUMENT`,
and
`ACTION_OPEN_DOCUMENT_TREE`
intent actions and receives the files returned by document providers.
- **Picker:** a system UI that lets users access documents from all
document providers that satisfy the client app's search criteria.

SAF offers the following features:

- Lets users browse content from all document providers, not just a single app.
- Makes it possible for your app to have long-term, persistent access to
documents owned by a document provider. Through this access, users can add, edit,
save, and delete files on the provider.
- Supports multiple user accounts and transient roots such as USB storage
providers, which only appear if the drive is plugged in.

## Overview

The SAF centers around a content provider that is a
subclass of the `DocumentsProvider` class. Within a document provider, data is
structured as a traditional file hierarchy:

![](https://developer.android.com/static/images/providers/storage_datamodel.png)**Figure 1.** Document provider data model. A root points to a single document, which then starts the fan-out of the tree.

Note the following:

- Each document provider reports one or more
_roots_, which are starting points into exploring a tree of documents.
Each root has a unique `COLUMN_ROOT_ID`,
and it points to a document (a directory)
representing the contents under that root.
Roots are dynamic by design to support use cases like multiple accounts,
transient USB storage devices, or user login and logout.
- Under each root is a single document. That document points to 1 to _N_ documents,
each of which in turn can point to 1 to _N_ documents.
- Each storage backend surfaces
individual files and directories by referencing them with a unique
`COLUMN_DOCUMENT_ID`.
Document IDs are unique and don't change once issued, since they are used for persistent
URI grants across device reboots.
- Documents can be either an openable file, with a specific MIME type, or a
directory containing additional documents, with the
`MIME_TYPE_DIR` MIME type.
- Each document can have different capabilities, as described by
`COLUMN_FLAGS`.
For example, `FLAG_SUPPORTS_WRITE`,
`FLAG_SUPPORTS_DELETE`, and
`FLAG_SUPPORTS_THUMBNAIL`.
The same `COLUMN_DOCUMENT_ID` can be included in multiple directories.

## Control flow

The document provider data model is based on a traditional
file hierarchy. However, you can physically store your data however you like, as
long as you can access it using the `DocumentsProvider`
API. For example, you can use tag-based cloud storage for your data.

Figure 2 shows how a photo app might use the SAF
to access stored data:

![](https://developer.android.com/static/images/providers/storage_dataflow.png)**Figure 2.** Storage Access Framework flow.

Note the following:

- In the SAF, providers and clients don't interact
directly. A client requests permission to interact
with files, meaning to read, edit, create, or delete files.
- The interaction starts when an application, in this example a photo app, fires the intent
`ACTION_OPEN_DOCUMENT` or `ACTION_CREATE_DOCUMENT`.
The intent can include filters
to further refine the criteria, such as "give me all openable files
that have the 'image' MIME type."
- Once the intent fires, the system picker goes to each registered provider
and shows the user the matching content roots.
- The picker gives users a standard interface for accessing documents, even
when the underlying document providers are very different. For example, figure 2
shows a Google Drive provider, a USB provider, and a cloud provider.

In Figure 3, the user is selecting the Downloads folder from a picker opened in a search for
images. The picker also shows all of the roots available to the client app.

![Folder selection in system picker.](https://developer.android.com/static/images/providers/storage_picker.svg)**Figure 3.** Picker showing Downloads folder selected as a search location.

After the user selects the Downloads folder, the images are displayed. Figure
4 shows the result of this process. The user can now interact with the images
in the ways that the provider and client app support.

![](https://developer.android.com/static/images/providers/storage_photos.svg)**Figure 4.** Images stored in the Downloads folder, as viewed in the system picker.

## Write a client app

On Android 4.3 and lower, if you want your app to retrieve a file from another
app, it must invoke an intent such as `ACTION_PICK`
or `ACTION_GET_CONTENT`. The user then selects
a single app from which to pick a file. The selected app must provide a user
interface for the user to browse and pick from the available files.

On Android 4.4 (API level 19) and higher, you have the additional option of using the
`ACTION_OPEN_DOCUMENT` intent,
which displays a system-controlled picker UI that lets the user
browse all files that other apps have made available. From this single UI, the
user can pick a file from any of the supported apps.

On Android 5.0 (API level 21) and higher, you can also use the
`ACTION_OPEN_DOCUMENT_TREE`
intent, which lets the user choose a directory for a client app to
access.

**Note:**`ACTION_OPEN_DOCUMENT` isn't a replacement for `ACTION_GET_CONTENT`.
The one you use depends on the needs of your app:

- Use `ACTION_GET_CONTENT` if you want your app
to read or import data. With this approach, the app imports a copy of the data,
such as an image file.
- Use `ACTION_OPEN_DOCUMENT` if you want your
app to have long-term, persistent access to documents owned by a document
provider. An example is a photo-editing app that lets users edit
images stored in a document provider.

For more information about how to support browsing for files and directories
using the system picker UI, see the guide about
[accessing documents and\\
other files](https://developer.android.com/training/data-storage/shared/documents-files).

## Additional resources

For more information about document providers, take advantage of the
following resources:

### Samples

- [StorageProvider](https://github.com/android/storage-samples/tree/main/StorageProvider)

### Videos

- [DevBytes: Android 4.4 Storage Access Framework: Provider](http://www.youtube.com/watch?v=zxHVeXbK1P4)
- [Virtual Files in the Storage Access Framework](https://www.youtube.com/watch?v=4h7yCZt231Y)

[Previous\\
\\
arrow\_back\\
\\
Creating a content provider](https://developer.android.com/guide/topics/providers/content-provider-creating)

[Next\\
\\
Create a custom document provider\\
\\
arrow\_forward](https://developer.android.com/guide/topics/providers/create-document-provider)

Was this helpful?

No recommendations at this time.

Try [signing in](https://developer.android.com/guide/topics/providers/document-provider#) to your Google account.

Content and code samples on this page are subject to the licenses described in the [Content License](https://developer.android.com/license). Java and OpenJDK are trademarks or registered trademarks of Oracle and/or its affiliates.

Last updated 2026-10-23 UTC.




\[\[\["Easy to understand","easyToUnderstand","thumb-up"\],\["Solved my problem","solvedMyProblem","thumb-up"\],\["Other","otherUp","thumb-up"\]\],\[\["Missing the information I need","missingTheInformationINeed","thumb-down"\],\["Too complicated / too many steps","tooComplicatedTooManySteps","thumb-down"\],\["Out of date","outOfDate","thumb-down"\],\["Samples / code issue","samplesCodeIssue","thumb-down"\],\["Other","otherDown","thumb-down"\]\],\["Last updated 2026-10-23 UTC."\],\[\],\[\]\]