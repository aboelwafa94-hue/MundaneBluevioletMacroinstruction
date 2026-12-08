Source: https://casper.mupdf.com/docs/mupdf_explored.pdf
Title: 
Fetched: 2026-12-08T15:59:03.241Z
Truncated: continue from startIndex 250000

#### MuPDF Explored

Robin Watts

September 5, 2022

---

## Preface

This is the beginnings of a book on MuPDF. It is not yet complete, but offers
useful information as far as it goes. We offer it with the latest release of MuPDF
(see mupdf.com/downloads) in the hopes it will be useful. It documents the API
and design of MuPDF as of version 1.19.

Any feedback, corrections or suggestions are welcome. Please visit bugs.
ghostscript.com and open a bug with “MuPDF” as the product, and “Documentation” as the component.

We will endeavour to make new versions available from the Documentation
section of mupdf.com as they appear.

---

# Acknowledgements

Many thanks are due to Tor Andersson for creating MuPDF, to everyone who
has contributed to it over the years, and to all my colleagues at Artifex Software
for providing an environment in which it could grow, and nursing it through
to maturity. Particular thanks are due to Sebastian Rasmussen for patiently
proof-reading the book through its many revisions, and suggesting numerous
improvements.

Finally, many thanks are due to Helen Rogers, for putting up with me.

---

## Contents

Preface i
Acknowledgements ii
1 Introduction 1
1.1 What is MuPDF? . . . ........................ 1
1.2 License . ................ .. .. .. .. .. .. .. .. 1
1.3 Dependencies............................. 3
2 About this book 4
I The MuPDF C API 5
3 Quick Start 6
3.1 How to open a document and render some pages......... 6
4 Naming Conventions 7
4.1 Prefixes. ................... .. .. .. .. .. .. 7
4.2 Naming. ................ .. .. ...... .. .. . 7
4.3 Types................. .. .. .. .. .. .. .. .. 9
5 The Context 10
5.1 Overview............................... 10
5.2 Creation ........ .......... .. .. .. ...... .. 11
5.3 Custom Allocators.................. ...... .. 12
5.4 Multi-threading . ........................... 12
5.5 Cloning.............. .................. 14
5.6 Destruction. .. ......... ..... .. .. .. .. .. .. . 15
5.7 Tuning . . . .............................. 16
5.8 Summary............................... 18
6 Error handling 19
6.1 Overview......... ...................... 19

---

###### CONTENTS

6.1.1 Why is fz var necessary?.................. 21
6.1.2 Example: How to protect local variables with fz var . . . 22
6.2 Throwing exceptions. ............. .. .. .. .. .. . 23
6.3 Handling exceptions................ .. .. .. .. . 24
6.4 Summary............................... 25
7 Memory Management and The Store 26
7.1 Overview............................... 26
7.2 Creating the Store.......................... 27
7.3 Reacting to Out of Memory events. ................ 27
7.3.1 Implementation . . . . . . .. .......... .. .. .. 27
8 The Document interface 28
8.1 Overview............................... 28
8.2 Opening/Closing a document.................... 28
8.3 Handling password protected documents . . . . . . . . ..... . 29
8.4 Handling reflowable documents................... 30
8.5 Getting Pages from a document . . . . . .............. 32
8.6 Anatomy of a Page .......................... 33
8.7 Color Considerations . . ....................... 33
8.8 Rendering Pages........................... 34
8.9 Presentations................. .. .. .. .. .. .. 36
8.9.1 Querying................. .. .. .. .. .. 36
8.9.2 Helper functions....................... 37
9 The Device interface 38
9.1 Overview......... ...................... 38
9.2 Device Methods . . . . ........................ 39
9.3 Cookie . . ............. .. .. .. .. .. .. .. .. .. 39
9.3.1 Detecting errors....................... 40
9.3.2 Using the cookie with threads ................ 40
9.3.3 Using the cookie to control partial rendering...... . 41
9.4 Device Hints. .. .............. .. .. .. .. .. .. 41
9.5 Inbuilt Devices. ........................... 42
9.5.1 BBox Device......................... 42
9.5.2 Draw Device................ .. .. .. .. . 43
9.5.3 Display List Device . . . . . . . . . . ............ 45
9.5.4 PDF Output Device.................. .. . 45
9.5.5 Structured Text Device................... 46
9.5.6 SVG Output Device. ................. .. . 47
9.5.7 Test Device........ .......... .. .. .. .. 47
9.5.8 Trace Device......................... 49
10 Building Blocks 50
10.1 Overview......... ...................... 50
10.2 Colorspaces.... .......................... 50

---

###### CONTENTS

10.2.1 Basic Colorspaces...................... 50
10.2.2 Indexed Colorspaces..................... 51
10.2.3 Separation and DeviceN Colorspaces........ .... 51
10.2.4 Further information................ .. .. . 51
10.3 Pixmaps ........ .......... .. .. .. .. .. .. .. 51
10.3.1 Overview................. .. .. .. .. .. 51
10.3.2 Premultiplied alpha. .................... 53
10.3.3 Saving . . . . . . . .......... .. .. .. .. .. .. 53
10.4 Bitmaps. ....... .......... .. .. .. .. .. .. .. 53
10.5 Halftones. .................. .. .. .. .. .. .. 54
10.6 Images . ................................ 55
10.7 Buffers . ................ .. .. .. .. .. .. .. .. 55
10.8 Transforms.............................. 55
10.9 Paths................................. 61
10.10Text........ .............. .. .. .. .. .... 62
10.11Shadings . . . ............................. 64
11 Display Lists 65
11.1 Overview............................... 65
11.2 Creation ........ .......... .. .. .. ...... .. 65
11.3 Playback ................. .. .. .. .. .. .. .. . 66
11.4 Reference counting.......................... 67
11.5 Miscellaneous operations ....................... 68
12 The Stream interface 70
12.1 Overview......... ...................... 70
12.2 Creation ........ .......... .. .. .. ...... .. 70
12.3 Usage.................. .. .. .. .. .. .. .. . 72
12.3.1 Reading bytes . . . . .............. .. .. .. . 72
12.3.2 Reading objects . ....................... 74
12.3.3 Reading bits................ .. .. .. .. . 75
12.3.4 Reading whole streams . ................... 76
12.3.5 Seeking................ .. .. .. .. .. .. 77
12.3.6 Meta data . .......................... 78
12.3.7 Destruction........ .......... ...... .. 79
13 The Output interface 80
13.1 Overview......... ...................... 80
13.2 Creation ........ .......... .. .. .. ...... .. 80
13.3 Usage.................. .. .. .. .. .. .. .. . 82
13.3.1 Writing bytes......................... 82
13.3.2 Writing objects . . . ..................... 82
13.3.3 Writing strings.................. .. .. .. 83
13.3.4 Seeking................ .. .. .. .. .. .. 84
14 Rendered Output Formats 85

---

###### CONTENTS

14.1 Overview............................... 85
14.2 Band Writers..................... .. .. .. .. 86
14.3 PNM ...................... .. .. .. .. .. .. 87
14.4 PAM . . .................... .. .. .. .. .. .. 87
14.5 PBM . . . . .............................. 88
14.6 PKM . ....... .......... .. .. .. .. .. .. .. .. 88
14.7 PNG ...................... .. .. .. .. .. .. 89
14.8 PSD........ .......... .. .. .. .. .. .. .... 89
14.9 PWG/CUPS. ............................ 90
14.9.1 Contone . ........................... 91
14.9.2 Mono. ................. ...... .. .. . 93
14.10TGA .................. .. .. .. .. .. .. .. .. 94
14.11PCL. ................. .. .. .. .. .. .. .... 94
14.11.1 Color................... .. .. .. .. .. 96
14.11.2 Mono. ................. ...... .. .. . 96
14.12Postscript............................... 97
15 The Document Writer interface 98
15.1 Usage.................. .. .. .. .. .. .. .. . 98
15.2 Implementation . . . . ........................ 100
16 Stories 103
16.1 Overview............................... 103
16.1.1 Styled Text.......................... 104
16.1.2 Programmatic content. ................ .. . 104
16.1.3 Life cycle................. .. .. .. .. .. 104
16.2 Creating a story........................... 105
16.3 Document manipulations...................... 106
16.3.1 Node contents........................ 106
16.3.2 Navigation.......................... 107
16.3.3 Searching. ................ .. .. .. .. .. 108
16.3.4 Modifying the structure................... 110
16.3.5 Cloning a node........................ 111
16.3.6 Deletion . ........................... 111
16.3.7 Node attributes ........................ 112
16.4 Parsing warnings................ .. .. .. .. .. . 113
16.5 Placing the story................. .. .. .. .. .. 114
16.6 Inspecting the placed story................ ..... 115
16.7 Drawing the placed story................. .. .. . 118
16.8 Resetting the story.................. .. .. .. .. 119
16.9 Dropping the story........ .......... .. .. .. .. 119
16.10Styling stories ........ .......... ...... .. .. . 120
16.10.1 Font selection and sizing ................. .. 120
16.10.2 Padding, Margins and Borders............... 120
16.10.3 Line Height and Leading . . . . . ............ .. 120
16.10.4 Page breaks . . . .............. .. .. .. .. . 121

---

###### CONTENTS

vii

16.10.5 Text colour.............. ............ 121
16.10.6 Visibility. .......................... 121
16.10.7 White space . . . . . . . .......... .. .. .. .. . 121
16.10.8 Text indent. ......................... 121
16.10.9 Alignment . . . . . . . .......... .. .. .. .. .. 121
16.10.10Overflow wrap. ....................... 122
17 Archives 123
17.1 Overview............................... 123
17.2 API.................................. 123
17.2.1 Creating an archive................ .. .. . 123
17.2.2 Reference counting................ .. .. .. 124
17.2.3 Checking if an archive entry exists............. 124
17.2.4 Opening an archive entry as a stream........... 124
17.2.5 Reading an archive entry as a buffer............ 125
17.2.6 Archive format................. .. .. .. . 125
17.2.7 Counting archive entries . . . . . . .......... .. . 125
17.2.8 Enumerating archive entries . . . . ............ . 126
17.3 Archive Types....... ..................... 126
17.3.1 Overview................. .. .. .. .. .. 126
17.3.2 Zip archives . . ........................ 127
17.3.3 Tar archives . . . .............. .. .. .. .. . 129
17.3.4 ‘Virtual’ directory archives................. 130
17.3.5 ‘Virtual’ tree archives.................... 131
17.3.6 Multi archives........................ 132
18 Progressive Mode 134
18.1 Overview......... ...................... 134
18.2 Implementation . . . . ........................ 135
18.2.1 Progressive Streams................ ..... 135
18.2.2 Rough renderings . . ..................... 136
18.2.3 Directed downloads....... .......... .. .. 136
18.2.4 Example implementation. ................. 138
19 Fonts 140
19.1 Overview......... ...................... 140
19.2 Inbuilt Fonts................. .. .. .. .. .. .. 141
19.3 Implementation . . . . ........................ 141
20 Build configuration 142
20.1 Overview......... ...................... 142
20.2 Configuration file........ ................... 142
20.3 Plotter selection........................... 143
20.4 Document handlers . . . . . . .............. .. .. .. 144
20.5 JPEG 2000 support................ .. .. .. .. . 144
20.6 Javascript.... ............ .. .. .. .. .. .. .. . 145

---

###### CONTENTS

viii

20.7 Fonts ................. .. .. .. .. .. .. .. .. . 145
21 Annotations, Links and Interaction 147
21.1 Overview............................... 147
21.2 Fitz-level Links................... .. .. .. .. . 148
21.3 Fitz-level Annotations........................ 149
21.4 PDF-level Annotations and Widgets................ 149
21.4.1 How to operate at the PDF level.............. 149
21.4.2 PDF Annotations................. .. .. . 150
21.4.3 Annotation Values vs Appearances............. 151
21.4.4 Updating annotations................ .. .. 152
21.5 PDF Annotation operations..................... 152
21.5.1 PDF Widgets ......................... 153
21.5.2 Events ............................. 153
21.5.3 Event Callback. ....................... 156
II MuPDF Internals 157
22 The Image interface 158
22.1 Overview......... ...................... 158
22.2 Standard Image Types . . . . .................... 160
22.2.1 Compressed . . . .............. .. .. .. .. . 160
22.2.2 Decoded .. ................ .. .. .. .. .. 162
22.2.3 Display List . . . . ...................... 163
22.3 Creating Images.................. .. .. .. .. . 163
22.4 Implementing an Image Type.................. .. 165
22.5 Image Caching.................. .. .. .. .. .. 168
23 The Document Handler interface 169
23.1 Overview......... ...................... 169
23.2 Implementing a Document Handler . . . . . . .......... . 170
23.2.1 Recognize and Open. ............... .. .. . 170
23.2.2 Document Level Functions................. 171
23.2.3 Page Level Functions . . . . ................. 175
23.3 Standard Document Handlers.................... 178
23.3.1 PDF . . ............................ 178
23.3.2 XPS................ .. .. .. .. .. .. .. 178
23.3.3 EPUB................. .. .. .. .. .. .. 179
23.3.4 HTML . . . . . . .. .......... .. .. .. .. .. . 179
23.3.5 SVG................ .. .. .. .. .. .. .. 179
23.3.6 Image. ............... .. .. .. .. .. .. . 179
23.3.7 CBZ.............................. 179
24 Store Internals 180
24.1 Overview......... ...................... 180

---

###### CONTENTS

ix

24.2 Implementation . . . . ........................ 180
24.3 Reference Counting . .......... ......... .. .. .. 181
24.4 Scavenging memory allocator............ ..... .. . 182
24.5 Using the Store. ........................... 182
24.5.1 Overview................. .. .. .. .. .. 182
24.5.2 Handling keys . ................ .. .. .. .. 183
24.5.3 Hashing. ........................... 184
24.5.4 Key storable items. ..................... 185
24.5.5 Reap passes . . . . . ............ .. .. .. .. . 186
25 Device Internals 188
25.1 Line Art . ................. .. .. .. .. .. .. .. 188
25.2 Text........ .............. .. .. .. .. .... 189
25.3 Images . ................................ 190
25.4 Shadings . . . ............................. 190
25.5 Clipping and Masking........................ 190
25.6 Groups and Transparency........ ............ .. 191
25.7 Tiling................................. 191
25.8 Render Flags................ .. .. .. .. .. .. . 192
25.9 Device Color Spaces......................... 193
25.10Layers...... ...... ..................... 193
26 Path Internals 195
26.1 Creation ........ .......... .. .. .. ...... .. 195
26.2 Reference counting.......................... 198
26.3 Storage..... ........... .. .. .. .. ...... .. 199
26.4 Transformation. ................ .. .. .. .. .. . 202
26.5 Bounding............................... 202
26.6 Stroking..... ............ .. .. .. .. .. .. .. . 203
26.7 Walking...... .......... .. ...... .. .. .. .. 206
27 Image Internals 208
27.1 Compressed Images . . ........................ 209
27.2 Pixmap Images. ................ .. .. .. .. .. . 209
28 Text Internals 210
28.1 Creation ........ .......... .. .. .. ...... .. 210
28.2 Population.............................. 211
28.3 Measurement.. ............... .. .. .. .. .. .. 212
28.4 Cloning.............. .................. 213
28.5 Language.... ........................... 213
28.6 Implementation . . . . ........................ 214
29 Shading Internals 216
29.1 Creation ........ .......... .. .. .. ...... .. 217
29.2 Bounding............................... 218

---

###### CONTENTS

29.3 Painting................................ 218
29.4 Decomposition............................ 219
30 Stream Internals 221
31 Output Internals 224
32 Colorspace Internals 226
32.1 Non ICC-based Colorspaces. .................... 226
32.2 ICC-based colorspaces........................ 228
32.3 Calibrated Colorspaces . ....................... 228
33 Color Management 229
33.1 Overview............................... 229
34 Font provision within MuPDF 231
34.1 Tofu................ .. .. .. .. .. .. .. .. .. 231
34.2 Supplied fonts . . .................. .. .. .. .. . 232
34.2.1 Base 14 fonts............. ............ 232
34.2.2 Extra Latin font................. .. .. .. 232
34.2.3 CJKV fonts . . ........................ 232
34.2.4 Noto fonts . . . . . . .. .......... .. .. .. .. . 232
34.2.5 Fallback fonts .................... .. .. . 233
34.3 Customising the included fonts................... 233
34.3.1 MSVC builds......................... 234
34.3.2 Makefile builds......... ............... 234
III The MuPDF Interpreters 235
35 PDF Interpreter Details 236
35.1 Overview......... ...................... 236
35.2 PDF Document . ............... .. .. .. .. .. .. 236
35.3 PDF Objects.. ............... .. .. .. .. .. .. 237
35.3.1 Arrays . . ............... .. .. .. .. .. .. 238
35.4 PDF Operator Processors...................... 239
35.4.1 Run processor........................ 239
35.4.2 Filter processor . . . ..................... 240
35.4.3 Buffer processor................... .. .. 241
35.4.4 Output processor . . . . ................... 242
35.5 Copying objects between PDF documents. ............ 242
35.5.1 The problem.................. .. .. .. . 242
35.5.2 Grafting objects.................. .. .. . 244
35.5.3 A further problem................ .. .. .. 244
35.5.4 Graft maps. ......................... 245
36 XPS Interpreter Details 247

---

###### CONTENTS

xi
36.1 Overview............................... 247
37 EPub/HTML Interpreter Details 248
37.1 CSS rules................. .. .. .. .. .. .. .. 248
37.2 Shaped text.............................. 249
37.3 Bidirectional text . . . . . . . . . .................. 249
38 SVG Interpreter Details 250
IV Tools, Libraries, and Helper Routines 251
39 MuTool 252
39.1 Overview............................... 252
39.2 Clean...... ........... .. .. .. .. .. .. .. .. 253
39.3 Convert...... .......... .. .. .. .. ...... .. 254
39.4 Create....... .......... .. .. .. .. .. .. .. .. 255
39.5 Draw . . . . . . . . .......................... 256
39.6 Extract................................ 257
39.7 Info................ ...... .. .. .. .. .... 257
39.8 Merge............... .. .. .. .. .. .. .. .. .. 258
39.9 Pages................... .. .. .. .. .. .. .. 258
39.10Portfolio . . . ............................. 258
39.11Poster...... ........... .. .. .. .. .. .. .. .. 259
39.12Run.................................. 259
39.13Show . . . . .............................. 259
40 MuOfficeLib 261
41 Transitions 262
42 MuThreads 263
V Platform specifics and Language Bindings 264
43 Platform specifics 265
43.1 Overview............................... 265
43.2 C API........ .......... .. .. ...... .. .. . 266
43.3 C++ API........ .......... .. ...... .. .. . 266
43.4 Python................ .. .. .. .. .. .. .. .. 268
43.5 Java. ................................. 268
43.6 Javascript.... ............ .. .. ...... .. .. . 269
A How to contribute to MuPDF 270
A.1 Licensing. ................ .. .. .. .. .. .. .. 270
A.1.1 GNU AGPL . . . . .............. .. .. .. .. 270

---

A.1.2 Artifex Commercial License
A.2 Copyright Assignment......
A.3 Coding Style...........

...........
........... .
........ .. .. .

...... 271
. .. .. . 271
. .. .. 271

---

### Chapter 1

## Introduction

##### 1.1 What is MuPDF?

MuPDF is a portable C library for opening, manipulating and rendering documents in a variety of formats, including PDF, XPS, SVG, e-pub, and many
common image formats.

This core C library provides an API (known as the MuPDF API) that allows a
wide range of actions to be performed on those documents. The exact actions
available depend on the format of the document, but always includes rendering
of those files.

As well as this library, the MuPDF distribution includes various tools built
on top of this API. These tools include simple viewers, tools to manipulate
documents, to add, remove or resize pages, and to extract resources and other
information from the documents. These tools are deliberately kept as ‘thin’ as
possible. The heavy lifting is all performed by the core library, so as to be as
reusable as possible.

Often the first place that people will encounter MuPDF is as a Linux or Android
desktop viewer, but these are merely simple examples of applications built using
some of the features of the library.

Finally, the MuPDF distribution includes bindings to reflect the MuPDF C API
into other languages, such as C++, Python, Java and Javascript.

##### 1.2 License

MuPDF is released under two licenses.

Firstly, it is available under the GNU Afferro General Purpose License (henceforth the GNU AGPL). This is a complex license worthy of careful study and more words than we have space for here. Some key points, however are:

❼ You are free to use MuPDF within a piece of software written entirely
for your own use with no problems. The moment you pass that software
to any other person, or make it available to any other person as part of
a “Software as a service” installation, you must abide by the following
terms.

❼ If you link MuPDF into your own software, then the entirety of that software must be licensed under the GNU AGPL (or a compatible license<sup>1</sup>).

❼ If you use MuPDF as part of a “Software as a service” installation, then
you must license the entirety of that installation under the GNU AGPL.

❼ Releasing a piece of software under the GNU AGPL requires you to be
prepared to give full source code to any user that receives a copy of the
software. No charge (other than nominal media costs) may be made for
this.

❼ You must ensure that all end users of that system have the ability to
update the software with an updated version of MuPDF. This includes
embedded systems.

❼ Using MuPDF under the GNU AGPL, you receive no warranty and no
support.

There are other terms too, and we strongly recommend that you read the license
in full and understand your obligations under it before developing code based
upon MuPDF.

If you find that you can abide by all the terms of the GNU AGPL, you can use
MuPDF in your own projects without any license fee.

These terms, however, are generally stringent enough that they are inappropriate for people producing commercial products - giving the source code to a
commercial product away is generally unacceptable, and the ‘relinking’ requirements of the GNU AGPL are too cumbersome for embedded users.

It is for this reason that Artifex (the developers of MuPDF) offer commercial
licenses. Contact sales@artifex.com for a quote tailored to your exact needs.

The Artifex commercial license removes all the onerous terms of the GNU
AGPL, including the need to license your entire app, to give away source, and
to ensure relinking capabilities.

If you find yourself unable to accept and comply with the terms of the GNU
AGPL, and unwilling to obtain a Commercial license from Artifex, you cannot
legally use MuPDF in any software that you distribute (or make available as
“Software as a service”).

<sup>1</sup> The question of whether a given open source license is compatible with the GNU AGPL is a
complex one - a good list can be found here: https://www.gnu.org/licenses/license-list.
en.html#GPLCompatibleLicenses

---

##### 1.3 Dependencies

The core MuPDF library makes use of various software libraries.

Freetype Renderer for various font types.

Harfbuzz

OpenType Font shaper built upon Freetype, required for e-pub files.

JBig2dec Image decoder for JBIG2 images.

JpegLib Image decoder for JPEG images.

MuJS Javascript engine used for PDF files.

OpenJPEG Image decoder for JPEG2000 images.

ZLib Compression library.

LCMS2 ICC Color Management engine.

In addition, the MuPDF library can optionally make use of:

OpenSSL Encryption library, required for Digital Signatures support.

The MuPDF viewer for Linux and Windows can optionally make use of:

Curl An http fetcher used for displaying files as they download.

These libraries are packaged with MuPDF, either in the distribution archives
or as git submodules. From time to time, these libraries may include bug fixes
that have not been accepted back into the upstream repositories. We therefore
strongly recommend using the versions of the libraries that we ship, rather than
any other versions you may find on your system.

The exception to this is LCMS2. The version of LCMS2 included with MuPDF
has API changes to make it incompatible with vanilla LCMS2. As such it is not
merely a recommendation that you use the supplied version, but a requirement.
The reasons for this incompatibility are discussed in the documentation with
our version of the library.

Finally, the commercial version of MuPDF can optionally use different decoder
libraries:

Luratech JBIG2 Image decoder for JBIG2 images.

Luratech JPEG2000 Image decoder for JPEG 2000 images.

These libraries are generally better both in terms of memory and CPU use, but
are not available open source. As such they are made available to our customers
as part of the commercial release. These commercial customers are then free to
choose which library to use.

---

### Chapter 2

## About this book

This book is divided into 3 parts.

The first part describes the MuPDF C API, the concepts behind it, and how to
call it. If you wish to build an application from MuPDF, the information you
need should be here.

The second part describes some of the modules used to build MuPDF. If you
wish to extend MuPDF, perhaps to open new formats, or to offer new operations
on documents once open, this is the part to refer to.

The third part describes some details of the actual language interpreters. This
will primarily be of interest to people wanting to do low level operations on document formats (in particular PDF), but might be of interest to authors of new
document format handlers to see how common problems have been addressed.

The fourth part describes some of the tools, libraries, and ‘helper’ routines provided with MuPDF. These helper routines are not strictly part of the MuPDF library, but can nonetheless be very useful when implementing applications based
on it.

Finally, we have a part dedicated to platform specifics and the different language
bindings available.

---

Part I

The MuPDF C API

---

### Chapter 3

## Quick Start

##### 3.1 How to open a document and render some pages

For a simple example of how to open a document and render some pages, see
docs/example.c.

The concepts you meet in this example are explained and expanded upon in the
following chapters. It may be useful to have this example to hand as you read
on, to give you concrete illustrations of the ideas discussed.

---

### Chapter 4

## Naming Conventions

The function and variable names within MuPDF have been carefully chosen to
follow standard conventions. By consistently using the same terms, we hope that
it will become easy to remember things like the reference counting behaviour of
functions, and minimise the need to look things up in the documentation.

We require any code submitted to MuPDF to follow the same conventions, and
would encourage people to follow the same style in their own code that interfaces
with MuPDF.

##### 4.1 Prefixes

Historically, the graphics library upon which MuPDF relies was known as ‘fitz’.
Accordingly, all MuPDF’s API calls and most types start with ‘fz ’.

The exception to this is where we have APIs and types provided by particular
format handlers (e.g. PDF or XPS). These functions/types are prefixed with
the format handlers name, for example ‘pdf ’ or ‘xps ’.

All exported functions and types should be prefixed in this way to avoid the
possibility of clashing with symbols in calling applications. Internal functions
are not required to be prefixed, but we encourage it for clarity.

##### 4.2 Naming

All functions are named according to one of the following schemes:

❼ verb noun

❼ verb noun with noun

❼ noun attribute

---

❼ set noun attribute

❼ noun from noun – convert from one type to another (avoid noun to noun)

The sole exceptions to this are where we have MuPDF specific functions that
emulate (or extend) ‘well known’ functions, where we parrot those functions.
For example ‘fz printf’ or ‘fz strdup’.

In addition, we avoid using ‘get’ in function names as this is generally redundant.
In contrast, however, we do use ‘set’ where required. Consider for instance
fz aa level (to retrieve the current anti-aliasing level), and fz set aa level
(to update it).

MuPDF makes extensive use of reference counting (see section 24.3 Reference
Counting for more details). We reserve various words to indicate that reference
counting is being used:

new Indicates that this call creates a new object and returns a reference to it.
For example, fz new pixmap.

find Indicates that this call locates an object from somewhere (typically either from a cache, or from a set of standard objects), and returns a new
reference to it. For example, fz find color converter.

load Indicates that this call creates a new object and returns a reference to it.
This is akin to ‘new’, but carries the implication that the operation will
read some data and require some (possibly significant) amount of data
processing before the object is created. For example, fz load outline or
fz load jpeg.

open Indicates that this call will create a stream object, and return a reference
to it. For example, fz open document.

keep Indicates that this call will create a new reference to an existing referenced
object. For example, fz keep colorspace.

All of these calls return an object reference. It is the callers responsibility to
store this reference safely somewhere for the duration of the required lifespan of
the object, and to destroy that reference when the caller no longer requires it.

No function should return ownership of a reference without being named with
one of the reserved words above.

Once all the references to a given object are released, the system will remove
the object itself.

drop Indicates that this call will relinquish ownership of the object passed in.
For example, fz drop font.

Failure to drop references will result in memory leaks. Dropping references too
early may result in crashes due to objects being accessed after they have been
destroyed.

---

API functions to destroy objects that are not subject to reference counted can
be destroyed by calling functions using the words ‘drop’, ‘close’ or ‘free’.

In contrast to ‘find’ described above, we have one other reserved word regarding
searching:

lookup Indicates that the call will return a borrowed pointer (or a value). For
example, fz lookup pixmap converter.

When we have a structure already allocated, and we wish to initialise some or all
of its internal details, we use ‘init’. The matching pair to this should be named
’fin’. For example, fz cmm init profile is matched by fz cmm fin profile.

Some objects are created using functions using the verb ‘create’. Sometimes
these can be reference counted objects (e.g. ‘pdf create document’), in which
case they should be ‘drop’ped as usual. Non reference counted objects should
be ‘destroyed’ (e.g. fz destroy mutex.

##### 4.3 Types

Various different integer types are used throughout MuPDF.

In general:

❼ int is assumed to be at least 32 bits.

❼ short is assumed to be exactly 16 bits.

❼ char is assumed to be exactly 8 bits.

❼ array sizes, string lengths, and allocations are measured using size t.
size t is 32bit in 32bit builds, and 64bit on all 64bit builds.

❼ buffers of data use unsigned chars (or uint8 t).

❼ Offsets within files/streams are represented using int64 t on all builds
for simplicity.

Previously MuPDF used a fz off t type for file offsets. This changed size
according to build type or FZ LARGEFILE being defined, but this has been abandoned due to potential pitfalls. Having the API change between builds according
to different symbol definitions is poor form as it can lead to unexpected crashes.

In addition, we use floats (and doubles internally, though we avoid these in the
API where possible). These are assumed to be IEEE compliant.

---

### Chapter 5

## The Context

##### 5.1 Overview

The core MuPDF library is designed for simplicity, portability, and ease of
integration. For all these reasons, it has no global variables, has no thread
library dependencies, and has a well defined exception system to handle runtime
errors. Nonetheless, in order to be as useful as possible, clearly the library
must have some state and needs to be able to take advantage of multi-threaded
environments.

The solution to these seemingly conflicting requirements is the Context
(fz context).

Every caller to MuPDF should create a Context at the start of its use of the
library, and destroy it at the end. This Context (or one ‘cloned’ from it) will
then be passed in to every MuPDF API call.

Global State At its simplest, the Context contains global settings for the library. For instance, the default levels of anti-aliasing used by the text
and line art rendering routines are set in the Context, as is the default
style sheet for EPUB or FB2 files. In addition, the library stores its own
private information there too.

Error handling All error handling within MuPDF is done using the fz try/
fz catch constructs; see chapter 6 Error handling for more details.

These constructs can be nested, so rely on an exception stack maintained
within the context. As such it is vitally important that no two threads
use the same context at the same time. See section 5.4 Multi-threading
for more information.

Allocation When embedding MuPDF into a system it is often desirable to
control the allocators used. A set of allocator functions can be provided to the Context at creation time, and all allocations will be performed
using these. See chapter 7 Memory Management and The Store for more
information.

The Store MuPDF uses a memory cache to aid performance, and to avoid
repeated decoding of resources from the file. The store is maintained using
the context, and shared between a context and its clones. See chapter 7
Memory Management and The Store for more information.

Multi-threading MuPDF does not rely on threading itself, but it can be used
in a multi-threaded environment to give significant performance improvements. Any thread library can be used with MuPDF. A set of locking/
unlocking functions must be passed to the context at creation time, and
the library will use these to ensure it is thread safe. See section 5.4 Multithreading for more information.

##### 5.2 Creation

To create a context, use fz new context:

/*
fz_new_context: Allocate

context containing

global

state.

The global state contains
etc. Most functions in
able to reference the
freeing an allocated

an exception
MuPDF take a
global state. See
context.

stack, resource
context argument
fz_drop_context

store,
to be
for

alloc: Supply a custom
function pointers. Set
allocator. The context
data it points to must
lifetime of the context.

memory allocator
to NULL for the
will keep the
not be modified

through a set
standard library
allocator pointer,
or freed during

of
so the
the

locks: Supply a set of locks and functions to lock/unlock
them, intended for multi-threaded applications. Set to NULL
when using MuPDF in a single-threaded applications. The
context will keep the locks pointer, so the data it points to
must not be modified or freed during the lifetime of the
context.

max_store: Maximum size
it will start evicting
images. FZ_STORE_UNLIMITED
desired. Use FZ_STORE_DEFAULT

in bytes of the
cached resources
can be used
to get a

resource store, before
such as fonts and
if a hard limit is not
reasonable size.

Does not throw exceptions,

but may return

NULL.

*/

---

```
fz_context *fz_new_context(const fz_alloc_context *alloc, const
    fz_locks_context *locks, unsigned int max_store);
```

For example, a simple, single threaded program using the standard allocator
can just use:

```
fz_context *ctx = fz_new_context(NULL, NULL, FZ_STORE_UNLIMITED);
```

##### 5.3 Custom Allocators

In some circumstances it can be desirable to force all allocations through a set of
‘custom’ allocators. These are defined as a fz alloc context structure whose
address is passed in to fz new context. This structure must exist for the life
time of the returned fz context (and any clones).

typedef struct
{
void *user;
void *(*malloc)(void
void *(*realloc)(void
void (*free)(void *,
} fz_alloc_context;

```
                *, size_t);
*, void *, size_t);
                void *);
```

The malloc, realloc and free function pointers have essentially the same
semantics as the standard malloc, realloc and free standard functions, with
the exception that they take an additional initial argument - that of the user
value specified in the fz alloc context.

##### 5.4 Multi-threading

MuPDF itself does not rely on a thread system, but it will make use of one if one
is present. This is crucial to ensure that MuPDF can be called from multiple
threads at once.

A typical example of this might be in a multi-core processor on a printer. We
can interpret the PDF file to a display list, and then render ‘bands’ from that
display list to send to the printer. By using multiple threads we can render
multiple bands at once, thus vastly improving processing times.

In this example, although each thread will be rendering different things, they
will probably share some information - for instance the same font is likely to be
used in multiple bands. Rather than have every thread render all the glyphs that
it needs from the font independently, it would be nice if they could collaborate
and share results.

We therefore arrange that data structures such as the font cache can be shared between the different threads. This, however, brings dangers; what if two
threads try to write to the same data structure at once?

To save this being a problem, we rely on the user providing some locking functions for us.

/*
Locking functions

MuPDF is kept deliberately free
threading systems. As such, in
operation, we rely on callbacks

of any knowledge of particular
order for safe multi-threaded
to client provided functions.

A client is expected to provide FZ_LOCK_MAX number of mutexes,
and a function to lock/unlock each of them. These may be
recursive mutexes, but do not have to be.

If a client does not intend to use multiple threads, then it
may pass NULL instead of a lock structure.

In order to avoid deadlocks, we have one simple rule
internally as to how we use locks: We can never take lock n
when we already hold any lock i, where 0 <= i <= n. In order
to verify this, we have some debugging code, that can be
enabled by defining FITZ_DEBUG_LOCKING.

```typescript
typedef struct
{
    void *user;
void (*lock)(void *user, int
    void (*unlock)(void *user, int
} fz_locks_context;
enum {
    ...
    FZ_LOCK_MAX
};
```

```
lock);
  lock);
```

If MuPDF is to be used in a multi-threaded environment, then the user is
expected to define FZ LOCK MAX locks (currently 4, though this may change in
future), together with functions to lock and unlock them.

In pthreads, a lock might be implemented by pthread mutex t. In windows,
either Mutex or a CriticalSection might be used (the latter being more
lightweight).

These locks are not assumed to be recursive (though recursive locks will work
just fine).

---

To avoid deadlocks, MuPDF guarantees never to take lock *n* if that thread
already holds lock *m* (for *n >* m).

There are 3 simple rules to follow when using MuPDF in a multi-threaded
environment:

1. No simultaneous calls to MuPDF in different threads are allowed
to use the same context.

Most of time it is simplest just to use a different context for every thread;
just create a new context at the same time as you create the thread. See
section 5.5 Cloning for more information.

2. No simultaneous calls to MuPDF in different threads are allowed
to use the same document.

Only one thread can be accessing an document at a time. Once display
lists are created from that document, multiple threads can operate on
them safely.

The document can safely be used from several different threads as long as
there are safeguards in place to prevent the usages being simultaneous.

3. No simultaneous calls to MuPDF in different threads are allowed
to use the same device.

Calling a device simultaneously from different threads will cause it to get
confused and may crash. Calling a device from several different threads
is perfectly acceptable as long as there are safeguards in place to prevent
the calls being simultaneous.

##### 5.5 Cloning

The context contains the exception stack for the fz try/fz catch constructs.
As such trying to use the same context from multiple threads at the same time
will lead to crashes.

The solution to this is to ‘clone’ the context. Each clone will share the same
underlying store (and will inherit the same settings, such as allocators, locks
etc), but will have its own exception stack. Other settings, such as anti-alias
levels, will be inherited from the original at the time of cloning, but can be
changed to be different if required.

For example, in a viewer application, we might want to have a background
process that runs through the file generating page thumbnails. In order for this
not to interfere with the foreground process, we would clone the context, and
use the cloned context in the thumbnailing thread. We might choose to disable
anti-aliasing for the thumbnailing thread to trade quality for speed.

---

Any images decoded for the thumbnailing thread would live on in the store
though, and would hence be available should the viewers normal render operations need them.

To clone a context, use fz clone context:

/*
fz_clone_context: Make

a clone of

an existing context.

This function is meant to be used in multi-threaded
applications where each thread requires its own context, yet
parts of the global state, for example caching, are shared.
ctx: Context obtained from fz_new_context to make a copy of.
ctx must have had locks and lock/functions setup when created.
The two contexts will share the memory allocator, resource
store, locks and lock/unlock functions. They will each have
their own exception stacks though.

Does not throw exception,
*/
fz_context *fz_clone_context(fz_context

but may

```
                           return NULL.
*ctx);
```

For example:

```
fz_context *worker_ctx = fz_clone_context(ctx);
```

In order for cloned contexts to work safely, they rely on being able to
take locks around certain operations to make them atomic. Accordingly,
fz clone context will return NULL (to indicate failure) if the base context
did not have locking functions defined.

##### 5.6 Destruction

Once you have finished with a fz context (either your original one, or a ‘cloned’
one) you can destroy it using fz drop context.

/*
fz_drop_context: Free a context and its global state.
The context and all of its global state is freed, and any
buffered warnings are flushed (see fz_flush_warnings). If NULL
is passed in nothing will happen.
Does not throw exceptions.
*/
void fz_drop_context(fz_context *ctx);

---

For example:
fz_drop_context(ctx);

##### 5.7 Tuning

Some of MuPDF’s functionality relies on heuristics to make decisions. Rather
than hard code these decisions in the library code, the tuning context allows
callers to override the defaults with their own ‘tuned’ versions.

Currently, we have just 2 calls defined here, both to do with image handling,
but this may expand in future.

The first tuning function enables fine control over how much of an image MuPDF
should decode if it only requires a subarea:

/*
fz_tune_image_decode_fn: Given the width and height of an image,
the subsample factor, and the subarea of the image actually
required, the caller can decide whether to decode the whole image
or just a subarea.

arg: The caller supplied

opaque argument.

w, h: The width/height of the complete image.

l2factor: The log2 factor
decoded to (w>>l2factor,
subarea: The actual subarea
The tuning function is
*/
typedef void (fz_tune_image_decode_fn)(void
l2factor, fz_irect *subarea);

for subsampling (i.e. image will be
h>>l2factor)).
required for the current operation.
allowed to increase this in size if required.
*arg, int w, int h, int

The purpose of allowing larger areas to be decoded than are immediately required, is so that these larger areas can be placed into the cache. This may
mean that future requests can be satisfied from the cache rather than requiring
complete new decodes. An example of such a situation might be where MuPDF
is powering a viewer application, and a page is slowly panned onto screen revealing more and more of an image. These tuning functions put control over
such decisions back into the hands of the application author.

Having defined a function of this type to implement the desired strategy, it can
be set into the context using:

fz_tune_image_decode: Set the tuning function to use for

---

###### CHAPTER 5. THE CONTEXT

image decode.
image_decode: Function to use.
arg: Opaque argument to be passed to tuning function.
*/
void fz_tune_image_decode(fz_context *ctx, fz_tune_image_decode_fn
*image_decode, void *arg);

The second function allows fine control over the scaling used when images are
scaled:

/*
fz_tune_image_scale_fn:
image, together with the
decide whether we should

Given the source
actual required
use mitchell

width and height of
width and height,
scaling.

arg: The caller supplied

opaque argument.

dst_w, dst_h: The actual width/height required on the target device.

src_w, src_h: The source
Return 0 not to use the
scaler. All other values
*/
typedef int (fz_tune_image_scale_fn)(void
int src_w, int src_h);

width/height
Mitchell scaler,
reserved.

of the image.
1 to use the Mitchell
*arg, int dst_w, int dst_h,

Essentially this routine allows the application author to exercise control over
whether images are displayed with interpolation or not. Rather than simple linear interpolation, MuPDF uses the ‘Mitchell’ sampling function. This provides
subjectively better quality.

The default is to use the Mitchell scaler only when downscaling, to avoid details
‘dropping out’ of images, but by providing a tuning function, the application
author can choose to use it in more (or fewer) cases as desired.

Having defined a function of this type to implement the desired strategy, it can
be set into the context using:

/*
fz_tune_image_scale: Set
image scaling.
image_scale: Function to
arg: Opaque argument to be
*/

the tuning function to use for
use.
passed to tuning function.

---

```
void fz_tune_image_scale(fz_context *ctx, fz_tune_image_scale_fn
    *image_scale, void *arg);
```

##### 5.8 Summary

The basic usage of Contexts is as follows:

1. Call fz new context to create a context. Pass in any custom allocators
required. If you wish to use MuPDF from multiple threads at the same
time, you must also pass in locking functions. Set the store size appropriately.

2. Call fz clone context to clone the context as many times as you need;
typically once for each ‘worker’ thread.

3. Perform the operations required using MuPDF within fz try/fz catch
constructs.

4. Call fz drop context with each cloned context.

5. Call fz drop context with the original context.

###### Things to remember:

1. A fz context can only be used in 1 thread at a time.

2. A fz document can only be used in 1 thread at a time.

3. A fz device can only be used in 1 thread at a time.

4. A fz context shares the store with all the fz contexts cloned from it.

---

### Chapter 6

## Error handling

##### 6.1 Overview

MuPDF handles all its errors using an exception system. This is superficially
similar to C++ exceptions, but (as MuPDF is written in C) it is implemented
using macros that wrap the setjmp/longjmp standard C functions.

It is probably best not to peek behind the curtain, and just to think of these
constructs as being extensions to the language. Indeed, we have worked very
hard to ensure that the complexities involved are minimised.

Unless otherwise specified, all MuPDF API functions can throw exceptions, and
should therefore be called within a fz try/fz always/fz catch construct.

Specific functions that never throw exceptions include all those named
fz keep ..., fz drop ... and fz free. This, coupled with the fact that
all such ‘destructor’ functions will silently accept a NULL argument, makes the
fz always block an excellent place to clean up resources used throughout processing.

The general anatomy of such a construct is as follows:

fz_try(ctx)
{
/* Do stuff in here that might throw an exception.
* NEVER return from here. ’break’ can be used to
* continue execution (either in the always block or
* after the catch block). */
}
fz_always(ctx)
{
/* Anything in here will always be executed, regardless
* of whether the fz_try clause exited normally, or an

---

###### CHAPTER 6. ERROR HANDLING

* exception was
* that can themselves
* of the fz_always
* what is wanted!
* used to continue
* as appropriate.
}
fz_catch(ctx)
{
/* This block will
* the fz_try block
* anything we need
* fz/catch block,
* the error to the
* is rethrown (or
* continues after
}

thrown. Try to avoid calling functions
throw exceptions here, or the rest
block will be skipped-this is rarely
NEVER return from here. ’break’ can be
execution in, or after the catch block
*/
execute if (and only if) anything in
calls fz_throw. We should clean up
to. If we are in a nested fz_try/
we can call fz_rethrow to propagate
enclosing catch. Unless the exception
a fresh exception thrown), execution
this block. */

The fz always block is completely optional. The following is perfectly valid:

fz_try(ctx)
{
/* Do stuff here */
}
fz_catch(ctx)
{
/* Clean up from errors here */
}

In an ideal world, that would be all there is to it. Unfortunately, there are 2
wrinkles.

The first one, relatively simple, is that you must not return from within a fz try
block. To do so will corrupt the exception stack and cause problems and crashes.
To mitigate this, you can safely break out of the fz try, and execution will pass
into the fz always block (if there is one, or continue after the fz catch block
if not).

Similarly, you can break out of a fz always block, and execution will correctly
pass into or after the fz catch block as appropriate, but this is less useful in
practise.

The second one, is more convoluted. If you do not wish to understand the long
and complex reasons behind this, skip the following subsection, and just read
the corrected example that follows. As long as you follow the rules given in the
summary at the end, you will be fine.

---

###### 6.1.1 Why is fz var necessary?

As stated before fz try/fz catch are implemented using setjmp/longjmp, and
these can ‘lose’ changes to variables.

For example:

```c
house_t *build_house(fz_context *ctx)
{
    walls_t *w = NULL;
    roof_t  *r = NULL;
    house_t *h = NULL;

    fz_try(ctx)
    {
       w = make_walls();
       r = make_roof();
       h = combine(w, r); /* Note, NOT: return combine(w,r); */
    }
    fz_always(ctx)
    {
       drop_walls(w);
       drop_roof(r);
    }
    fz_catch(ctx)
    {
       /* Handle the error somehow. If we are nested within another
        * layer of fz_try/fz_catch, we can simply fz_rethrow. If
        * not, handle it in a way appropriate for this application,
        * perhaps by simply returning NULL. */
       return NULL;
    }
    return h;
}
```

In the above code (as well as throughout MuPDF), we follow the convention
that destructors always accept NULL. This makes cleanup code much simpler.

Reading through this code, it is fairly obvious what will happen if everything
works correctly. First we’ll make some walls, w, and a roof, r. Then we combine
the walls and the roof, to get our house, h. As part of this process, the house
would take references to the walls and roof as required. Next we tidy up our
local references to the walls and the roof, and we return the completed house
to our caller.

It’s more interesting to consider what will happen if we have failures.

First let’s consider what happens if the make walls fails. This will fz throw an
exception, and control will jump immediately to the fz always. This will drop
w and r (both of which are still NULL). The fz catch can then handle the error, either by returning NULL, to indicate failure, or perhaps by fz rethrowing the
error to an enclosing fz try/fz catch construct. No problems there.

So what happens when the failure occurs in make roof? Let’s run through the
code again.

This time, make walls succeeds, and w is set to this new value. Then make roof
fails, fz throwing an exception, and control will jump immediately to the
fz always. This will then try to drop w (now a valid value) and r (which is still
NULL). The fz catch can then handle the error, either by returning NULL, to
indicate failure, or perhaps by fz rethrowing the error to an enclosing fz try/
fz catch construct. All sounds quite plausible.

Unfortunately, if you try it, on some systems you will find that you have a
memory leak (or worse). When drop walls is called, sometimes you will find
that w has ‘lost’ its value.

This is due to an obscure part of the C specification that states that any changes
to the values of local variables made between a setjmp and a longjmp can be
lost. (In fact, the C specification goes further than this, and says that such
variables become ‘undefined’).

In fz try/fz catch terms, this means that any local variables set within the
fz try block can be ‘lost’ when either fz always or fz catch are reached.

Fortunately, there is a fix for this, fz var. By calling fz var(w); before the
fz try we can ‘protect’ variable w from such unwanted behaviour.

It’s not really necessary to know how this works, but for those interested, a quick
explanation. The ‘loss’ of the value occurs because the compiler can postpone
writing the value back into the storage location for the variable (or can choose to
just hold it in a register). The call to fz var passes the address of the variable
out of scope; this forces the compiler not to hold it in a register. Further, the
compiler has no way of knowing whether any functions it calls might access
that location, so it needs to make sure that the variable value is written back on
every function call - such as longjmp. Hence the variable is magically protected,
and is guaranteed not to lose its value, whether an exception is thrown or not.

Calls to fz var are very low cost (but are not NOPs), so erring on the side of
caution and calling fz var on more than you need to will probably not hurt.

###### 6.1.2 Example: How to protect local variables with fz var

A corrected version of the above example is therefore:

```c
house_t *build_house(fz_context *ctx)
{
    walls_t *w = NULL;
    roof_t  *r = NULL;
    house_t *h = NULL;
```

---

```c
    fz_var(w);
    fz_var(r);

    fz_try(ctx)
    {
       w = make_walls();
       r = make_roof();
       h = combine(w, r); /* Note, NOT: return combine(w,r); */
    }
    fz_always(ctx)
    {
       drop_walls(w);
       drop_roof(r);
    }
    fz_catch(ctx)
    {
       /* Handle the error somehow. If we are nested within another
        * layer of fz_try/fz_catch, we can simply fz_rethrow. If
        * not, handle it in a way appropriate for this application,
        * perhaps by simply returning NULL. */
       return NULL;
    }
    return h;
}
```

Note the calls to fz var. These warn the compiler that it should take care not
to lose updates to w or r if an exception is thrown in the fz try. See Rule 5 in
section 6.4 Summary below.

##### 6.2 Throwing exceptions

Most client code need never worry about anything more than catching exceptions thrown by the core. If you are implementing your own devices or extending
the core of MuPDF, then you will need to know how to generate (and pass on)
your own exceptions.

An exception is constructed and thrown from an integer code and a printf like
string:

enum
{
FZ_ERROR_NONE =
FZ_ERROR_MEMORY
FZ_ERROR_GENERIC
FZ_ERROR_SYNTAX
FZ_ERROR_TRYLATER
FZ_ERROR_ABORT =

```
                0,
                = 1,
= 2,
                = 3,
= 4,
5,
```

---

FZ_ERROR_COUNT
};

```
void fz_throw(fz_context *ctx, int errcode, const char *, ...);
```

In almost all cases, you should be using FZ ERROR GENERIC, for example:

```
fz_throw(ctx, FZ_ERROR_GENERIC, "Failed to open file ’%s’", filename);
```

FZ ERROR MEMORY is reserved for exceptions thrown due to a memory allocation
failing. This will rarely be thrown by application code; the typical generators
of such exceptions are fz malloc/fz calloc/fz realloc etc.

FZ ERROR SYNTAX is reserved for exceptions thrown during interpretation of document files due to syntax errors. This enables the interpreter code to keep track
of how many syntax errors have been found in a file, and to abort interpretation
after a reasonable number have been passed.

FZ ERROR TRYLATER is reserved for exceptions thrown due to lack of data in
progressive mode (see chapter 18 Progressive Mode for more details). Catching
an error of this type can trigger different handling, whereby the operation is
retried when more data has arrived.

FZ ERROR ABORT is reserved for exceptions that should stop any ongoing operations; for instance, while looping over the annotations on a page to render
them, most exceptions are caught at the top level and ignored, ensuring that a
single broken annotation doesn’t cause subsequent annotations to be skipped.
FZ ERROR ABORT can be used to override this behaviour and cause the annotation
rendering process to end as swiftly as possible.

##### 6.3 Handling exceptions

Once you have caught an exception, most code will simply tidy up any loose
resources (to prevent leaks), and rethrow the exception up to a higher layer
handler.

At the top level of the program, clearly this is not an option. The catch clause
needs to return the error using whatever process the calling program is using
for error handling.

Details of the message from the caught error can be read (from inside the
fz catch block) using:

```
const char *fz_caught_message(fz_context *ctx);
```

The error will remain readable in this way until the next use of fz try/fz catch
on that same context.

---

Some code may choose to swallow the error and retry the same code again in a
different manner. To facilitate this, we can find out the type of error using:

```
int fz_caught(fz_context *ctx);
```

See section 6.2 Throwing exceptions for a list of the possible exception types.

For example, if an exception was thrown whilst attempting to render a page to
a full page bitmap, it is entirely possible that this might be due to running out
of memory. An application might reasonably decide to retry the render doing a
strip at a time.

If, however, the render failed because of a corrupt file we’d gain nothing by
retrying - hence the application should check the type of the exception to ensure
it was a FZ ERROR MEMORY before trying the alternative technique.

To simplify the job of deciding whether to pass on exceptions of a given type,
we have a convenience function that with rethrow just a particular type:

```
void fz_rethrow_if(fz_context *ctx, int errcode);
```

##### 6.4 Summary

The basic exception handling rules are as follows:

1. All MuPDF functions except those that explicitly state otherwise, throw
exceptions on errors, and must therefore be called from within a fz try/
fz catch construct.

2. A fz try block must be paired with a fz catch block, and optionally a
fz always block can appear between them.

3. Never return from a fz try block.

4. A fz try block will terminate when control reaches the end of the block,
or when break is called.

5. Any local variable that is changed within a fz try block may lose its value
if an exception occurs, unless protected by fz var call.

6. The contents of the fz always block will always be executed (after the
fz try block and before the fz catch block, if appropriate).

7. If an exception is thrown during the fz try block, control will jump to
the fz always block (if there is one) and then continue to the fz catch
block.

---

### Chapter 7

# Memory Management and The Store

##### 7.1 Overview

While MuPDF is running, it holds various objects in memory, and passes them
between its various components. For instance, MuPDF might read a path definition in in the PDF interpreter, and pass it first into the display list and then
on into the renderer.

To avoid needless copying of data, a reference counting scheme is used. Each
significant object has a reference count, so that when one area of the code
retains a reference to something (perhaps the display list), the data need not
be copied wholesale. In the above example, the PDF interpreter might hold
one reference, and first the display list and then the renderer might take others.
Some references are held just for a short length of time, but others can persist
for a much longer period.

During the course of displaying files, MuPDF loads various resources into memory, such as fonts and images. By holding these resources in memory throughout
the processing of the file we can avoid reloading them each time they are required.

As the document is rendered, more memory is needed to hold rendered versions
of glyphs from the font, or decoded versions of images. By keeping these decoded
versions around in memory, we can avoid the need to re-decode them the next
time we need the same glyph, or the same image.

Keeping all this data around can end up using a large amount of memory, which
may be infeasible for some systems. Equally, not keeping any of it around will
result in a drastic performance drop.

---

The solution is to keep as much around as can conveniently fit in memory, but
not so much that we start to run out for other needs. MuPDF achieves this
using a mechanism known as “The Store”.

The Store is a mechanism for holding blocks of data likely to be reusable. Whenever MuPDF needs such a block of data, it checks the Store to see if the data
is there already - if it is, it can be instantly reused. If not the code forms the
data itself (loading it, calculating it, or decoding it etc), and then puts it into
the Store.

The MuPDF allocation code is tied into the Store, so that if an allocation
ever fails, objects are evicted from the Store, and the allocation retried. This
‘scavenging’ of memory means that we can safely keep lots of cached data around
without ever worrying that it will cause us to run out of memory.

##### 7.2 Creating the Store

The Store is created as part of the fz new context call, (see the Context chapter) and is shared with any contexts obtained with fz clone context. The
‘store limit’ is specified as a byte size as part of this call. A special value of
FZ STORE UNLIMITED is used to indicate that no amount of memory is too much.

##### 7.3 Reacting to Out of Memory events

As a last resort, applications using MuPDF can react to low memory events by
changing their strategy. For example, if we fail to render a band of data due to
an allocation failure, we might back off and try a smaller band size. Alternatively, we might choose to dispense with the display list, and to reinterpret the
underlying file directly each time, trading speed for memory.

To this end, all exceptions thrown due to allocation failures have the
FZ ERROR MEMORY type, enabling callers to easily distinguish them using
fz caught and to react accordingly.

###### 7.3.1 Implementation

Further information on The Store can be found in chapter 24 Store Internals in
Part II.

---

### Chapter 8

## The Document interface

##### 8.1 Overview

Although MuPDF handles multiple different file formats, it offers a unified API
for dealing with them. The fz document API allows all the common operations
to be performed on a document, hiding the implementation specifics away from
the caller.

Not all functions are available on all document types (for instance, JPEG files
do not support annotations), but the API returns sane values.

##### 8.2 Opening/Closing a document

The simplest way to load a document is to load it from the local filing system:

/*
fz_open_document: Open a
Open a document file and
objects can be located.
documents (without actually
The returned fz_document
document related functions.
filename: a path to a file
*/
fz_document *fz_open_document(fz_context

PDF, XPS or
read its basic
MuPDF will try
changing
is used when
as it would

CBZ document.
structure so pages and
to repair broken
the file contents).
calling most other
be given to open(2).
*ctx, const char *filename);

For embedded systems, or secure applications, the use of a local filing system
may be inappropriate, so an alternative is available whereby documents can be opened from a fz stream. See chapter 12 The Stream interface for more details
on fz streams.

/*
fz_open_document_with_stream: Open a PDF, XPS or CBZ document.
Open a document using the specified stream object rather than
opening a file on disk.
magic: a string used to detect document type; either a file name or
mime-type.
*/
fz_document *fz_open_document_with_stream(fz_context *ctx, const char
*magic, fz_stream *stream);

Almost any data source can be wrapped up as a fz stream; see chapter 12 The
Stream interface for more details.

In common with most other objects in MuPDF, fz documents are reference
counted:

/*
fz_keep_document: Keep a reference to an open document.
Does not throw exceptions.
*/
fz_document *fz_keep_document(fz_context *ctx, fz_document *doc);
/*
fz_drop_document: Release an open document.
The resource store in the context associated with fz_document
is emptied, and any allocations for the document are freed when
the last reference is dropped.
Does not throw exceptions.
*/
void fz_drop_document(fz_context *ctx, fz_document *doc);

Once the last reference to the document is dropped, all resources used by that
document will be released, including those in the Store.

##### 8.3 Handling password protected documents

Some document types (such as PDF) can require passwords to allow the file to
be opened. After you have obtained a fz document, you should therefore check
whether it needs a password using fz needs password:

---

/*
fz_needs_password: Check if a document is encrypted with a
non-blank password.
Does not throw exceptions.
*/
int fz_needs_password(fz_context *ctx, fz_document *doc);

If a password is required, you can supply one using fz authenticate password:

/*
fz_authenticate_password: Test if the given password can
decrypt the document.
password: The password string to be checked. Some document
specifications do not specify any particular text encoding, so
neither do we.
Returns 0 for failure to authenticate, non-zero for success.
For PDF documents, further information can be given by examining
the bits in the return code.
Bit 0 => No password required
Bit 1 => User password authenticated
Bit 2 => Owner password authenticated
Does not throw exceptions.
*/
int fz_authenticate_password(fz_context *ctx, fz_document *doc, const
char *password);

##### 8.4 Handling reflowable documents

Some document types (such as EPUB) require the contents to be laid out before
they can be rendered. This is done by calling fz layout document:

/*
fz_layout_document: Layout reflowable document types.
w, h: Page size in points.
em: Default font size in points.
*/
void fz_layout_document(fz_context *ctx, fz_document *doc, float w,
float h, float em);

Any non-reflowable document types (such as PDF) will ignore this layout re- quest.

The results of the layout will depend both upon a target width and height,
a given font size, and the CSS styles in effect. MuPDF has an inbuilt set of
default CSS styles that will be used if a document does not provide its own. In
addition, the user can provide a final set that will override any rules found in
the default sets. In this way, the appearance of the rendered document can be
changed (perhaps by changing document colours or font styles/sizes).

Documents can be laid out multiple times to allow changes in these properties
to take effect.

MuPDF provides its own default CSS style sheet, but this can be overridden by
the user CSS style sheet in the context:

/*
fz_user_css: Get the user stylesheet source text.
*/
const char *fz_user_css(fz_context *ctx);
/*
fz_set_user_css: Set the user stylesheet source text for use with
HTML and EPUB.
*/
void fz_set_user_css(fz_context *ctx, const char *text);

The user CSS style sheet is supplied as a null terminated C string.

When the CSS or the screen size is changed, and the document relaid out,
content moves. In order for applications to be able to not lose the readers place,
MuPDF offers a mechanism for making a bookmark and then looking it up
again after the content has been laid out to a new position.

/*
Create a bookmark for the given page, which can be used to find the
same location after the document has been laid out with different
parameters.
*/
fz_bookmark fz_make_bookmark(fz_context *ctx, fz_document *doc, int
page);
/*
Find a bookmark and return its page number.
*/
int fz_lookup_bookmark(fz_context *ctx, fz_document *doc, fz_bookmark
mark);

---

##### 8.5 Getting Pages from a document

Once you have a laid out document, you presumably want to be able to do
something with it. The first thing to know is how many pages it contains. This
is achieved by calling fz count pages:

/*
fz_count_pages: Return the number
May return 0 for documents with
*/
int fz_count_pages(fz_context *ctx,

of pages in document
no pages.
fz_document *doc);

For document types like images, they appear as a single page. If you forget to
lay out a reflowable document, this will trigger a layout for a default size and
return the required number of pages.

Once you know how many pages there are, you can fetch the fz page object for
each page required:

/*
fz_load_page: Load a page.
After fz_load_page is it possible to retrieve the size of the
page using fz_bound_page, or to render the page using
fz_run_page_*. Free the page by calling fz_drop_page.
number: page number, 0 is the first page of the document.
*/
fz_page *fz_load_page(fz_context *ctx, fz_document *doc, int number);

The pages of a document with *n* pages are numbered from 0 to *n*-1.
In common with most other object types, fz pages are reference counted:

/*
fz_keep_page:
Does not throw
*/
fz_page
/*
fz_drop_page:
Does not throw
*/
void fz_drop_page(fz_context

Keep a reference to a loaded page.
exceptions.
*fz_keep_page(fz_context *ctx, fz_page *page);
Free a loaded page.
exceptions.
*ctx, fz_page *page);

---

Once the last reference to a page is dropped, the resources it consumes are all
released automatically.

##### 8.6 Anatomy of a Page

In MuPDF terminology (largely borrowed from PDF) Pages consist of Page
Contents, Annotations, and Links.

Page Contents (or just Contents) are typically the ordinary printed matter that
you would get on a page; the text, illustrations, any headers or footers, and
maybe some printers marks.

Annotations are normally extra information that is overlaid on the top of these
page contents. Examples include freehand scribbles on the page, highlights/
underlines/strikeouts overlaid on the text, sticky notes etc. Annotations can be
included when the document is originally authored, but, frequently, are added
later by people as they read the document.

Annotations also serve as the key components that allow interactivity in PDF
documents.

More details can be found in chapter 21 Annotations, Links and Interaction.

##### 8.7 Color Considerations

Some formats, notably PDF, contain significant extra information to enable a
high quality color managed workflow. The document interface (and the related
page interface) have some methods to enable this.

Documents can have a defined ‘output intent’ that governs the color space (and
profile) used for rendered output:

/*
Find the output intent colorspace if the document has defined one.
*/
fz_colorspace *fz_document_output_intent(fz_context *ctx, fz_document
*doc);

Callers will typically interrogate this before creating their output pixmaps if
they want to honour it.

Each page in PDF can be authored with specific spot colors (inks) in mind.
Details of these can be obtained from:

/*
fz_page_separations: Get the
This will be NULL, unless the
separations (such as gproof,
so, if there are no separations

separations details
format specifically
or PDF files). May
on a page.

for a page.
supports
be NULL even

---

Returns a reference that must be dropped.
*/
fz_separations *fz_page_separations(fz_context *ctx, fz_page *page);

The returned object will be NULL for all document formats that do not support
spot colors (at the time of writing, all but PDF). For PDF, the object will be
NULL for all pages that do not make use of separations.

More information about using these objects can be found in section 9.5.2 Advanced Rendering - Overprint and Spots.

##### 8.8 Rendering Pages

To render a page, you first need to know how big it is. This can be discovered
by calling fz bound page, passing a fz rect in to be populated:

/*
fz_bound_page: Determine the size of a page at 72 dpi.

Does not throw exceptions.
*/
fz_rect *fz_bound_page(fz_context *ctx, fz_page *page, fz_rect *rect);

MuPDF operates on page contents (and annotations/widgets) by processing
them to a Device. There are various different devices in MuPDF (and you can
implement your own). See chapter 9 The Device interface for more information.
For now, just consider devices to be things that are called with each of the
graphical items on the page in turn.

The simplest way to process a page is to call fz run page:

/*
fz_run_page: Run a page through a device.

page: Page obtained from fz_load_page.

dev: Device obtained from fz_new_*_device.

transform: Transform to
scaling and rotation, see
Set to fz_identity if no

apply to page. May include for example
fz_scale, fz_rotate and fz_concat.
transformation is desired.

cookie: Communication mechanism between caller and library
rendering the page. Intended for multi-threaded applications,
while single-threaded applications set cookie to NULL. The
caller may abort an ongoing rendering of a page. Cookie also
communicates progress information back to the caller. The fields inside cookie are continually updated while the page is
rendering.
*/
void fz_run_page(fz_context *ctx, fz_page *page, fz_device *dev, const
fz_matrix *transform, fz_cookie *cookie);

This will cause each graphical object from the page contents and annotations
to be transformed, and fed to the device.

For finer control, you may wish to run the page contents and the annotations
for a page separately:

/*
fz_run_page_contents:
page content, without

Run a page through a device. Just the main
the annotations, if any.

*/

page: Page obtained from

fz_load_page.

dev: Device

obtained

from fz_new_*_device.

transform: Transform to apply to page. May include for example
scaling and rotation, see fz_scale, fz_rotate and fz_concat.
Set to fz_identity if no transformation is desired.

cookie:
rendering the
while
caller may
communicates
fields inside
rendering.

Communication
page.
single-threaded
abort an
progress
cookie

mechanism between
Intended for
applications set
ongoing rendering
information back
are continually

caller and library
multi-threaded applications,
cookie to NULL. The
of a page. Cookie also
to the caller. The
updated while the page is

```
void fz_run_page_contents(fz_context *ctx, fz_page *page, fz_device
    *dev, const fz_matrix *transform, fz_cookie *cookie);
```

/*
fz_run_page_annots: Run the annotations on a page through a device.
*/
void fz_run_page_annots(fz_context *ctx, fz_page *page, fz_device *dev,
const fz_matrix *transform, fz_cookie *cookie);

These functions enable viewer applications to generate separate display lists for
page contents and annotations. This can be useful if annotations are frequently
changed, as it allows regeneration/redraw to happen on a per-annotation rather
than per-page level.

All of these functions (fz run page, fz run page contents,
fz run page annots) take a fz cookie pointer. The Cookie is a lightweight
way of controlling the processing of the page. For more details, see section 9.3

---

Cookie. For most simple cases this can be NULL.

##### 8.9 Presentations

Some file formats, such as PDF can be used as ‘presentations’, where pages
are displayed as a slideshows - a form of poor man’s PowerPoint if you will.
Essentially each page contains a record that says how long it should be displayed
for before transitioning to the next page with a given graphical effect.

The core MuPDF library is never responsible for actually presenting a page to
the user, so it is therefore not possible to expect it to cope with handling all the
work required by such transitions.

What it can do is to help in 2 particular areas. Firstly, it can provide some functions to aid the caller in the task of querying the transitions required. Secondly,
it can help in providing some helper functions to generate bitmaps of various
stages of common transitions.

###### 8.9.1 Querying

We define a structure type to hold the details of arbitrary transitions, together
with some opaque state:

```csharp
enum {
    FZ_TRANSITION_NONE = 0, /* aka ’R’ or ’REPLACE’ */
    FZ_TRANSITION_SPLIT,
    FZ_TRANSITION_BLINDS,
    FZ_TRANSITION_BOX,
    FZ_TRANSITION_WIPE,
    FZ_TRANSITION_DISSOLVE,
    FZ_TRANSITION_GLITTER,
    FZ_TRANSITION_FLY,
    FZ_TRANSITION_PUSH,
    FZ_TRANSITION_COVER,
    FZ_TRANSITION_UNCOVER,
    FZ_TRANSITION_FADE
};

typedef struct fz_transition_s
{
    int type;
    float duration; /* Effect duration (seconds) */

    /* Parameters controlling the effect */
    int vertical; /* 0 or 1 */
    int outwards; /* 0 or 1 */
    int direction; /* Degrees */
    /* Potentially more to come */
```

---

###### CHAPTER 8. THE DOCUMENT INTERFACE

/* State variables for use of the transition code */
int state0;
int state1;
} fz_transition;

Armed with such a structure, we can call a function to get it filled out:

/*
fz_page_presentation: Get the presentation details for a given page.
transition: A pointer to a transition struct to fill out.
duration: A pointer to a place to set the page duration in seconds.
Will be set to 0 if no transition is specified for the page.
Returns: a pointer to the transition structure, or NULL if there is
no
transition specified for the page.
*/
fz_transition *fz_page_presentation(fz_context *ctx, fz_page *page,
fz_transition *transition, float *duration);

This structure is defined to be sufficient to encapsulate the currently defined
PDF transition types; it may be extended in future if other formats require
more expressiveness.

Callers are free to directly implement their transitions using the information
herein, or else they can make use of a helper function.

###### 8.9.2 Helper functions

Details of a helpful routine for displaying some of these transitions can be found
in chapter 41 Transitions.

---

### Chapter 9

# The Device interface

##### 9.1 Overview

In many ways, the Device interface is the heart of MuPDF.

When any given document handler is told to run the page (fz run page) the appropriate document interpreter serialises the page contents as a series of graphical operations, and calls the device interface to perform these operations.

Many different implementations of the device interface exist within MuPDF.
The most obvious one is the Draw device. When this is called, it renders the
graphical objects in turn into a Pixmap.

Alternatively we have the Structured Text device that captures the text output and forms it into an easily processable structure (for searching, or text
extraction).

Some devices, such as the SVG Output device, repackage the graphical objects
into a different format. The end product of these devices is a new document
with (as much as possible) the same overall appearance as the initial page.

Finally, devices such as the Display List device manage to be both implementers
of the interface, and callers of it. Callers can run page contents to the Display
List device just once, and then replay it quickly many times over to other devices;
ideal for rendering pages in bands, or repeatedly redrawing as a viewer pans and
zooms around a document.

By implementing new devices callers can tap the power of MuPDF in new and
interesting ways, perhaps to harness specific hardware facilities of a device.

---

##### 9.2 Device Methods

Every Device in MuPDF is an extension of the fz device structure. This
contains a series of function pointers to implement the handling of different
types of graphical object.

These function pointers are exposed to callers via convenience functions. These
convenience functions should always be used in preference to calling the function pointers direct, as they perform various behind the scenes housekeeping
functions. They also cope with the function pointers being NULL, as can permissibly happen when a device is not interested in a particular class of graphical
object.

We will not describe these device functions here, but rather defer them to chapter 25 Device Internals in Part 2. While it is perfectly permissible for callers to
call the device convenience functions themselves, the vast majority of application authors will never do so, and will simply treat each fz device as a ‘black
box’ to be passed to the interpretation functions (see section 8.8 Rendering
Pages).

##### 9.3 Cookie

The cookie is a lightweight mechanism for controlling and detecting the behaviour of a given interpretation call (i.e. fz run page, fz run page contents,
fz run annot, fz run display list etc).

To use the cookie, a caller should simply define:

```
fz_cookie *cookie = { 0 };
```

set any required fields, for example:

```
cookie.incomplete_ok = 1;
```

and then pass &cookie as the last parameter to the interpretation call, for
example:

```
fz_run_page(ctx, page, dev, transform, &cookie);
```

The contents and definition of fz cookie are even more subject to change than
other structures, so it is important to always initialise all the subfields to zero.
The safest way to do this is as given above. If new fields are added to the
structure, callers code should not need to change, and the default behaviour of
zero-valued new fields will always remain the same.

---

###### 9.3.1 Detecting errors

When displaying a page, if we hit an error, what should we do?

We could choose to stop interpretation entirely, but that would mean that a
relatively unimportant error (such as a missing or broken font) would prevent
us getting anything useful out of a page.

We could choose to ignore the errors and continue, but that would be a problem
for (say) a print run, where it would undesirable for us to print 1000 copies of
a document only to discover that it’s missing an image.

The strategy taken by MuPDF is to swallow errors during interpretation, but
keep a count of them in the errors field within the cookie. That way callers can
check that cookie.errors == 0 at the end to know whether a run completed
without incident.

###### 9.3.2 Using the cookie with threads

Content interpretations can take a (relatively) long time. Once one has been
started, it can be useful a) to know how far through processing we are, and b)
to be able to abort processing should the results of a run no longer be required.

As a run progresses, 2 fields in the cookie are updated. Firstly, progress will
be set to a number that increases as progress is made. Think of this informally
as being the number of objects that have been processed so far. In some cases
(notably when processing a display list) we can know an upper bound for this
value, and this value will be given as progress max. In cases where no upper
bound is known, progress max will be set to -1. It is possible that the upper
bound may start as -1, and then change to a known value later.

These values are intended to enable user feedback to be given, and should not
be taken as guarantees of performance.

While running content, the interpreter periodically checks the abort field of the
cookie. If it is discovered to be non zero, the rest of the content is ignored.

If the caller decides that it does not need the results of a run once it has been
started (perhaps the user changes the page, or closes the file), then it should
therefore set the abort field of the cookie to 1.

No guarantees are made about how often the cookie is checked, nor about how
fast an interpreter will respond to the abort field once it is set. Setting the abort
flag will never hurt, and will frequently help, however. Once the flag has been
set to 1, it should never be reset to 0, as the results will be unpredictable.

Resources used by a run cannot be released until the end of a run, regardless of
the setting of abort. Callers still need to wait for the fz run page (or other)
call to complete before the page etc can be safely dropped.

---

###### 9.3.3 Using the cookie to control partial rendering

The cookie also has a role to play when working in Progressive Mode. The
incomplete ok and incomplete fields are used for this. See chapter 18 Progressive Mode for more details.

##### 9.4 Device Hints

Device Hints are a mechanism that enables control over the behaviour of a
device, and to interpreters calling to that device. Informally they offer hints
about what a device is going to do and therefore what callers need to worry
about.

Device hints take the form of bits in an int that can be enabled (set) or disabled
(cleared). Callers can query these hints to customise their behaviour.

/*
fz_enable_device_hints : Enable hints in a device.
hints: mask of hints to enable.
*/
void fz_enable_device_hints(fz_context *ctx, fz_device *dev, int hints);
/*
fz_disable_device_hints : Disable hints in a device.
hints: mask of hints to disable.
*/
void fz_disable_device_hints(fz_context *ctx, fz_device *dev, int hints);

Some devices set the hints to non-zero default values.

For example, when running a text-extraction operation (as used to implement
text search), there is little point in handling images, or shadings. The text
extraction device therefore sets FZ IGNORE IMAGE and FZ IGNORE SHADE. The
interpretation functions (such as fz run page or fz run display list can then
not bother to prepare images for calling into the device, improving performance.

If, however, you wish to extract the page content to an html file, you might
want to include images in this output. So for this, you would disable the
FZ IGNORE IMAGE hint before running the extraction, and the text extraction
device would know to include them in its output structures.

The set of hints is subject to expansion in future, but is currently defined to be:

enum
{
/* Hints */
FZ_DONT_INTERPOLATE_IMAGES = 1,

---

```
    FZ_MAINTAIN_CONTAINER_STACK = 2,
    FZ_NO_CACHE = 4,
};
```

FZ DONT INTERPOLATE IMAGES being enabled prevents the draw device performing interpolation. MuTool Draw uses this to inhibit interpolation when antialiasing is disabled. Finer control over this can now be given using the Tuning
Context (see section 5.7 Tuning).

FZ MAINTAIN CONTAINER STACK being enabled helps devices by causing MuPDF
to maintain a stack of containers. This effectively moves some logic that would
have to be in several devices into a place where it can be easily reused. Currently
the only device that makes use of this is the SVG device, but it is hoped that
more will use it in future.

FZ NO CACHE being enabled tells the interpreter to try to avoid caching any
objects after the end of the content run. This can be used, for example, when
searching a PDF for a text string to avoid pulling all the images, shadings, fonts
etc and other resources for pages into memory at the expense of those that are
used on the current page.

##### 9.5 Inbuilt Devices

MuPDF comes with a selection of devices built in, though this should not be
taken as a definitive list. It is expected that other devices will be written to
extend MuPDF - indeed some embeddings of MuPDF already include their own
devices.

###### 9.5.1 BBox Device

The BBox device is a simple device that calculates the bbox of all the marking
operations<sup>1</sup> on a page.

/*
fz_new_bbox_device:
box of all marks on a
The returned bounding
boxes of all objects
*/
fz_device

Create a device to compute the bounding
page.
box will be the union of all bounding
on a page.
*fz_new_bbox_device(fz_context *ctx, fz_rect *rectp);

The fz rect passed to the fz new bbox device must obviously stay in scope
for the duration of the life of the device as it will be updated when the device
is closed with the bounding box for the contents.

<sup>1</sup> A marking operation is any graphical operation that causes a mark to appear on the page.

---

###### 9.5.2 Draw Device

The Draw device is the core renderer for MuPDF. Every draw device instance
is constructed with a destination Pixmap (see section 10.3 Pixmaps for more
details), and each graphical object passed to the device is rendered into that
pixmap.

/*
fz_new_draw_device: Create a device to draw on a pixmap.
dest: Target pixmap for the draw device. See fz_new_pixmap*
for how to obtain a pixmap. The pixmap is not cleared by the
draw device, see fz_clear_pixmap* for how to clear it prior to
calling fz_new_draw_device. Free the device by calling
fz_drop_device.
*/
fz_device *fz_new_draw_device(fz_context *ctx, fz_pixmap *dest);

Most of the time we render complete pixmaps, but a mechanism exists to allow
us to render a given bbox within a pixmap:

/*
fz_new_draw_device_with_bbox: Create a device to draw on a pixmap.
dest: Target pixmap for the draw device. See fz_new_pixmap*
for how to obtain a pixmap. The pixmap is not cleared by the
draw device, see fz_clear_pixmap* for how to clear it prior to
calling fz_new_draw_device. Free the device by calling
fz_drop_device.
clip: Bounding box to restrict any marking operations of the
draw device.
*/
fz_device *fz_new_draw_device_with_bbox(fz_context *ctx, fz_pixmap
*dest, const fz_irect *clip);

This can be useful for updating particular areas of a page (for instance when an
annotation has been edited or moved) without redrawing the whole thing.

During the course of rendering, the draw device may create new temporary
internal pixmaps to cope with transparency and grouping. This is invisible to
the caller, and can safely be considered an implementation detail, but should
be considered when estimating the memory use for a given rendering operation.
The exact number and size of internal pixmaps required depends on the exact
complexity and makeup of the graphical objects being displayed.

To limit memory use, a typical strategy is to render pages in bands; rather than
creating a single pixmap the size of the page and rendering that, create pixmaps
for ’slices’ across the page, and render them one at a time. The memory savings are not just seen in the cost of the basic pixmap, but also serve to limit the sizes
of the internal pixmaps used during rendering.

The cost for this is that the page contents do need to be run through repeatedly.
This can be achieved by reinterpreting directly from the file, but that can be
expensive. The next device provides a route to help with this.

###### Advanced Rendering - Overprint and Spots

Most formats define pages in terms of some fairly simple ‘well known’ colorspaces, like RGB and CMYK. Some formats (notably PDF) are much more
powerful, and allow pages to be constructed with a range of non-standard ‘spot’
inks.

When combined with advanced features such as overprinting, care needs to be
taken to ensure that the rendering is exactly as expected.

For example, if a PDF page is constructed to render a page using overprinting
it only makes strict sense to render this to a CMYK (or a CMYK + Spots)
pixmap. With (say) an RGB pixmap, CMYK colors would be mapped down to
RGB as they are plotted, losing the information required to correctly overprint
later graphical objects.

Nonetheless, while we might want to get a ‘true’ rendition of the page, we might
require it ultimately to appear as an RGB pixmap. As such what we really want
is to get a ‘simulation’ of how the overprint would work.

One way to work would be to call the draw device and request a CMYK + Spots
rendering, and then to require the caller to convert this to their desired target
colorspace manually. This is not in keeping with the general desire in MuPDF
to encapsulate functionality in a friendly way.

Therefore, the draw device examines the ‘separations’ field of the pixmap that
it is called with to decide how to render.

If there is no separations value supplied (i.e. it is NULL), then the draw device
assumes that no form of overprint (or overprint simulation) is required.

If there is a separations value, and there is at least one separation that is not
entirely disabled, then the draw device will draw internally to a CMYK + Spots
pixmap (where the spots are the non-disabled separations from the separations
value). This rendering can safely proceed with overprint processing enabled.

At the end of the render, the draw device will convert down from the CMYK +
Spots pixmap to the colorspace of the initial pixmap. Any spot colorants present
in the initial pixmap will be populated from the rendered one; any spots that
aren’t will be converted down to process colors.

Thus by creating the initial pixmap passed into the draw device using a separations object with the colorants correctly set to be composite/spots/disabled
as required, overprint or overprint simulation can be controlled as required.

---

###### 9.5.3 Display List Device

The Display list device simply records all the calls made to it in a list. This
list can then be played back later, potentially multiple times and with different
transforms, to other devices.

/*
fz_new_list_device: Create a rendering device for a display list.

When the device is rendering a page it will populate the
display list with drawing commsnds (text, images, etc.). The
display list can later be reused to render a page many times
without having to re-interpret the page from the document file
for each rendering. Once the device is no longer needed, free
it with fz_drop_device.

list: A display list that the list device takes ownership of.
*/
fz_device *fz_new_list_device(fz_context *ctx, fz_display_list *list);

For more details of the uses of Display Lists, see chapter 11 Display Lists.

###### 9.5.4 PDF Output Device

The PDF Output device is still a work in progress, as its handling of fonts is
incomplete. Nonetheless for certain classes of files it can be useful.

End users will probably prefer to use the document writer interface (see chapter 15 The Document Writer interface) which wraps this class up, rather than
call it directly. Nonetheless this can be useful in specific circumstances when
generating particular sections of a PDF file (such as appearance streams for
annotations).

The PDF Output device takes the sequence of graphical operations it is called
with, and forms it back into a sequence of PDF operations, together with a set
of required resources. These can then be formed into a completely new PDF
page (or a PDF annotation) which can then be inserted into a document.

/*
pdf_page_write: Create a device that will
graphical operations given to it into a
pdf operations, together with a set of
sequence/set pair can then be used as the
adding a page to the document (see pdf_add_page).

record the
sequence of
resources. This
basis for

doc: The document for which these are intended.

mediabox: The bbox for the created page.

presources: Pointer to a place to put the created

---

*CHAPTER 9. THE DEVICE INTERFACE*

resources dictionary.
pcontents: Pointer
contents buffer.
*/
fz_device *pdf_page_write(fz_context
fz_rect *mediabox,

to a place to put the created
*ctx, pdf_document *doc, const
pdf_obj **presources, fz_buffer **pcontents);

###### 9.5.5 Structured Text Device

The Structured Text device is used to extract the text from a given graphical
stream, together with the position it inhabits on the output page. It can also
optionally include details of images and their positions within its output.

/*
fz_new_stext_device: Create a device to extract the text on a page.
Gather and sort the text on a page into spans of uniform style,
arranged into lines and blocks by reading order. The reading order
is determined by various heuristics, so may not be accurate.
sheet: The text sheet to which styles should be added. This can
either be a newly created (empty) text sheet, or one containing
styles from a previous text device. The same sheet cannot be used
in multiple threads simultaneously.
page: The text page to which content should be added. This will
usually be a newly created (empty) text page, but it can be one
containing data already (for example when merging multiple pages, or
watermarking).
*/
fz_device *fz_new_stext_device(fz_context *ctx, fz_stext_sheet *sheet,
fz_stext_page *page);

This can be used as the basis for searching (including highlighting the text as
matches are found), for exporting text files (or text and image based files such
as HTML), or even to do more complex page analysis (such as spotting what
regions of the page are text, what are graphics etc).

An (initially empty) fz stext sheet should be created using
fz new stext sheet, and an empty fz stext page created using
fz new stext page. These are used in the call to fz new stext device.
After the contents have been run to that device, the sheet will be populated
with the common styles used by the page, and the page will be populated with
details of the text extracted and its position.

---

###### 9.5.6 SVG Output Device

The SVG output device is used to generate SVG pages from arbitrary input.

End users will probably prefer to use the document writer interface (see chapter 15 The Document Writer interface) which wraps this class up, rather than
call it directly.

/*
fz_new_svg_device: Create a device that outputs (single page)
SVG files to the given output stream.
output: The output stream to send the constructed SVG page
to.
page_width, page_height: The page dimensions to use (in
points).
*/
fz_device *fz_new_svg_device(fz_context *ctx, fz_output *out, float
page_width, float page_height);

The device currently generates SVG 1.1 compliant files. SVG Fonts are NOT
used due to poor client support. Instead glyphs are sent as reusable symbols. Shadings are sent as rasterised images. JPEGs will be passed through
unchanged, and all other images will be converted to PNG.

###### 9.5.7 Test Device

The Test device, as its name suggests, tests a given set of page contents for
which features are used. Currently this is restricted to testing for whether the
graphical objects used are greyscale or colour. Testing for additional features
may be added in future.

fz_new_test_device:

Create

a device to test for features.

Currently only tests

for the

presence of non-grayscale colors.

is_color: Possible
0: Definitely
1: Probably
were images or
2: Definitely

values
greyscale
color (all
shadings
color

returned:
colors were grey, but there
in a non grey colorspace).

threshold: The
Typical values to
imperceptible amount

difference
use are
of slop).

from grayscale that will be tolerated.
either 0 (be exact) and 0.02 (allow an

options: A set of bitfield options, from the FZ_TEST_OPT set.

---

passthrough: A device
If set, then the test
an underlying device
means that a display
know if its color or

to pass all
device can
(like, say,
list can be
not.

calls
both test
the display
created and

through to, or NULL.
and pass through to
list device). This
at the end we’ll

In the absence of a
an exception to stop
*/

passthrough
page

device, the
interpretation when

device will throw
color is found.

```
fz_device *fz_new_test_device(fz_context *ctx, int *is_color, float
    threshold, int options, fz_device *passthrough);
```

The expected purpose of the colour detecting functionality is to allow applications (e.g. printers) to easily detect if a given page requires the use of colour
inks, or whether a greyscale rendering will suffice.

This device can either be used by itself, or in the form of a pass-through device.

###### Standalone use

In the simplest form, the device can be created standalone, by passing
passthrough as NULL.

As each subsequent device call is made, the device will test the graphic object
passed to it to see if it is within the given threshold of being a neutral colour.
If it is, then the device continues. If not, then it sets the int pointed to by
is color to be non zero.

For graphical objects such as paths or text, this is an easy evaluation that takes
almost no time. For Images or Shadings however, it is slightly trickier. An
image may be defined in a colour space capable of non-neutral colours (perhaps
RGB or CMYK) and yet the image itself may only use neutral colours within
that space. To properly establish whether colours are required or not, requires
much more CPU intensive processing.

Accordingly, the device will, by default, just look at the colour space. The value
of is color returned at the end may be examined to establish the confidence
level of the test. 0 means “definitely greyscale”, 1 means “probably colour” (i.e.
“an image or shading was seen that potentially contains non neutral colours”),
and 2 means “definitely colour”.

If the caller wishes to spend the CPU cycles to get a definite answer, options
can be set to FZ TEXT OPT IMAGES | FZ TEXT OPT SHADINGS and images and
shadings will be exhaustively checked.

As an optimisation, given how much faster is is to check non-images and shadings, it can be worth running the device once without the options set, and then
only running it again with them set if required.

---

If the device is run with passthrough as NULL, then as soon as it encounters
a “definite” non-neutral colour, it will throw a FZ ABORT error. This can save a
considerable amount of time, as it avoids the interpreter needing to run through
an entire page when observation of one of the very first graphical operations is
enough to know that colour is being used.

###### Passthrough use

As discussed above, the envisaged use case for this device is to detect whether
page contents require colour or not to allow printers to decide whether to rasterise for colour inks or a faster/cheaper greyscale pass.

Such printers will normally be operating in banded mode, which requires (or
at least greatly benefits from) the use of a display list. By using the device in
passthrough mode, the testing can be performed at the same time as the list
is built.

Simply create the display list device as you would normally, and pass it into
fz new test device as passthrough. Then run the page contents through
the returned test device. The test device will pass each call through to the
underlying list device and so the display list be built as normal.

When run in this mode, the device can no longer use the ‘early-exit’ optimisation
of throwing a FZ ABORT error.

###### 9.5.8 Trace Device

The Trace device is a simple debugging device that allows an XML-like representation of the device calls made to be output.

/*
fz_new_trace_device: Create a device to print a debug trace of all
device calls.
*/
fz_device *fz_new_trace_device(fz_context *ctx, fz_output *out);

This is a useful tool to visualise the contents of display lists.

---

### Chapter 10

# Building Blocks

##### 10.1 Overview

MuPDF uses many constructs and concepts that, while not deserving of chapters
in their own rights, do deserve mention.

##### 10.2 Colorspaces

In order to represent a given color for a graphical object, we need both the color
component values and details of the colorspace that the color is specified in.
Color values are defined simply as floats (normally between 0 and 1 inclusive),
and colorspaces are defined using the fz colorspace structure.

As with many other such structures in MuPDF, these are reference counted
objects (see section 24.3 Reference Counting).

###### 10.2.1 Basic Colorspaces

MuPDF contains a set of inbuilt colorspaces that cover most simple requirements. These are the ‘device’ colorspaces:

/*
fz_device_gray: Get colorspace representing device specific gray.

*/
fz_colorspace *fz_device_gray(fz_context *ctx);
/*

fz_device_rgb: Get colorspace representing device specific rgb.

```
*/
fz_colorspace *fz_device_rgb(fz_context *ctx);
```

---

/*
fz_device_bgr: Get colorspace representing device specific bgr.
*/

```
fz_colorspace *fz_device_bgr(fz_context *ctx);
```

/*
fz_device_cmyk: Get colorspace representing device specific CMYK.

*/
fz_colorspace *fz_device_cmyk(fz_context *ctx);
/*

fz_device_lab: Get colorspace representing device specific LAB.

```
*/
fz_colorspace *fz_device_lab(fz_context *ctx);
```

###### 10.2.2 Indexed Colorspaces

MuPDF allows for indexed colorspaces - those where a palette is used to select
color values from a (normally) larger colorspace.

These are created using the fz new indexed colorspace call:

```c
fz_colorspace *fz_new_indexed_colorspace(fz_context *ctx, fz_colorspace
    *base, int high, unsigned char *lookup);
```

###### 10.2.3 Separation and DeviceN Colorspaces

MuPDF Colorspaces are extensible, so specific document handlers can implement their own new spaces. A good example of this is how PDF implements
Separation and DeviceN colorspaces.

These are special spaces which represent arbitrary sets of 1 or more colorants.
These can either be mapped down to ‘equivalent’ colors in a more standard
space, or (depending on the capabilities of the underlying device) processed in
their raw form.

###### 10.2.4 Further information

Further information on Colorspaces can be found within chapter 32 Colorspace
Internals.

##### 10.3 Pixmaps

###### 10.3.1 Overview

The fz pixmap structure is used to represent a 2 dimensional array of contone
pixels. This is used throughout MuPDF, as the target of rendering from the draw device, as internal buffers during processing, and during image decoding.

A pixmap can have an arbitrary number of colour components, together with an
optional alpha plane. Every component sample is represented by an unsigned
char.

Pixmaps contain a set of *n* values per pixel, where *n* = *c* + *s* + *a. c* is the number
of color components in the colorspace of a pixmap (or 0, if the colorspace is
NULL). *s* is the number of spot colors in a pixmap (frequently 0). *a* is 0 if there
is no alpha plane, and 1 otherwise.

The initial *c* entries are referred to as the ‘process’ color components. These can
be either additive or subtractive dependent on the colorspace of the pixmap.
Additive spaces (such as Gray, or RGB) have value 0 as dark, 255 as light.
Subtractive spaces (such as CMYK) have value 0 as light (no ink), 255 as dark
(full ink).

The next *s* entries are the spot colors represented by a pixmap. These are always
in subtractive form.

The final entry (if *a* = 1) is the alpha value. This is 0 for completely transparent,
255 for completely opaque.

The data within a pixmap is always stored packed in ‘chunky’ format. For
instance, an RGB pixmap would have data in the form: RGBRGBRGBRGB...

Alpha data is always sent as the last byte in the set corresponding to a pixel.
An RGB pixmap with an alpha plane would be therefore have data of the form:
RGBARGBARGBA...

A CMYK pixmap with spots for Orange and Green would have data of the
form: CMYKOGCMYKOGCMYKOG...

To allow greater flexibility in the layout of the underlying memory blocks used
by pixmaps, they have a ‘stride’ field. This gives the number of bytes difference
from the address of the start of the representation of a pixel to the address of
the start of the representation of the same pixel on the scanline below.

Normally you’d expect stride to be the same as width multiplied by the number
of components in the image (including alpha), but for some cases (notably when
we have pixmaps that represent a sub-rectangle of larger pixmaps) these can be
much larger.

Pixmaps can frequently map onto operating system specific bitmap representations, but these sometimes require each scanline to be word aligned - again
the provision of stride allows for this. Bottom up bitmaps can be implemented
using a negative stride.

---

###### 10.3.2 Premultiplied alpha

By convention MuPDF holds pixmaps in ‘premultipled alpha’ form. This means
that when an alpha plane is present, the values for the process and spot colors
are stored scaled by the alpha value.

So for a pixel with R=G=B=1, with solid alpha, we’d have values of 255, but
with an alpha value of 0.5 we’d have values of 127 stored.

This format is used because it simplifies many of the plotting and compositing
operations used within MuPDF.

###### 10.3.3 Saving

For information on saving pixmaps, see chapter 14 Rendered Output Formats.

##### 10.4 Bitmaps

The fz bitmap structure
monochrome pixels.
fz pixmap structure.

is used
They are

to represent a 2 dimensional array of
the 1 bit per component equivalent of the

The core rendering engine of MuPDF does not currently make use of
fz bitmaps, but rather they are used as a step along the way for outputting
rendered information.

Functions exist within MuPDF to create fz bitmaps
halftoning. See section 10.5 Halftones.

from fz pixmaps by

/*
fz_new_bitmap_from_pixmap: Make a bitmap from a
halftone.
pix: The pixmap to generate from. Currently must
component + alpha (where the alpha is assumed to
ht: The halftone to use. NULL implies the default
Returns the resultant bitmap. Throws exceptions in
failure to allocate.
*/
fz_bitmap *fz_new_bitmap_from_pixmap(fz_context *ctx,
fz_halftone *ht);
fz_bitmap *fz_new_bitmap_from_pixmap_band(fz_context
*pix, fz_halftone *ht, int band_start, int

pixmap and a
be a single color
be solid).
halftone.
the case of
fz_pixmap *pix,
*ctx, fz_pixmap
bandheight);

Both functions work by applying a fz halftone to the contone values to make
the bitmap. The latter function is a more general version of the former, that allows for correct operation when rendering in bands - namely that the correct
offset into the halftone table is used.

The data for each Bitmap is packed into bytes most significant bit first. Multiple
components are packed into the same byte, so a CMYK pixmap converted to a
bitmap would have 2 pixels worth of data in the first byte, CMYKCMYK, with
the first pixel in the highest nibble.

The usual reference counting behaviour applies to fz bitmaps, with
fz keep bitmap and fz drop bitmap claiming and releasing references respectively.

##### 10.5 Halftones

The fz halftone structure represents a set of tiles, one per component, each of a
potentially different size. Each of these tiles is a 2-dimensional array of threshold
values (actually implemented as a single component fz pixmap). During the
halftoning (bitmap creation) process, if the contone value is smaller than the
threshold value, then it remains unset in the output. If it is larger or equal then
it is set in the output.

For convenience, a NULL pointer can be used to signify the default halftone. The
default halftone can also be fetched by using:

/*
fz_default_halftone: Create
for the given number of
num_comps: The number of
Returns a simple default
the same halftone tile for
for all purposes.
*/
fz_halftone *fz_default_halftone(fz_context

a ’default’
components.
components to
halftone. The
each plane,

halftone structure
use.
default halftone uses
which may not be ideal
*ctx, int num_comps);

The creation of halftones is a specialised field upon which much research has
been done. The mechanisms in MuPDF are designed to allow people the freedom
to create and tune the halftones for their particular application.

The usual reference counting behaviour applies to fz halftones, with
fz keep halftone and fz drop halftone claiming and releasing references respectively.

---

##### 10.6 Images

The fz image structure is used to represent a generic Image object in MuPDF.
It can be viewed as an encapsulation from which both a rendering of an image
(as a fz pixmap) and (often) the original source data can be retrieved.

Further discussion of fz images is deferred to chapter 27 Image Internals in
Part 2. While it is perfectly permissible for a caller to create images, in most
cases they will treat them as ‘black boxes’ to just be passed around.

##### 10.7 Buffers

The fz buffer structure is used to represent arbitrary buffers of data. Essentially they are a representation for arbitrary blocks of bytes (in whatever
encoding required), with simple functions for extending, concatenating, and
writing in byte, char, utf8 and bitwise fashion.

Both the internals and API level functions of MuPDF use fz buffers extensively.

The usual reference counting behaviour applies to fz buffers, with
fz keep buffer and fz drop buffer claiming and releasing references respectively.

##### 10.8 Transforms

The fz matrix structure is used to represent 2 dimensional matrices used for
transforming points, shapes and other geometry.

The six fields of the fz matrix structure correspond to a matrix of the form:

$$
\left(\begin{array}{c c c}{a}&{b}&{0}\\ {c}&{d}&{0}\\ {e}&{f}&{1}\\ \end{array}\right)
$$

Such transformation matrices can be used to represent a wide range of different
operations, including translations, rotations, scales, sheers, and any combination
thereof.

Typically, a matrix will be created for a specific purpose, such as a scale, or a
translation. For this reason, we have dedicated construction calls.

fz_scale: Create a

scaling matrix.

The returned matrix

```
is of the form [ sx 0 0 sy 0 0].
```

m: Pointer to the

matrix to populate sx, sy: Scaling factors along the X-and Y-axes. A scaling
factor of 1.0 will not cause any scaling along the relevant
axis.

Returns m.
Does not throw exceptions.
*/
fz_matrix *fz_scale(fz_matrix
/*
fz_shear: Create a shearing
The returned matrix is
m: pointer to place to
sx, sy: Shearing factors.
cause any shearing along
Returns m.
Does not throw exceptions.
*/
fz_matrix *fz_shear(fz_matrix
/*
fz_rotate: Create a
The returned matrix is
[ cos(deg) sin(deg)
m: Pointer to place to
degrees: Degrees of
than zero and greater
Returns m.
Does not throw exceptions.
*/
fz_matrix *fz_rotate(fz_matrix
/*
fz_translate: Create a
The returned matrix is
m: A place to store the

*m, float sx, float sy);
matrix.
of the form [ 1 sy sx 1 0 0].
store returned matrix
A shearing factor of 0.0 will not
the relevant axis.
*m, float sx, float sy);
rotation matrix.
of the form
-sin(deg) cos(deg) 0 0].
store matrix
counter clockwise rotation. Values less
than 360 are handled as expected.
*m, float degrees);
translation matrix.
of the form [ 1 0 0 1 tx ty].
created matrix.

---

tx, ty: Translation distances along the X-and Y-axes. A
translation of 0 will not cause any translation along the
relevant axis.

Returns m.

Does not throw exceptions.
*/
fz_matrix *fz_translate(fz_matrix *m, float tx, float ty);

Mathematically, points are transformed by multiplying them (extended to 3
elements long). For example (x’,y’), the point given by mapping (x,y) through
such a matrix is calculated as follows:

$$
\left(\begin{array}{l l l}x^{\prime}&y^{\prime}&1\end{array}\right)=\left(\begin{array}{l l l}x&y&1\end{array}\right)\left(\begin{array}{l l l}a&b&0\\ c&d&0\\ e&f&1\end{array}\right)
$$

There are various functions in MuPDF to perform such transformations:

/*
fz_transform_point: Apply a transformation to a point.

transform: Transformation matrix to apply. See fz_concat,
fz_scale, fz_rotate and fz_translate for how to create a
matrix.

point: Pointer to point to update.

Returns transform (unchanged).

Does not throw exceptions.

```
fz_point *fz_transform_point(fz_point *restrict
    *restrict transform);
```

point, const fz_matrix

```
fz_point *fz_transform_point_xy(fz_point *restrict point, const
    fz_matrix *restrict transform, float x, float y);
```

Rectangles can be transformed using the following function, which allows for the
fact that the image of a rectangle may ‘flip’ the rectangle (i.e. that a minimum
coordinate may end up as a maximum one after translation, and vice versa):

/*

fz_transform_rect:

Apply

a transform to a rectangle.

After the
have been

four corner
transformed

points of the axis-aligned rectangle
it may not longer be axis-aligned. So a

---

*CHAPTER 10. BUILDING BLOCKS*

new axis-aligned rectangle is created covering
area of the transformed rectangle.

at least the

transform: Transformation matrix to apply.
fz_scale and fz_rotate for how to create a

See fz_concat,
matrix.

rect: Rectangle to be transformed. The two
fz_empty_rect and fz_infinite_rect, may be
returned unchanged as expected.

special cases
used but are

```
    Does not throw exceptions.
*/
fz_rect *fz_transform_rect(fz_rect *restrict rect, const fz_matrix
    *restrict transform);
```

Also, it can be useful to transform a point, ignoring the translation components
of a transformation, so we have a convenience function for this:

/*
fz_transform_vector: Apply a

transformation

to a vector.

transform: Transformation matrix
fz_scale and fz_rotate for how
translation will be ignored.

to apply.
to create a

See fz_concat,
matrix. Any

vector: Pointer to vector to

update.

```
    Does not throw exceptions.
*/
fz_point *fz_transform_vector(fz_point *restrict vector, const fz_matrix
    *restrict transform);
```

Transformations can be combined by multiplying their representative matrices
together. Transforming a point by applying matrix A then matrix B, will give
identical results to transforming the point by AB.

MuPDF provides an API for combining matrices in this way:

/*
fz_concat: Multiply two matrices.

The order of the two matrices are important since matrix
multiplication is not commutative.

Returns result.
Does not throw exceptions.

```
*/
fz_matrix *fz_concat(fz_matrix *result, const fz_matrix *left, const
```

---

```
fz_matrix *right);
```

Alternatively, operations can be specifically applied to existing matrices. Because of the non-commutative nature of matrix operations, it matters whether
the new operation is applied before or after the existing matrix.

For example, if you have a matrix that performs a rotation, and you wish
to combine that with a translation, you must decide whether you want the
translation to occur before the rotation (‘pre’) or afterwards (‘post’).

MuPDF has various API functions for such operations:

/*
fz_pre_scale: Scale a matrix by premultiplication.
m: Pointer to the matrix to scale
sx, sy: Scaling factors along the X-and Y-axes. A scaling
factor of 1.0 will not cause any scaling along the relevant
axis.
Returns m (updated).
Does not throw exceptions.
*/
fz_matrix *fz_pre_scale(fz_matrix *m, float sx, float sy);
/*
fz_post_scale: Scale a matrix by postmultiplication.
m: Pointer to the matrix to scale
sx, sy: Scaling factors along the X-and Y-axes. A scaling
factor of 1.0 will not cause any scaling along the relevant
axis.
Returns m (updated).
Does not throw exceptions.
*/
fz_matrix *fz_post_scale(fz_matrix *m, float sx, float sy);
/*
fz_pre_shear: Premultiply a matrix with a shearing matrix.
The shearing matrix is of the form [ 1 sy sx 1 0 0].
m: pointer to matrix to premultiply
sx, sy: Shearing factors. A shearing factor of 0.0 will not

---

###### CHAPTER 10. BUILDING BLOCKS

cause any shearing along the
Returns m (updated).
Does not throw exceptions.
*/
fz_matrix *fz_pre_shear(fz_matrix
/*
fz_pre_rotate: Rotate a
The premultiplied matrix is of
[ cos(deg) sin(deg)-sin(deg)
m: Pointer to matrix to premultiply.
degrees: Degrees of counter
than zero and greater than 360
Returns m (updated).
Does not throw exceptions.
*/
fz_matrix *fz_pre_rotate(fz_matrix
/*
fz_pre_translate: Translate a
m: The matrix to translate
tx, ty: Translation distances
translation of 0 will not cause
relevant axis.
Returns m.
Does not throw exceptions.
*/
fz_matrix *fz_pre_translate(fz_matrix

relevant axis.
*m, float sx, float sy);
transformation by premultiplying.
the form
cos(deg) 0 0].
clockwise rotation. Values less
are handled as expected.
*m, float degrees);
matrix by premultiplication.
along the X-and Y-axes. A
any translation along the
*m, float tx, float ty);

Finally, sometimes it is useful to find the matrix that would represent the reverse
of a given transformation. This can be achieved by ‘inverting’ the matrix.
This is not possible in all cases, but can be achieved for most ‘well-behaved’
transformations.

/*
fz_invert_matrix:
inverse: Place to

Create an inverse matrix.
store inverse matrix.

---

matrix: Matrix to invert. A degenerate matrix, where the
determinant is equal to zero, can not be inverted and the
original matrix is returned instead.
Returns inverse.
Does not throw exceptions.
*/
fz_matrix *fz_invert_matrix(fz_matrix *inverse, const fz_matrix *matrix);
/*
fz_try_invert_matrix: Attempt to create an inverse matrix.
inverse: Place to store inverse matrix.
matrix: Matrix to invert. A degenerate matrix, where the
determinant is equal to zero, can not be inverted.
Returns 1 if matrix is degenerate (singular), or 0 otherwise.
Does not throw exceptions.
*/
int fz_try_invert_matrix(fz_matrix *inverse, const fz_matrix *matrix);

##### 10.9 Paths

Postscript (or equivalently PDF) style paths are represented using the fz path
structure. A postscript path consists of a sequence of instructions describing
the movement of a ‘pen’ around a given path.

The first instruction is always a ‘move’ to a specified location. Subsequent
instructions move the pen position onwards to new positions on the page, either via straight lines, or via curves described by given control points. Such
instructions can either be made with the pen up or down.

Once created paths can then be rendered by MuPDF either by being filled, or
by being stroked. The path itself has no knowledge of how it will be used - the
details of the fill or the stroke attributes are supplied externally to this structure.
A description of the exact rules used for filling and stroking are beyond the scope
of this document. For more information see “The PDF Reference Manual” or
“The Postscript Language Reference Manual”.

Further discussion of paths is postponed to Part 2 in chapter 26 Path Internals.
While is is entirely permissible for application callers to want to create their
own paths (for passing to device functions) it’s far more typical for callers to
simply treat them as ‘black boxes’ to be passed around.

---

##### 10.10 Text

MuPDFs central text type is a fz text structure. The exact definition of this
structure has evolved considerably in the past to accommodate the needs of different input formats, and it is possible this will continue in future. Accordingly
we have hidden the implementation behind an interface.

Nonetheless, it is worthwhile mentioning some of the design goals that have
influenced the development of this area of the code.

As fz text objects are the only text objects passed across the device interface,
they need to encode several layers of information. For simple rendering devices,
they need to be expressive enough to allow us to exactly render the exact specified glyphs. For text output devices, they need to be expressive enough to allow
the unicode values to be extracted.

Ideally, given any input format we would like to be able to extract any output
format from it (including the same format) with no loss of data. This means
that our fz text objects need to be expressive enough to represent the super-set
of functionality of all input formats out there, even if we do not currently make
use of all the information.

While the idea of a single representation being enough to encapsulate each glyph
from the text on the page in turn is attractive, this is not the case. Indeed, it’s
not even possible to trivially define the order in which glyphs will be sent!

It would be nice to think that text would be held in the source file in the order
in which it should be displayed on the page, but this is frequently not the case.

The ‘logical order’ of text can be thought of as being the order in which text
would be read out loud, if you were reading from the page. In many cases (such
as for EPUB files), this is the order in which the information is stored within
the file itself. Sadly, for other formats this is not always the case.

PDF files in particular have no particular defined ordering in which text is sent -
as each glyph is individually positioned on the page, files can (and do) send them
in any order they feel like. While most PDF files containing European languages
will tend to send text in the expected logical ordering, there is no guarantee that
this will always be the case. This likelihood gets even more remote as we start
to deal with right-to-left text, top-to-bottom text, far eastern scripts, or texts
in multiple different scripts or languages.

The classic case where logical order may differ noticeably from rendered order,
is for ‘bidirectional’ text<sup>1</sup>. Even if the internal document representation is in
logical order, the order in which the text will actually be displayed can be quite
different. Consider, for instance, some source text in Hebrew. If the individual
glyphs are A,B,C,D etc, then the right-to-left nature of Hebrew means that
these will be displayed in the order ‘DCBA’ on the page.

<sup>1</sup> Text which has a mixture of left-to-right and right-to-left blocks

---

If, however, we have conventional western (arabic) numerals on the page,
interspersed within the Hebrew text, this is still written left-to-right. So
A,B,C,D,1,2,3,4,E,F,G would appear as ‘GFE12DCBA’.

The algorithm dealing with such strings is fairly complex, and so further discussion of this for the interested reader is best redirected to the ‘Unicode Bidirectional Algorithm’ as defined in Technical Report 9 at http://unicode.org/
reports/tr9.

The final dose of complexity comes from scripts that require ‘shaping’. While
simple western scripts (broadly) have a direct relationship between the character
sent (e.g. the letter ’A’) and the shape used to represent it on the page (e.g.
the glyph ’A’), this does not hold true for all scripts.

The simplest example for this is that of a ligature. A piece of source text might
contain the letter ‘f’ followed by the letter ‘i’ (perhaps in the word ‘file’). When
typeset onto a page, rather than displaying the glyphs individual, a combined
glyph is generally used, ‘fi’.

This concept of their being a ‘transformation’ step from the input text to the
output rendered form is extended massively when dealing with non-western
scripts. For Arabic and Indic scripts in particular (and Eastern scripts in general), groups of characters are frequently combined together to give increasingly
complex glyphs. This process is referred to as shaping, and it is generally applied
after the bidirectional algorithm has been run.

Different source formats cope with this in different ways. The text strings within
a PDF file have already had the layout and shaping process applied - they are
literally a list of positioned glyphs to be displayed on the page. Each glyph is
identified by a ‘glyph-id’ - a simple index of the glyph within a font, with no
meaning other than that. The unicode values for the original text are frequently
not there at all (and when they are they require specific work to derive).

Other formats, such as EPUB, take the opposite approach, by specifying the
Unicode values directly, and leaving the displaying application (i.e. MuPDF)
to do the conversion to glyphs (including the ‘shaping’ operation).

To cope with these different input requirements, and to allow us to translate
one format into another, we require fz text objects to encapsulate both forms
of data at the same time.

Accordingly, our fz text object represents a block of text, including font style
and position, together with both unicode and glyph data (subject to the availability of the information in the original file). Where possible we try to provide
this information in logical order, though no guarantee can be made of this.

If more information is required, then details of the current implementation are
included in chapter 28 Text Internals in Part 2, otherwise just use it as a simple
black box.

---

##### 10.11 Shadings

One of the most powerful graphical effects within PDF and other input formats
is that of Shadings. Our central type representing shadings, fz shade is all that
we have to pass details of shadings across the fz device interface.

Consequently, we need fz shade to be expressive enough to cope with shadings
from all possible sources, and yet we would like to avoid having to reproduce
the shade handling code in all devices.

Accordingly, fz shade is defined to be expressive enough to encapsulate all
the different shading representations found in PDF with the data essentially
unchanged. PDF is currently the super-set of shadings found in other formats.
If this changes, fz shade will be extended as required.

Further discussion is deferred to chapter 29 Shading Internals in Part 2, as it
would be unusable (though not inconceivable) for applications authors to want
to author their own shadings.

---

### Chapter 11

## Display Lists

##### 11.1 Overview

While MuPDF is engineered to be as fast as possible at interpreting page contents, there is inevitably some overhead in converting from the documents native
format to the stream of graphical operations (calls over the fz device interface).

If you are planning to redraw the same page several times (perhaps because you
are panning and zooming around a page in a viewer), then it can be advantageous to use a display List.

A display list is simply a way of packaging up a stream of graphical operations
so that they can be efficiently played back, possibly with different transforms
or clip rectangles.

Display lists are optimised to use as little memory as possible, but clearly are
(typically) a greater user of memory than just reinterpreting the file. The big
advantage of display lists, other than their speed, is that they can safely be
played back without touching the underlying file. This means they can be used
in other threads without having to worry about contention.

Display lists are implemented within using MuPDF using the fz display list
type.

##### 11.2 Creation

An empty display list can be created by the fz new display list call.

/*
fz_new_display_list: Create an empty display list.
A display list contains drawing commands (text, images, etc.).

---

Use fz_new_list_device for populating the list.
mediabox: Bounds of the page (in points) represented by the display
list.
*/
fz_display_list *fz_new_display_list(fz_context *ctx, const fz_rect
*mediabox);

Once created it can be populated by creating a display list device instance that
writes to it.

/*
fz_new_list_device: Create
When the device is rendering
display list with drawing
display list can later be
without having to re-interpret
for each rendering. Once
it with fz_drop_device.

a rendering device for
a page it will populate
commands (text, images,
reused to render a page
the page from the
the device is no longer

a display list.
the
etc.). The
many times
document file
needed, free

list: A display list that the list device takes ownership of.
*/
fz_device *fz_new_list_device(fz_context *ctx, fz_display_list *list);

Once you have created such a display list device, any calls made to that device
(such as by calling fz run page or similar) will be recorded into the display list.

When you have finished writing to the display list (remembering to
call fz close device), you dispose of the device as normal (by calling
fz drop device). This leaves you holding the sole reference to the display
list itself.

Writing to a display list is not thread safe. That is to say, do not attempt to
write to a display list from more than one thread at a time. Similarly, do not
attempt to read from display lists while write operations are ongoing.

##### 11.3 Playback

To playback from a list, just call fz run display list.

/*
fz_run_display_list: (Re)-run a display list through a device.
list: A display list, created by fz_new_display_list and
populated with objects from a page by running fz_run_page on a
device obtained from fz_new_list_device.

---

dev: Device obtained from fz_new_*_device.
ctm: Transform to apply to display list contents. May include
for example scaling and rotation, see fz_scale, fz_rotate and
fz_concat. Set to fz_identity if no transformation is desired.
area: Only the part of the contents of the display list
visible within this area will be considered when the list is
run through the device. This does not imply for tile objects
contained in the display list.
cookie: Communication mechanism between caller and library
running the page. Intended for multi-threaded applications,
while single-threaded applications set cookie to NULL. The
caller may abort an ongoing page run. Cookie also communicates
progress information back to the caller. The fields inside
cookie are continually updated while the page is being run.
*/
void fz_run_display_list(fz_context *ctx, fz_display_list *list,
fz_device *dev, const fz_matrix *ctm, const fz_rect *area,
fz_cookie *cookie);

##### 11.4 Reference counting

In common with most other objects in MuPDF, fz display lists are reference
counted. This means that once you have finished with a reference to a display
list, it can safely be disposed of by calling fz drop display list.

/*
fz_drop_display_list: Drop a reference to a display list, freeing it
if the reference count reaches zero.
Does not throw exceptions.
*/
void fz_drop_display_list(fz_context *ctx, fz_display_list *list);

Should you wish to keep a new reference to a display list, you can generate one
using fz keep display list.

/*
fz_keep_display_list: Keep a reference to a display list.
Does not throw exceptions.
*/
fz_display_list *fz_keep_display_list(fz_context *ctx, fz_display_list
*list);

---

In general, it is rare for you to want to make a new reference to a display list
until write operations on one have finished. It is good form to avoid this.

##### 11.5 Miscellaneous operations

There are a few other operations that can be performed efficiently on a display
list. Firstly, one can request the bounds of a list.

/*
fz_bound_display_list: Return the bounding box of the page recorded
in a display list.
*/
fz_rect *fz_bound_display_list(fz_context *ctx, fz_display_list *list,
fz_rect *bounds);

Note that this is the bounding box of the page that was written to the display
list, not the bounding box of the contents of the list; the latter will typically
(but not always) be smaller than the former due to page borders etc.

Secondly, one can create a new fz image from a display list. This is useful
for creating scalable content to embed in other document types; for instance
MuPDF makes use of this to turn SVG files embedded within EPUB files (for
illustrations and cover pages etc) into convenient objects for adding into the
flow of text.

/*
Create a new image from a

display list.

w, h: The conceptual

width/height of the image.

transform: The matrix that
list to make it render to

needs to be applied to the given
the unit square.

```
    list: The display list.
*/
fz_image *fz_new_image_from_display_list(fz_context *ctx, float w, float
    h, fz_display_list *list);
```

Finally, it is possible to very quickly check if a given display list is empty or not.

/*
Check for a display list being empty
list: The list to check.
Returns true if empty, false otherwise.
*/ int fz_display_list_is_empty(fz_context *ctx, const fz_display_list
*list);

---

### Chapter 12

# The Stream interface

##### 12.1 Overview

MuPDF is designed to run in a variety of different environments. As such,
this means input can come from many different sources. On desktop computers
input may come as files on backing store. For web served files, input may be
streamed over a network. For systems with DRM embedded, the data may need
to be decoded on the fly.

Similarly, data can be encapsulated within different formats in different ways,
with multiple layers of encoding.

Accordingly, MuPDF abstracts the idea of an ‘input stream’ to a reusable class,
fz stream. Many implementations of fz streams are given by default in the
core library, but the abstract nature of this class allows callers to provide implementations of their own to seamlessly extend the systems capabilities as
required.

##### 12.2 Creation

The exact mechanism for creating a stream depends upon the source for that
particular stream, but typically it will involve a call to a creation function, such
as fz open file.

/*
fz_open_file: Open
filename: Path to a
be exactly as it
the path should be
represented. Other

the named file and wrap it in a stream.
file. On non-Windows machines the filename should
would be passed to fopen(2). On Windows machines,
UTF-8 encoded so that non-ASCII characters can be
platforms do the encoding as standard anyway (and in most cases, particularly for MacOS and Linux, the encoding they
use is UTF-8 anyway).
*/
fz_stream *fz_open_file(fz_context *ctx, const char *filename);

Alternative functions exist to allow creating streams from C level FILE pointers:

/*
fz_open_file: Wrap an open file descriptor
file: An open file descriptor supporting
seeking. The stream will take ownership
descriptor, so it may not be modified or
to fz_open_file_ptr. When the stream is
the file descriptor.
*/
fz_stream *fz_open_file_ptr(fz_context *ctx,

in a stream.
bidirectional
of the file
closed after the call
closed it will also close
FILE *file);

from direct memory blocks:

/*
fz_open_memory: Open
data: Pointer to start
NOT passed in.
len: Number of bytes
Returns pointer to
failure to allocate.
*/
fz_stream *fz_open_memory(fz_context
len);

a block of memory as a stream.
of data block. Ownership of the data block is
in data block.
newly created stream. May throw exceptions on
*ctx, unsigned char *data, size_t

and from fz buffers:

/*
fz_open_buffer: Open
buf: The buffer to
(this function takes
Returns pointer to
failure to allocate.
*/
fz_stream *fz_open_buffer(fz_context

a buffer as a stream.
open. Ownership of the buffer is NOT passed in
its own reference).
newly created stream. May throw exceptions on
*ctx, fz_buffer *buf);

There are too many other options for creating streams to list them all here, but
their use should be self evident from the header file definitions. Once created, all streams can be used in the same ways.

##### 12.3 Usage

###### 12.3.1 Reading bytes

The simplest way to read bytes from a stream is to call fz read byte to read
the next byte from a file. Akin to the standard fgetc, this returns -1 for end
of data, or the next byte available.

/*
fz_read_byte: Read the next byte from a stream.

stm: The stream t read from.

Returns-1 for end of stream, or the next byte. May
throw exceptions.
*/
int fz_read_byte(fz_context *ctx, fz_stream *stm);

To read more than 1 byte at a time, there are two different options.

Firstly, and most efficiently, bytes can be read directly from the streams underlying buffer. For a given fz stream *stm, the current position in the stream is
pointed to by stm->rp. Bytes can simply be read out, and the pointer incremented by the number read.

To do this, you must first know how many bytes there are available to be read
out. This is achieved by calling fz available. If there are no bytes already
decoded and awaiting reading, this call will trigger a refill of the underlying
buffer, which may take noticeable time.

/*
fz_available: Ask how many bytes are available immediately from
a given stream.

*/

stm: The stream to read from.

max: A hint for the underlying
bytes that we are sure
this number, give 1.

maximum number of
read. If you do not know

Returns the number of bytes immediately available between the
read and write pointers. This number is guaranteed only to be 0
if we have hit EOF. The number of bytes returned here need have
no relation to max (could be larger, could be smaller).

```
size_t fz_available(fz_context *ctx, fz_stream *stm, size_t max);
```

---

To avoid needless work, a ‘max’ value can be supplied as a hint, telling any
buffer refill operation that is triggered how many bytes are actually required.
Specifying a max value does not guarantee you anything about the number of
bytes actually made available.

Some callers may find this awkward - the need to potentially repeatedly call
until you get enough bytes to fill a buffer of the required length may be tedious.
Therefore as an alternative, we provide a simpler call, fz read.

Designed to be similar to the standard fread call, this attempts to read as
many bytes as possible into a supplied data block, returning the actual number
of bytes successfully read.

/*
fz_read:

Read from

a stream

into a given data block.

stm: The

stream to

read from.

data: The

data block

to read

into.

len: The

length of

the data

block (in bytes).

```c
    Returns the number of bytes read. May throw exceptions.
*/
size_t fz_read(fz_context *ctx, fz_stream *stm, unsigned char *data,
    size_t len);
```

Typically the only reason that fz read will not return the requested number of
bytes is if we hit the end of the stream. This implies that calls to fz read will
block until such data is ready. For streams based on ‘fast’ sources like files or
memory, this is an unimportant distinction.

For streams based on (say) an http download, this might result in significant
delays, and an unacceptable user experience. To alleviate this problem we have
a mechanism whereby such streams can signal a temporary end of data by
throwing the FZ ERROR TRYLATER error. See chapter 18 Progressive Mode for
more details.

To facilitate reading without blocking (or using buffers larger than required),
fz available can be called to find out the number of bytes that can safely be
requested.

If data within a stream is not required, it can be skipped over using fz skip:

/*
fz_skip: Read from a stream discarding data.
stm: The stream to read from.
len: The number of bytes to read.

---

Returns the number of bytes read. May throw exceptions.
*/
size_t fz_skip(fz_context *ctx, fz_stream *stm, size_t len);

As a special case, after a single byte is read, it can be pushed back into the
stream, using fz unread byte:

/*
fz_unread_byte: Unread the single last byte successfully
read from a stream. Do not call this without having
successfully read a byte.
*/
void fz_unread_byte(fz_context *ctx FZ_UNUSED, fz_stream *stm);

The act of reading a byte, and then, if successful pushing it back again is
encapsulated in a convenience function, fz peek byte:

/*
fz_peek_byte: Peek at the next byte in a stream.
stm: The stream to peek at.
Returns-1 for EOF, or the next byte that will be read.
*/
int fz_peek_byte(fz_context *ctx, fz_stream *stm);

###### 12.3.2 Reading objects

Often, when parsing different document formats, it can be useful to read specific
objects from streams, so convenience functions exist for this too. Firstly, integers
of different size and endianness are catered for:

```
/*
    fz_read_[u]int(16|24|32|64)(_le)?

    Read a 16/32/64 bit signed/unsigned integer from stream,
    in big or little-endian byte orders.

    Throws an exception if EOF is encountered.
*/
uint16_t fz_read_uint16(fz_context *ctx, fz_stream *stm);
uint32_t fz_read_uint24(fz_context *ctx, fz_stream *stm);
uint32_t fz_read_uint32(fz_context *ctx, fz_stream *stm);
uint64_t fz_read_uint64(fz_context *ctx, fz_stream *stm);

uint16_t fz_read_uint16_le(fz_context *ctx, fz_stream *stm);
uint32_t fz_read_uint24_le(fz_context *ctx, fz_stream *stm);
```

---

###### CHAPTER 12. THE STREAM INTERFACE

```
uint32_t fz_read_uint32_le(fz_context
uint64_t fz_read_uint64_le(fz_context

int16_t fz_read_int16(fz_context *ctx,
int32_t fz_read_int32(fz_context *ctx,
int64_t fz_read_int64(fz_context *ctx,

int16_t fz_read_int16_le(fz_context
int32_t fz_read_int32_le(fz_context
int64_t fz_read_int64_le(fz_context
                        *ctx, fz_stream *stm);
                        *ctx, fz_stream *stm);
fz_stream *stm);
fz_stream *stm);
fz_stream *stm);
                        *ctx, fz_stream *stm);
                           *ctx, fz_stream *stm);
                           *ctx, fz_stream *stm);
```

We have functions to read both C style strings, and newline/return terminated
lines:

/*
fz_read_string: Read a null
a buffer of a given length. The
Throws on failure (including the
including the terminator into the
*/
void fz_read_string(fz_context *ctx,
len);
/*
fz_read_line: Read a line from
terminating newline or EOF, which
(’\0’).
Returns buf on success, and NULL
characters
have been read.
*/
char *fz_read_line(fz_context *ctx,
max);

terminated string
buffer will
failure to
buffer).
fz_stream
stream into
it replaces
when end of
fz_stream

from the stream into
be null terminated.
fit the entire string
*stm, char *buffer, int
the buffer until either a
with a null byte
file occurs while no
*stm, char *buf, size_t

###### 12.3.3 Reading bits

Streams (or sections of streams) can be treated as a string of bits, packed either
most significant or least significant bits first.

To read from an msb packed stream, use fz read bits:

/*
fz_read_bits:
be packed most

Read the next n bits from a stream (assumed to
significant bit first).

stm: The stream

to read from.

n: The number

```
of bits to read, between 1 and 8*sizeof(int)
```

---

```c
    inclusive.

    Returns (unsigned int)-1 for EOF, or the required number of bits.
*/
unsigned int fz_read_bits(fz_context *ctx, fz_stream *stm, int n);
```

Conversely, to read from a lsb packed stream, use fz read rbits:

/*
fz_read_rbits: Read the next n bits from a stream (assumed to
be packed least significant bit first).
stm: The stream to read from.
n: The number of bits to read, between 1 and 8*sizeof(int)
inclusive.
Returns (unsigned int)-1 for EOF, or the required number of bits.
*/
unsigned int fz_read_rbits(fz_context *ctx, fz_stream *stm, int n);
;

Whichever of these is used, reading n bits will return the results in the lowest
n bits of the returned value.

After reading bits using these functions, if a return to reading bytewise (or
objectwise) is required, then fz sync bits must be called.

/*
fz_sync_bits: Called after reading bits to tell the stream
that we are about to return to reading bytewise. Resyncs
the stream to whole byte boundaries.
*/
void fz_sync_bits(fz_context *ctx FZ_UNUSED, fz_stream *stm);

This function skips as many bits as as required to align with a byte boundary.

###### 12.3.4 Reading whole streams

As a convenience function, MuPDF provides a mechanism for reading the entire
contents of a stream into a fz buffer.

```yaml
/*
    fz_read_all:
stm: The
initial:
```

Read all of a stream into
stream to read from
Suggested initial size for the

a buffer.
buffer.

---

Returns a buffer created from reading from the stream. May throw
exceptions on failure to allocate.
*/
fz_buffer *fz_read_all(fz_context *ctx, fz_stream *stm, size_t initial);

This will throw an error (and hence not return any data) if an error is encountered during the decode of the stream. Sometimes it can be preferable to ‘do
the best we can’ and tolerate problematic data. For such cases, we provide
fz read best:

/*

fz_read_best: Attempt to read a stream into a buffer. If truncated
is NULL behaves as fz_read_all, otherwise does not throw exceptions
in the case of failure, but instead sets a truncated flag.

stm: The stream

to read from.

initial: Suggested

initial size

for the buffer.

truncated: Flag

to store

success/failure indication in.

Returns a buffer
*/
fz_buffer
int *truncated);

```
created from
*fz_read_best(fz_context
```

reading from the stream.
*ctx, fz_stream *stm, size_t initial,

###### 12.3.5 Seeking

Most stream operations simply advance the stream pointer as the stream is read.
The current stream position can always be obtained using fz tell (deliberately
similar to the standard ftell call):

/*
fz_tell: return the current reading position within a stream
*/
int64_t fz_tell(fz_context *ctx, fz_stream *stm);

Some streams allow you to seek within them, that is, to change the current
stream pointer to a given offset. To do this, use fz seek (deliberately similar
to fseek):

/*
fz_seek: Seek within a stream.
stm: The stream to seek within.
offset: The offset to seek to.

---

whence: From where the offset is measured (see fseek).
*/
void fz_seek(fz_context *ctx, fz_stream *stm, int64_t offset, int
whence);

In the event that a stream does not support seeking, an error will be thrown.

As fz seek and fz tell work at byte granularity, care should be exercised
when reading streams bitwise. Always fz sync bits before expecting fz tell
to give you a value that you can safely fz seek back to.

###### 12.3.6 Meta data

Occasionally, it can be useful to interrogate the properties of a stream, for
example the length of the stream, or whether it is coming from a progressive
source (see chapter 18 Progressive Mode).

While not implemented currently, perhaps in future a particular stream user
might want to interrogate information about the Mimetype of the stream, or its
compression ratios.

To allow this, we have an extensible system to request Meta operations on a
stream. The fz stream meta function allows such calls to be made, with a
reason code to identify the required operation, and pointer and size parameters
to identify data to be passed:

/*
fz_stream_meta: Perform a
request meta information
stm: The stream to query.
key: The meta request
size: Meta request specific
the data block pointed to
ptr: Meta request specific
a block of data to be filled
Returns-1 if this stream
or a meta operation specific
*/
int fz_stream_meta(fz_context
void *ptr);

meta call on a stream (typically to
about a stream).
identifier.
parameter-typically the size of
by ptr.
parameter-typically a pointer to
in.
does not support this meta operation,
return value.
*ctx, fz_stream *stm, int key, int size,

---

###### 12.3.7 Destruction

In common with most other MuPDF objects, fz streams are reference counted.

As such additional references can be taken using fz keep stream and they can
be destroyed using fz drop stream.

Note that care must be taken not to use fz stream objects simultaneously in
more than one thread. Not only does the act of reading in one thread upset
the point at which the next read will happen in another thread, no protection
is provided to make operations atomic - thus the internal data can become
corrupted and cause crashes.

---

### Chapter 13

# The Output interface

##### 13.1 Overview

In the same way as fz streams abstracts input streams, MuPDF uses a reusable
class, fz output, to abstract output streams.

##### 13.2 Creation

The exact function to call to create an output stream depends on the specific
stream required, but they generally follow a similar format. Some common
examples are:

/*
fz_new_output_with_file: Open an
FILE *.
file: The file to write to.
close: non-zero if we should close
is closed.
*/
fz_output *fz_new_output_with_file_ptr(fz_context
close);
/*
fz_new_output_with_path: Open an
given path.
filename: The filename to write
append: non-zero if we should

output stream that writes to a
the file when the fz_output
*ctx, FILE *file, int
output stream that writes to a
to (specified in UTF-8).
append to the file, rather than overwriting it.
*/
fz_output *fz_new_output_with_path(fz_context *, const char *filename,
int append);
/*
fz_new_output_with_buffer: Open an output stream that appends
to a buffer.
buf: The buffer to append to.
*/
fz_output *fz_new_output_with_buffer(fz_context *ctx, fz_buffer *buf);

One of the most common use cases is to get an output stream that goes to stdout
or stderr, and we provide convenience functions for exactly this. In addition we
allow the streams for stdout and stderr to be replaced by other fz outputs,
thus allowing redirection to be changed simply for any of our existing tools:

/*
fz_stdout: The standard out output stream. By default
this stream writes to stdout. This may be overridden
using fz_set_stdout.
*/
fz_output *fz_stdout(fz_context *ctx);
/*
fz_stderr: The standard error output stream. By default
this stream writes to stderr. This may be overridden
using fz_set_stderr.
*/
fz_output *fz_stderr(fz_context *ctx);
/*
fz_set_stdout: Replace default standard output stream
with a given stream.
out: The new stream to use.
*/
void fz_set_stdout(fz_context *ctx, fz_output *out);
/*
fz_set_stderr: Replace default standard error stream
with a given stream.
err: The new stream to use.
*/
void fz_set_stderr(fz_context *ctx, fz_output *err);

---

##### 13.3 Usage

###### 13.3.1 Writing bytes

Single bytes can be written to fz output streams using fz write byte:

/*
fz_write_byte: Write
out: stream to write
x: value to write
*/
void fz_write_byte(fz_context

a single byte.
to.
*ctx, fz_output *out, unsigned char x);

Blocks of bytes can be written to fz output streams using fz write:

/*
fz_write: Write data to output. Designed to parallel

fwrite.
out: Output stream to write to.
data: Pointer to data to write.
size: Length of data to write.
*/

```
void fz_write(fz_context *ctx, fz_output *out, const void *data, size_t
    size);
```

###### 13.3.2 Writing objects

We have convenience functions for outputting 16 and 32bit integers in both big
and little endian forms:

/*
fz_write_int32_be: Write a
*/
void fz_write_int32_be(fz_context
/*
fz_write_int32_le: Write a
*/
void fz_write_int32_le(fz_context
/*
fz_write_int16_be: Write a
*/
void fz_write_int16_be(fz_context

big-endian 32-bit
*ctx, fz_output
little-endian 32-bit
*ctx, fz_output
big-endian 16-bit
*ctx, fz_output

```
         binary integer.
*out, int x);
         binary integer.
*out, int x);
binary integer.
*out, int x);
```

---

/*
fz_write_int16_le: Write a little-endian 16-bit binary integer.
*/
void fz_write_int16_le(fz_context *ctx, fz_output *out, int x);

And a function for outputting utf-8 encoded unicode characters:

/*
fz_write_rune: Write a UTF-8 encoded unicode character.
*/
void fz_write_rune(fz_context *ctx, fz_output *out, int rune);

###### 13.3.3 Writing strings

To output printable strings, we have the simple fputc, fputs and fputrune
equivalents:

/*
fz_putc: fputc equivalent for output streams.
*/
#define fz_putc(C,O,B) fz_write_byte(C, O, B)
/*
fz_puts: fputs equivalent for output streams.
*/
#define fz_puts(C,O,S) fz_write(C, O, (S), strlen(S))
/*
fz_putrune: fputrune equivalent for output streams.
*/
#define fz_putrune(C,O,R) fz_write_rune(C, O, R)

We also provide a family of enhanced output functions, patterned after fprintf:

/*
fz_vsnprintf:
Takes %c,
Modifiers
ints (e.g.
%f and %g
non-exponent"
%C outputs
%M outputs
%R outputs
%P outputs
%q and %(
%ll{d,u,x}

Our customised vsnprintf routine.
%d, %o, %s, %u, %x, as usual.
are not supported except for zero-padding
%02d, %03o, %04x, etc).
both output in "as short as possible hopefully lossless
form, see fz_ftoa for specifics.
a utf8 encoded int.
a fz_matrix*.
a fz_rect*.
a fz_point*.
output escaped strings in C/PDF syntax.
indicates that the values are 64bit.

---

```
%z{d,u,x} indicates
*/
size_t fz_vsnprintf(char
    args);
/*
    fz_snprintf: The non
*/
size_t fz_snprintf(char
/*
fz_printf: fprintf
*/
void fz_printf(fz_context
/*
    fz_vprintf: vfprintf
*/
void fz_vprintf(fz_context
    va_list ap);
```

that the value is
*buffer, size_t
va_list equivalent
*buffer, size_t
equivalent for output
*ctx, fz_output
equivalent for
*ctx, fz_output

```c
         a size_t.
        space, const char *fmt, va_list
of fz_vsnprintf.
       space, const char *fmt,...);
streams. See fz_snprintf.
         *out, const char *fmt,...);
       output streams. See fz_vsnprintf.
*out, const char *fmt,
```

###### 13.3.4 Seeking

As with fz streams, fz outputs normally move linearly, but in special cases,
can be seekable.

/*
fz_seek_output: Seek to the specified file position. See fseek
for arguments.
Throw an error on unseekable outputs.
*/
void fz_seek_output(fz_context *ctx, fz_output *out, fz_off_t off, int
whence);

Unlike fz streams, which support fz tell in all cases, fz outputs can only
fz tell output if they are seekable:

/*
fz_tell_output: Return the current file position. Throw an error
on unseekable outputs.
*/
fz_off_t fz_tell_output(fz_context *ctx, fz_output *out);

---

### Chapter 14

# Rendered Output Formats

##### 14.1 Overview

MuPDFs built in renderer (see subsection 9.5.2 Draw Device) produces inmemory arrays of contone values for areas of document pages. The MuPDF
library includes routines to be able to output these areas to a number of different output formats.

Typically these devices all follow a similar pattern, enabling either full page or
banded rendering to be performed according to the requirements of the particular application.

For a given format XXX, there tend to be 3 functions defined:

```
void fz_save_pixmap_as_XXX(fz_context *ctx, fz_pixmap *pixmap, char
    *filename);

void fz_write_pixmap_as_XXX(fz_context *ctx, fz_output *out, fz_pixmap
    *pixmap);

fz_band_writer *fz_new_XXX_band_writer(fz_context *ctx, fz_output *out);
```

The first function outputs a pixmap to a utf-8 encoded filename as a XXX formatted file. If the pixmap is not in a suitable colorspace/alpha configuration,
then an exception will be thrown.

The second function does the same thing, but to a given fz output rather than
to a named file. The use of a fz output allows for writing to memory buffers,
or even potentially to encrypt or compress further as the write progresses.

The third function returns a fz band writer to do the same thing.

---

##### 14.2 Band Writers

The purpose of the fz band writer mechanism is to allow banded rendering; rather than having to allocate a pixmap large enough to hold the entire
page at once, we instead render bands across the page and feed those to the
fz band writer which assembles them into a properly formed XXX format output stream.

Typically a band writer is created using a call such as fz new png band writer:

/*
fz_new_png_band_writer: Obtain a fz_band_writer instance
for producing PNG output.
*/
fz_band_writer *fz_new_png_band_writer(fz_context *ctx, fz_output *out);

The page output starts by calling fz write header. This both configures the
band writer for the type of data that is being sent, and triggers the output of
the file header:

/*
fz_write_header: Cause a band writer to write the header for
a banded image with the given properties/dimensions etc. This
also configures the bandwriter for the format of the data to be
passed in future calls.

w, h: Width and

Height of the

entire page.

n: Number of

components (including

spots and alphas).

alpha: Number of

alpha components.

xres, yres: X and

Y resolutions

in dpi.

pagenum: Page

number

cs: Colorspace

(NULL for bitmaps)

seps: Separation

details (or

NULL).

*/

Throws exception

if incompatible

data format.

void fz_write_header(fz_context *ctx, fz_band_writer *writer, int w, int
h, int n, int alpha, int xres, int yres, int pagenum, const
fz_colorspace *cs, fz_separations *seps);

This has the effect of setting the size and format of the data for the complete
image. The caller then proceeds to render the page in horizontal strips from the
top to the bottom, and pass them in to fz write band:

---

/*
fz_write_band:
of data for an
stride: The byte
for a pixel to the
on the row below.

Cause a band writer
image.
offset from the
first byte of

to write the next band
first byte of the data
the data for the same pixel

band_height: The

number of lines

in this band.

```c
    samples: Pointer to first byte of the data.
*/
void fz_write_band(fz_context *ctx, fz_band_writer *writer, int stride,
    int band_height, const unsigned char *samples);
```

The band writer keeps track of how much data has been written, and when an
entire page has been sent, it writes out any image trailer required.

For formats that can accommodate multiple pages, a new call to
fz write header will start the process again. Otherwise (or after the final
image), the band writer can be neatly discarded by calling:

```
void fz_drop_band_writer(fz_context *ctx, fz_band_writer *writer);
```

##### 14.3 PNM

The simplest output format supported is that of PNM. The pixmap can be
greyscale, or RGB, with or without alpha (though the alpha plane is always
ignored on writing).

```
/*
fz_save_pixmap_as_pnm: Save a pixmap as a
*/
void fz_save_pixmap_as_pnm(fz_context *ctx,
    *filename);
void fz_write_pixmap_as_pnm(fz_context *ctx,
    *pixmap);
fz_band_writer *fz_new_pnm_band_writer(fz_context
```

PNM image file.
fz_pixmap *pixmap, char
fz_output *out, fz_pixmap
*ctx, fz_output *out);

##### 14.4 PAM

Related to PNM we have PAM. The pixmap formats here can be greyscale, RGB
or CMYK, with or without alpha (and the alpha plane is written to the file).

---

The TUPLTYPE in the image header reflects the color and alpha configuration,
though not all readers support all variants.

```c
/*
    fz_save_pixmap_as_pam: Save a pixmap as a PAM image file.
*/
void fz_save_pixmap_as_pam(fz_context *ctx, fz_pixmap *pixmap, char
    *filename);

void fz_write_pixmap_as_pam(fz_context *ctx, fz_output *out, fz_pixmap
    *pixmap);

fz_band_writer *fz_new_pam_band_writer(fz_context *ctx, fz_output *out);
```

##### 14.5 PBM

Bitmaps suitable for output to the PBM format are generated by drawing to
greyscale contone (with no alpha), and then halftoning down to monochrome.

```c
/*
    fz_save_bitmap_as_pbm: Save a bitmap as a PBM image file.
*/
void fz_save_bitmap_as_pbm(fz_context *ctx, fz_bitmap *bitmap, char
    *filename);

void fz_write_bitmap_as_pbm(fz_context *ctx, fz_output *out, fz_bitmap
    *bitmap);

fz_band_writer *fz_new_pbm_band_writer(fz_context *ctx, fz_output *out);
```

##### 14.6 PKM

Bitmaps suitable for output to the PKM format are generated by drawing to
CMYK contone (with no alpha), and then halftoning down to give 1bpc cmyk.

```c
/*
    fz_save_bitmap_as_pkm: Save a 4bpp cmyk bitmap as a PAM image file.
*/
void fz_save_bitmap_as_pkm(fz_context *ctx, fz_bitmap *bitmap, char
    *filename);

void fz_write_bitmap_as_pkm(fz_context *ctx, fz_output *out, fz_bitmap
    *bitmap);

fz_band_writer *fz_new_pkm_band_writer(fz_context *ctx, fz_output *out);
```

---

##### 14.7 PNG

The PNG format will accept either greyscale or RGB pixmaps, with or without alpha. As a special case, alpha only pixmaps are accepted and written as
greyscale.

```c
/*
    fz_save_pixmap_as_png: Save a pixmap as a PNG image file.
*/
void fz_save_pixmap_as_png(fz_context *ctx, fz_pixmap *pixmap, const
    char *filename);

/*
    Write a pixmap to an output stream in PNG format.
*/
void fz_write_pixmap_as_png(fz_context *ctx, fz_output *out, const
    fz_pixmap *pixmap);

/*
    fz_new_png_band_writer: Obtain a fz_band_writer instance
    for producing PNG output.
*/
fz_band_writer *fz_new_png_band_writer(fz_context *ctx, fz_output *out);
```

Because PNG is such a useful and widely used format, we have another couple of functions. These take either a fz image or a fz pixmap and produce a
fz buffer containing a PNG encoded version. This is very useful when converting between document formats as we can frequently use a PNG version of
an image as a replacement for other image formats that may not be supported.

```
/*
Create a new buffer containing the image/pixmap in
*/
fz_buffer *fz_new_buffer_from_image_as_png(fz_context
    *image);
fz_buffer *fz_new_buffer_from_pixmap_as_png(fz_context
    *pixmap);
```

PNG format.
*ctx, fz_image
*ctx, fz_pixmap

##### 14.8 PSD

The PSD format is used by photoshop. It is especially useful as it allows the
inclusion of large numbers of spot colors, together with their ‘equivalent color’
information. This means it is the format of choice for outputting color correct
renders with spot colors and correct overprint processing. PSD files can be
written with grayscale, RGB or CMYK pixmaps, plus optional spots, with or
without alpha.

---

```c
/*
    fz_save_pixmap_as_psd: Save a pixmap as a PSD image file.
*/
void fz_save_pixmap_as_psd(fz_context *ctx, fz_pixmap *pixmap, const
    char *filename);

/*
    Write a pixmap to an output stream in PSD format.
*/
void fz_write_pixmap_as_psd(fz_context *ctx, fz_output *out, const
    fz_pixmap *pixmap);

/*
    fz_new_psd_band_writer: Obtain a fz_band_writer instance
    for producing PSD output.
*/
fz_band_writer *fz_new_psd_band_writer(fz_context *ctx, fz_output *out);
```

##### 14.9 PWG/CUPS

The PWG format is intended to encapsulate output for printers. As such there
are many values that can be set in the headers. To allow for this, we expose
these fields as an options structure that can be fed into the output functions.

```
typedef struct fz_pwg_options_s fz_pwg_options;
```

```c
struct fz_pwg_options_s
{
    /* These are not interpreted as CStrings by the writing code, but
    * are rather copied directly out. */
    char media_class[64];
    char media_color[64];
    char media_type[64];
    char output_type[64];

    unsigned int advance_distance;
    int advance_media;
    int collate;
    int cut_media;
    int duplex;
    int insert_sheet;
    int jog;
    int leading_edge;
    int manual_feed;
    unsigned int media_position;
    unsigned int media_weight;
    int mirror_print;
    int negative_print;
```

---

```c
unsigned int
    int orientation;
    int output_face_up;
unsigned int
    int separations;
    int tray_switch;
    int tumble;
    int media_type_num;
    int compression;
unsigned int
unsigned int
unsigned int
/* These are
    * are rather
char
char
};
```

```
         num_copies;
         PageSize[2];
         row_count;
         row_feed;
         row_step;
         not interpreted as CStrings by the writing code, but
          copied directly out. */
 rendering_intent[64];
 page_size_name[64];
```

No documentation for these fields is given here - for more information see the
PWG specification.

There are 2 sets of output functions available for PWG, those that take
fz pixmaps (for contone output) and those that take fz bitmaps (for halftoned
output).

PWG files are structured as a header (to identify the format), followed by a
stream of pages (images). Those functions that save (or write) a complete file
include the file header as part of their output. If the option is used to append
to a file, then the header is not added, as we presume we are appending new
page information to the end of an existing file.

In circumstances when the header is not output automatically (such as when
using the band writer) the header output must be triggered manually, by calling:

/*
Output the file header to a pwg stream, ready for pages to follow it.
*/
void fz_write_pwg_file_header(fz_context *ctx, fz_output *out);

###### 14.9.1 Contone

The PWG writer can accept pixmaps in greyscale, RGB and CMYK format,
with no alpha planes.

PWG files can be saved to a file using:

/*

---

*CHAPTER 14. RENDERED OUTPUT FORMATS*

fz_save_pixmap_as_pwg: Save a pixmap as a pwg
filename: The filename to save as (including extension).
append: If non-zero, then append a new page to existing file.
pwg: NULL, or a pointer to an options structure (initialised to zero
before being filled in, for future expansion).
*/
void fz_save_pixmap_as_pwg(fz_context *ctx, fz_pixmap *pixmap, char
*filename, int append, const fz_pwg_options *pwg);

The file header will only be sent in the case where we are not appending to an
existing file.

Alternatively, pages may be sent to an output stream. Two functions exist to
do this. The first always sends a complete PWG file (including header):

/*
Output a pixmap to an output stream as a pwg raster.
*/
void fz_write_pixmap_as_pwg(fz_context *ctx, fz_output *out, const
fz_pixmap *pixmap, const fz_pwg_options *pwg);

The second sends just the page data, and is therefore suitable for sending the
second or subsequent pages in a file. Alternatively, the header can be sent
manually, and then this function can be used for all the pages in a file.

/*
Output a page to a pwg stream to follow a header, or other pages.
*/
void fz_write_pixmap_as_pwg_page(fz_context *ctx, fz_output *out, const
fz_pixmap *pixmap, const fz_pwg_options *pwg);

Finally, a standard band writer can be used:

/*
fz_new_pwg_band_writer: Generate a new band writer for
contone PWG format images.
*/
fz_band_writer *fz_new_pwg_band_writer(fz_context *ctx, fz_output *out,
const fz_pwg_options *pwg);

In all cases, a NULL value can be sent for the fz pwg options field, in which
case default values will be used.

---

###### 14.9.2 Mono

The monochrome version of the PWG writer parallels the contone one. It can
accept monochrome bitmaps only.

PWG files can be saved to a file using:

/*
fz_save_bitmap_as_pwg:
filename: The filename
append: If non-zero, then
pwg: NULL, or a pointer
before being filled in,
*/
void fz_save_bitmap_as_pwg(fz_context
*filename, int append,

Save a bitmap
to save as
append a
to an options
for future
const

as a pwg
(including extension).
new page to existing file.
structure (initialised to zero
expansion).
*ctx, fz_bitmap *bitmap, char
fz_pwg_options *pwg);

The file header will only be sent in the case where we are not appending to an
existing file.

Alternatively, pages may be sent to an output stream. Two functions exist to
do this. The first always sends a complete PWG file (including header):

/*
Output a bitmap to an output stream
*/
void fz_write_bitmap_as_pwg(fz_context
fz_bitmap *bitmap, const fz_pwg_options

as a pwg raster.
*ctx, fz_output *out, const
*pwg);

The second sends just the page data, and is therefore suitable for sending the
second or subsequent pages in a file. Alternatively, the header can be sent
manually, and then this function can be used for all the pages in a file.

/*
Output a bitmap page to a pwg stream to follow a header, or other
pages.
*/
void fz_write_bitmap_as_pwg_page(fz_context *ctx, fz_output *out, const
fz_bitmap *bitmap, const fz_pwg_options *pwg);

Finally, a standard band writer can be used:

/*
fz_new_mono_pwg_band_writer: Generate a new band writer for
PWG format images.
*/

---

```
fz_band_writer *fz_new_mono_pwg_band_writer(fz_context *ctx, fz_output
    *out, const fz_pwg_options *pwg);
```

In all cases, a NULL value can be sent for the fz pwg options field, in which
case default values will be used.

##### 14.10 TGA

The TGA writer can accept pixmaps in greyscale, RGB and BGR formats, with
and without alpha.

/*
fz_save_pixmap_as_tga: Save a pixmap as a
Can accept RGB, BGR or Grayscale pixmaps,
alpha.
*/
void fz_save_pixmap_as_tga(fz_context *ctx,
char *filename);
/*
Write a pixmap to an output stream in TGA
Can accept RGB, BGR or Grayscale pixmaps,
alpha.
*/
void fz_write_pixmap_as_tga(fz_context *ctx,
*pixmap);
/*
fz_new_tga_band_writer: Generate a new band
format images. Note that image must be
flipped for use with this writer!
Can accept RGB, BGR or Grayscale pixmaps,
alpha.
is_bgr: True, if the image is generated in
*/
fz_band_writer *fz_new_tga_band_writer(fz_context
int is_bgr);

TGA image file.
with or without
fz_pixmap *pixmap, const
format.
with or without
fz_output *out, fz_pixmap
writer for TGA
generated vertically
with or without
bgr format.
*ctx, fz_output *out,

##### 14.11 PCL

PCL is not a standard image format, rather it is a page description language for
printers. Unfortunately, the exact implementation of PCL varies from printer
to printer, so it can be necessary to tweak the output according to the exact
intended destination.

---

Accordingly, we have a pcl options structure to allow this to happen. To use
this, you simply define a pcl options structure on the stack:

```
pcl_options options = { 0 };
```

Next you populate those options. Typically this is done by requesting a preset
from our current defined set.

/*
fz_pcl_preset:
preset.

Retrieve

a set of fz_pcl_options suitable for a given

opts: pointer

to options

structure to populate.

preset: Preset
ljet4 HP
dj500 HP
fs600
lj HP
lj2 HP
lj3 HP
lj3d HP
lj4 HP
lj4pl HP
lj4d HP
lp2563b HP
oce9050 Oce
Throws exception
*/
void fz_pcl_preset(fz_context
*preset);

to fetch.
DeskJet
DeskJet
Kyocera FS-600
LaserJet,
LaserJet
LaserJet
LaserJet
LaserJet
LaserJet
LaserJet
2563B line
9050 Line
on

Currently defined presets include:
500
HP LaserJet Plus
IIp, HP LaserJet IId
III
IIId
4
4 PL
4d
printer
printer
unknown preset.
*ctx, fz_pcl_options *opts, const char

These options can then be tweaked further using fz pcl option:

/*

fz_pcl_option: Set a
supplied options structure.

given PCL option to a given value in the

opts: The option structure

to modify,

option: The option to

change.

val: The value that the
values depend on the

option should be set to. Acceptable ranges of
option in question.

Throws an exception on attempt to set an unknown option, or an
illegal value.

---

###### CHAPTER 14. RENDERED OUTPUT FORMATS

Currently defined options/values

are as follows:

spacing,0
spacing,1
spacing,2
spacing,3
mode2,0 or 1
mode3,0 or 1
mode3,0 or 1
eog_reset,0 or 1
has_duplex,0 or 1
has_papersize,0 or 1
has_copies,0 or 1
is_ljet4pjl,0 or 1
is_oce9050,0 or 1
*/
void fz_pcl_option(fz_context
*option, int val);

No vertical spacing capability
PCL 3 spacing (<ESC>*p+<n>Y)
PCL 4 spacing (<ESC>*b<n>Y)
PCL 5 spacing (<ESC>*b<n>Y and clear seed
row)
Disable/Enable mode 2 graphics compression
Disable/Enable mode 3 graphics compression
Disable/Enable mode 3 graphics compression
End of graphics (<ESC>*rB) resets all
parameters
Duplex supported (<ESC>&l<duplex>S)
Papersize setting supported
(<ESC>&l<sizecode>A)
Number of copies supported
(<ESC>&l<copies>X)
Disable/Enable HP 4PJL model-specific output
Disable/Enable Oce 9050 model-specific
output
*ctx, fz_pcl_options *opts, const char

###### 14.11.1 Color

Color PCL output can be generated from RGB pixmaps with alpha (though the
alpha is ignored) using:

```
void fz_save_pixmap_as_pcl(fz_context *ctx, fz_pixmap *pixmap, char
    *filename, int append, const fz_pcl_options *pcl);

void fz_write_pixmap_as_pcl(fz_context *ctx, fz_output
    fz_pixmap *pixmap, const fz_pcl_options *pcl);
```

*out, const

```
fz_band_writer *fz_new_color_pcl_band_writer(fz_context *ctx, fz_output
    *out, const fz_pcl_options *options);
```

This is 24bpp RGB output, relying on the printers ability to dither. Blank lines
are skipped, repeated lines are coded efficiently, and other lines are coded using
deltas. Nonetheless file sizes can still be large with this output method.

###### 14.11.2 Mono

Monochrome PCL output can be generated from monochrome bitmaps. These
are generated by rendering to greyscale (no alpha) pixmaps and dithering down.
The functions in question are:

---

```c
fz_band_writer *fz_new_mono_pcl_band_writer(fz_context *ctx, fz_output
    *out, const fz_pcl_options *options);

void fz_write_bitmap_as_pcl(fz_context *ctx, fz_output *out, const
    fz_bitmap *bitmap, const fz_pcl_options *pcl);

void fz_save_bitmap_as_pcl(fz_context *ctx, fz_bitmap *bitmap, char
    *filename, int append, const fz_pcl_options *pcl);
```

##### 14.12 Postscript

Postscript output is currently done as image output rather than high-level objects.

Pixmaps suitable for PS image output are greyscale, RGB or CMYK with no
alpha.

```
void fz_write_pixmap_as_ps(fz_context *ctx, fz_output *out, const
    fz_pixmap *pixmap);

void fz_save_pixmap_as_ps(fz_context *ctx, fz_pixmap *pixmap, char
    *filename, int append);

fz_band_writer *fz_new_ps_band_writer(fz_context *ctx, fz_output *out);
```

Postscript requires file level headers and trailers, over and above that produced
by the band writer itself. These can be generated using the following functions:

```
void fz_write_ps_file_header(fz_context *ctx, fz_output *out);

void fz_write_ps_file_trailer(fz_context *ctx, fz_output *out, int
    pages);
```

These are not generated by the band writer itself to allow a single output stream
to be generated containing many pages, but a single file header and trailer.

---

Chapter 15

# The Document Writer interface

##### 15.1 Usage

As well as opening existing documents, MuPDF contains functions to allow the
easy creation of new documents. The most general form of this functionality
takes the form of the fz document writer interface.

A document writer is obtained by calling a generation function. The most
general purpose one is:

/*
fz_new_document_writer: Create a new fz_document_writer, for a
file of the given type.
path: The document name to write (or NULL for default)
format: Which format to write (currently cbz, pdf, pam, pbm,
pgm, pkm, png, ppm, pnm, svg, tga)
options: NULL, or pointer to comma separated string to control
file generation.
*/
fz_document_writer *fz_new_document_writer(fz_context *ctx, const char
*path, const char *format, const char *options);

Alternatively, direct calls to generate specific document writers can be used,
such as:

```c
fz_document_writer *fz_new_cbz_writer(fz_context *ctx, const char *path,
    const char *options);
```

---

fz_document_writer
const char
fz_document_writer
const char
fz_document_writer
*path, const
fz_document_writer
*path, const
fz_document_writer
*path, const
fz_document_writer
*path, const
fz_document_writer
*path, const
fz_document_writer
*path, const
fz_document_writer
*path, const
fz_document_writer
*path, const

```c
*fz_new_pdf_writer(fz_context *ctx,
               *options);
*fz_new_svg_writer(fz_context *ctx,
               *options);
*fz_new_png_pixmap_writer(fz_context
                 char *options);
*fz_new_tga_pixmap_writer(fz_context
                 char *options);
*fz_new_pam_pixmap_writer(fz_context
                 char *options);
*fz_new_pnm_pixmap_writer(fz_context
                 char *options);
*fz_new_pgm_pixmap_writer(fz_context
                 char *options);
*fz_new_ppm_pixmap_writer(fz_context
                 char *options);
*fz_new_pbm_pixmap_writer(fz_context
                 char *options);
*fz_new_pkm_pixmap_writer(fz_context
                 char *options);
```

const char *path,
const char *path,
*ctx, const char
*ctx, const char
*ctx, const char
*ctx, const char
*ctx, const char
*ctx, const char
*ctx, const char
*ctx, const char

Once a fz document writer has been created, pages can be written to the
document one at a time. The process is started by calling fz begin page:

/*
fz_begin_page: Called to start the process of writing a page to

a document.
mediabox: page size rectangle in points.
Returns a fz_device to write page contents to.

```
*/
fz_device *fz_begin_page(fz_context *ctx, fz_document_writer *wri, const
    fz_rect *mediabox);
```

This function returns a fz device pointer that should be used to write the
page contents to. This can be done by making a sequence of normal device calls
(see chapter 9 The Device interface) to paint the page with its content. One
of the most common ways of doing this is by calling fz run page contents on
another open document. This therefore offers a quick mechanism for converting
documents from one format to another.

Once the page contents have all been written, the page is finalized by calling
fz end page:

/*
fz_end_page: Called to end the process of writing a page to a
document.
*/

---

*CHAPTER 15. THE DOCUMENT WRITER INTERFACE*

```
void fz_end_page(fz_context *ctx, fz_document_writer *wri);
```

At this point, many formats will allow more pages to be written, simply by
repeating the fz begin page, output, fz end page loop.

When all the pages have been written, the produced document can be finalized
by calling fz close document writer:

/*
fz_close_document_writer: Called to end the process of writing
pages to a document.
This writes any file level trailers required. After this
completes successfully the file is up to date and complete.
*/
void fz_close_document_writer(fz_context *ctx, fz_document_writer *wri);

Finally, the document writer itself can be freed in the usual fashion by calling
fz drop document writer:

/*
fz_drop_document_writer: Called to discard a fz_document_writer.
This may be called at any time during the process to release all
the resources owned by the writer.
Calling drop without having previously called drop may leave
the file in an inconsistent state.
*/
void fz_drop_document_writer(fz_context *ctx, fz_document_writer *wri);

##### 15.2 Implementation

Support for a new type of document writer requires a new structure, derived
from fz document writer:

```
typedef struct
{
    fz_document_writer_begin_page_fn *begin_page;
    fz_document_writer_end_page_fn *end_page;
    fz_document_writer_close_writer_fn *close_writer;
    fz_document_writer_drop_writer_fn *drop_writer;
    fz_device *dev;
} fz_document_writer;
```

For instance:

typedef struct
{

---

```
    fz_document_writer super;
    <foo specific fields>
} foo_document_writer;
```

A generator function should be defined to return such an instance, perhaps:

```c
fz_document_writer *fz_new_foo_document_writer(fz_context *ctx, const
    char *path, <foo specific params>) {
    foo_document_writer *foo = fz_new_derived_document_writer(ctx,
        foo_document_writer, foo_begin_page, foo_end_page, foo_close,
        foo_drop);

    <initialise foo specific fields>

    return &foo->super;
}
```

This uses a friendly macro that allocates a structure of the required size, initialises the function pointers as required, and zeroes the extra values in the
structure.

/*
fz_new_document_writer_of_size: Internal function to allocate a
block for a derived document_writer structure, with the base
structure’s function pointers populated correctly, and the extra
space zero initialised.
*/
fz_document_writer *fz_new_document_writer_of_size(fz_context *ctx,
size_t size, fz_document_writer_begin_page_fn *begin_page,
fz_document_writer_end_page_fn *end_page,
fz_document_writer_close_writer_fn *close,
fz_document_writer_drop_writer_fn *drop);

```c
#define fz_new_derived_document_writer(CTX,TYPE,
                                       BEGIN_PAGE,END_PAGE,CLOSE,DROP)\
    ((TYPE *)Memento_label(\
                fz_new_document_writer_of_size(CTX,sizeof(TYPE),\
                                               BEGIN_PAGE,END_PAGE,\
                                               CLOSE,DROP),#TYPE))
```

The actual work for the document writer is done in the functions that are
passed to fz new derived document writer. In the example above these were
foo begin page, foo end page, foo close, and foo drop. These have the following 4 types respectively.

/*
fz_document_writer_begin_page_fn: Function type to start
the process of writing a page to a document.

---

mediabox: page size rectangle in points.
Returns a fz_device to write page contents to.
*/
typedef fz_device *(fz_document_writer_begin_page_fn)(fz_context *ctx,
fz_document_writer *wri, const fz_rect *mediabox);
/*
fz_document_writer_end_page_fn: Function type to end the
process of writing a page to a document.
dev: The device created by the begin_page function.
*/
typedef void (fz_document_writer_end_page_fn)(fz_context *ctx,
fz_document_writer *wri, fz_device *dev);
/*
fz_document_writer_close_writer_fn: Function type to end
the process of writing pages to a document.
This writes any file level trailers required. After this
completes successfully the file is up to date and complete.
*/
typedef void (fz_document_writer_close_writer_fn)(fz_context *ctx,
fz_document_writer *wri);
/*
fz_document_writer_drop_writer_fn: Function type to discard
an fz_document_writer. This may be called at any time during
the process to release all the resources owned by the writer.
Calling drop without having previously called close may leave
the file in an inconsistent state.
*/
typedef void (fz_document_writer_drop_writer_fn)(fz_context *ctx,
fz_document_writer *wri);

Once defined, if this is intended to be a generally useful document writer, it
should probably be hooked into fz new document writer, where it can be selected by appropriate format and options strings.

---

### Chapter 16

### Stories

##### 16.1 Overview

Stories provide a way to easily layout styled content for use with devices, such
as those offered by Document Writers (see chapter 15 The Document Writer
interface).

The concept of a story comes from desktop publishing, which in turn (I believe)
gets it from newspapers. If you consider a traditional newspaper layout, it will
consist of various news articles (stories) that are laid out into multiple columns,
possibly across multiple pages.

Accordingly, MuPDF uses a story to represent a flow of text with styling information. The user of the story can then supply a sequence of rectangles into
which the story will be laid out, and the positioned text can then be drawn to
an output device. This keeps the concept of the text itself (the story) to be
separated from the areas into which the text should be flowed (the layout).

Anyone who has ever tried to put together such a document will spot a problem
here; you can’t know how exactly how much space is going to be required for
a given story without trying to lay it out, and thus you can’t be sure your
proposed layout is perfect without having tried it at least once.

Accordingly, MuPDF allows stories to be positioned multiple times with different layouts, and will feed back information about how much of each rectangle
has been used so the caller can refine the layout and try again.

If this all sounds complex, don’t worry. It’s really quite simple, and many
applications will never need to worry about much of it.

---

###### 16.1.1 Styled Text

So, stories are to be created from styled text. Clearly we’ll want to allow for
common constructs such as as headings, paragraphs and lists, and we’ll want to
have ways to specify styles like fonts, colours, text alignment and spacing.

Rather than reinventing the wheel and coming up with our own custom language to specify styled text, MuPDF uses HTML. It has the benefit of being
well understood, well documented, and well-provided with a range of tutorials.
Almost every programmer will have a least a rudimentary understanding of the
basics of HTML.

The HTML engine in MuPDF is very simple; basically HTML4 with CSS2.
Javascript is not supported, nor is absolute positioning of content. Table support
is present, but rudimentary at the current time. Think of HTML as being simple
styled content, and you won’t go far wrong.

Consequently, stories are created from a block of HTML with an optional block
of CSS.

###### 16.1.2 Programmatic content

Another common use case for stories is where content is generated by a program; perhaps pulling information from a database and laying it out for human
reading.

As an example, consider that we are generating a receipt for a list of purchases.
The story content might be a list with an item for each of the things purchased.

The caller could construct an HTML document textually, but this can be time
consuming, awkward and error prone. In the world of the web, such document
manipulations would generally be done using the HTML DOM.

Accordingly, once a story has been created, the user can retrieve a pointer to a
DOM-like view on the document. This allows sections of the document to be
searched for, cloned, edited, rewritten, and otherwise manipulated.

This DOM-like view persists until the first layout call (or until the warnings are
retrieved for the document), at which point the story content is fixed.

###### 16.1.3 Life cycle

The typical life cycle for a story is as follows:

1. Create a story.

2. Optionally: Get the DOM pointer for that story and manipulate the document content with it.

3. Optionally: Get the warnings associated with parsing the story.

---

4. Place the story into a rectangle. This returns the bounds of the content
that fitted, and whether there is more that didn’t fit.

5. If the fit wasn’t good enough, the caller can repeat step 4 multiple times
until they are happy.

6. Draw the laid out chunk of story to the output device (which can be
NULL).

7. If stage 4 said there was more content still to be fitted, then the caller
can jump back to stage 4 to lay out the rest of the story, automatically
continuing where the previous attempt to place the story left off.

8. At any point during this process, the caller can reset the story and jump
back to stage 3 to start placing the story from the start again. This
allows ’dry runs’ to take place with a dummy (null) output device where
the number/size/positions of rectangles can be tweaked until the caller is
happy with the result.

9. Finally, the story is dropped.

##### 16.2 Creating a story

A story is represented as usual by a fz story structure:

```
typedef struct fz_story_s fz_story;
```

These are created from a buffer containing utf-8 encoded HTML, an optional
C-string containing any CSS styling required, and the default ’em’ size to use
for the text.

/*
Create a text story using styled html.
*/
fz_story *fz_new_story(fz_context *ctx, fz_buffer *buf, const char
*user_css, float em, fz_archive *archive);

Passing a NULL buffer will be treated as an empty document. This may be
useful for creating empty stories that can be added to using the DOM.

The user css string allows extra CSS definitions to be supplied over and above
the default CSS built into MuPDF. Again, NULL can be used to indicate the
empty string.

See section 16.10 Styling stories for notes on recommended styles to use.

The archive pointer is used as a source for loading data for any images and fonts
that may be referenced in the document. For simple HTML documents that
use only inbuilt fonts and no images (or images that use data: URLs) then this
can be NULL.

---

See chapter 17 Archives for more details.

If a non-NULL pointer is passed in, the caller retains its reference, and hence
must still call fz drop archive. This can happen at any point after calling
fz new story() as a reference to the archive will be taken to ensure the underlying story is not freed until the story has finished with it.

##### 16.3 Document manipulations

Once created, the HTML can be programmatically manipulated using a DOM.
The first step is to get a fz xml pointer to the top node of the document:

/*
Get a borrowed reference to the DOM document pointer for this
story. Do not destroy this reference, it will be destroyed
on the first call to fz_place_story or fz_story_warnings.
*/
fz_xml *fz_story_document(fz_context *ctx, fz_story *story);

###### 16.3.1 Node contents

Every node in the DOM can either be a tagged node, or a text node. Only
tagged nodes can have attributes (see subsection 16.3.7 Node attributes) and
children.

To find out which, call:

/**
Return tag of XML node. Return NULL for text nodes.
*/
char *fz_xml_tag(fz_xml *item);

This returns a pointer to borrowed memory - do not free it.

If that returns NULL then it is a text node. The textual content for a node can
be retrieved using:

/**
Return the text content of an XML node.
Return NULL if the node is a tag.
*/
char *fz_xml_text(fz_xml *item);

Again the pointer returned is to borrowed memory - do not free it.

---

###### 16.3.2 Navigation

Armed with that document pointer, we can navigate around the xml nodes that
make up the structure of the document. The most basic operations are:

/**
Return a borrowed reference to the first child of a node,
or NULL if there isn’t one.
*/
fz_xml *fz_dom_first_child(fz_context *ctx, fz_xml *elt);
/**
Return a borrowed reference to the parent of a node,
or NULL if there isn’t one.
*/
fz_xml *fz_dom_parent(fz_context *ctx, fz_xml *elt);
/**
Return a borrowed reference to the next sibling of a node,
or NULL if there isn’t one.
*/
fz_xml *fz_dom_next(fz_context *ctx, fz_xml *elt);
/**
Return a borrowed reference to the previous sibling of a node,
or NULL if there isn’t one.
*/
fz_xml *fz_dom_previous(fz_context *ctx, fz_xml *elt);

Each of these will return NULL if there is no such node. Note that the pointers
returned from each of these are borrowed references, so should not be dropped.
Their lifespan is the same as that of the original document pointer (i.e. they are
guaranteed to exist only until the warnings are retrieved, or the first placement
operation is attempted).

Note that only tagged nodes have children; attempting to ask for the first child
of a text node will always return NULL.

If you intend to walk the xml tree using these, it is generally best to start at
a known position. The most useful node (other than the top level document
pointer itself) is the node that represents the BODY tag from the HTML. This
can be retrieved using:

/**
Return a borrowed reference for the ’body’ element of
the given DOM.
*/
fz_xml *fz_dom_body(fz_context *ctx, fz_xml *dom);

---

###### 16.3.3 Searching

While manually walking the tree may be acceptable for many applications, as
documents grow in complexity this can be a time consuming business. Accordingly, we can also traverse the tree by searching for matching nodes. There are
various sets of functions for such searches depending on exactly where you want
to search.

The first, and simplest set of functions allow you to search the siblings of a node
looking for specific tags:

/**
Search the siblings of XML nodes starting with item looking for
the first with the given tag.
Return NULL if none found.
*/
fz_xml *fz_xml_find(fz_xml *item, const char *tag);

Once you have found such a tag, the following call can be used to find second
(and subsequent) matches:

/**
Search the siblings
of item looking for
Return NULL if none
*/
fz_xml *fz_xml_find_next(fz_xml

of XML nodes
the first with
found.
*item,

starting with the first sibling
the given tag.
const char *tag);

The final function in this set is a convenience wrapper for starting the search
from the first child of a node.

/**
Search the siblings
of item looking for
Return NULL if none
*/
fz_xml *fz_xml_find_down(fz_xml

of XML nodes
the first with
found.
*item,

starting with the first child
the given tag.
const char *tag);

The next set of search functions perform the same 3 tasks as the above ones, but
with the ability to search for nodes with matching attributes. If tag is NULL
then all nodes will be considered, otherwise the search will be restricted to only
nodes with matching tags.

/**
Search the siblings of XML nodes starting with item looking for
the first with the given tag (or any tag if tag is NULL), and

---

```c
with a matching
    Return NULL if none
*/
fz_xml *fz_xml_find_match(fz_xml
*att, const char
/**
    Search the siblings
    of item looking for
    is NULL), and with a
    Return NULL if none
*/
fz_xml *fz_xml_find_next_match(fz_xml
*att, const char
/**
    Search the siblings
    of item looking for
tag is NULL), and
    Return NULL if none
*/
fz_xml *fz_xml_find_down_match(fz_xml
*att, const char
```

attribute.
found.
*item, const char *tag, const char
*match);
of XML nodes starting with the first sibling
the first with the given tag (or any tag if tag
matching attribute.
found.
*item, const char *tag, const char
*match);
of XML nodes starting with the first child
the first with the given tag (or any tag if
with a matching attribute.
found.
*item, const char *tag, const char
*match);

Both of those sets of functions search fairly restricted areas of a document.
The final set is much more broad ranging, allowing the whole document to be
searched for matches at all levels.

/**
Perform a depth first search from item, returning the first
child that matches the given tag (or any tag if tag is NULL),
with the given attribute (if att is non NULL), that matches
match (if match is non NULL).
*/
fz_xml *fz_xml_find_dfs(fz_xml *item, const char *tag, const char *att,
const char *match);
/**
Perform a depth first search onwards from item, returning the first
child that matches the given tag (or any tag if tag is NULL),
with the given attribute (if att is non NULL), that matches
match (if match is non NULL).
*/
fz_xml *fz_xml_find_next_dfs(fz_xml *item, const char *tag, const char
*att, const char *match);

---

This is the Swiss Army Knife of search functions. Firstly, either all tags to
be searched, or just specific ones, based upon the value of tag. Secondly, the
results can be limited to nodes that have a given attribute based upon the value
of att. Finally, in the event that a node has the requested attribute, we can
choose to limit the results to only those nodes where the attribute value matches
match.

These functions follow a depth first traversal of the tree, meaning that the children of a node will be considered before the nodes successor siblings. Also, in the
event that a match is not found in any of the initial nodes children, or siblings,
the search will contine with its ancestor nodes (and their siblings/children) too.

The simple way to understand this is to think that if you call fz xml find dfs
on the root node of a document, and then call fz xml find next dfs repeatedly
on all matches until it returns NULL you will have checked the entire document
for matches.

###### 16.3.4 Modifying the structure

Nodes within the XML tree can either be nodes with a tag, or simple text nodes.
These, respectively, are created by using the following functions:

Create an element of a given tag type for the given DOM.
The element is not linked into the DOM yet.
*/
fz_xml *fz_dom_create_element(fz_context *ctx, fz_xml *dom, const char
*tag);
/**
Create a text node for the given DOM.
The element is not linked into the DOM yet.
*/
fz_xml *fz_dom_create_text_node(fz_context *ctx, fz_xml *dom, const char
*text);

The result of both of these is a pointer to a new node that is not yet linked into
the DOM. Such nodes will not have any effect on the document until they are
inserted using one of the following self-explanatory functions:

/**
Insert an element as the last child of a parent, unlinking the
child from its current position if required.
*/
void fz_dom_append_child(fz_context *ctx, fz_xml *parent, fz_xml *child);
/**

---

Insert an element (new_elt), before
unlinking the new_elt from its
*/
void fz_dom_insert_before(fz_context
*new_elt);
/**
Insert an element (new_elt), after
unlinking the new_elt from its
*/
void fz_dom_insert_after(fz_context

another element
current position if
*ctx, fz_xml *node,
another element
current position if
*ctx, fz_xml *node,

(node),
required.
fz_xml
(node),
required.
fz_xml *new_elt);

It is worth noting that every node in the DOM can appear just once in the DOM.
This means that if you navigate through the document to find a node, node1,
say, and you then use one of these insertion functions to put node1 somewhere
else within the document, it (and all its children) will implicitly be unlinked
from its old position first.

###### 16.3.5 Cloning a node

Sometimes it can be very useful to be able to copy a node and all its children.
The following function allows exactly this:

/**
Clone an element (and its children).
A borrowed reference to the clone is returned. The clone is not
yet linked into the DOM.
*/
fz_xml *fz_dom_clone(fz_context *ctx, fz_xml *elt);

For instance, a document might be created with a ’template’ entry in it. This
could be found using fz xml find dfs, and then that template could be cloned.
This returns a complete subtree rooted at the cloned node, initially disjoint from
the document itself.

More ’find’ operations can be carried out within this tree, where different nodes
can be located and rewritten to convert the clone of the template to being a
fully fleshed-out instance.

Then this tree can be inserted into the document as a whole.

An example of constructing a document and filling it out using templates can
be seen in docs/examples/storytest.c

###### 16.3.6 Deletion

Finally, nodes can be removed from the document using:

---

/**
Remove an element from the DOM. The element can be added back
elsewhere
if required.
No reference counting changes for the element.
*/
void fz_dom_remove(fz_context *ctx, fz_xml *elt);

The node is not actually deleted (i.e. it remains valid) and can be reinserted.
The storage used for the node will be retrieved when the XML tree as a whole
is removed on the first call to either fz story warnings or fz place story.

To continue the example from the previous subsection, a typical use of this
might be to delete the template node from the document after we have cloned
it enough times.

###### 16.3.7 Node attributes

Every (non-text) XML node can have a set of attributes. Each attribute is a
key/value pair, with both key and values being strings. Each key is guaranteed
to be unique for that given node.

If you are looking for a particular attribute you can query it directly, using:

/**
Retrieve the value of a given attribute from a given element.
Returns a borrowed pointer to the value or NULL if not found.
*/
const char *fz_dom_attribute(fz_context *ctx, fz_xml *elt, const char
*att);

Alternatively, if you want to know all the attributes that a given node has, you
can enumerate them by repeatedly calling:

/**
Enumerate through the attributes of an
Call with i=0,1,2,3... to enumerate
On return *att and the return value will
that many attributes to read. Otherwise,
with a borrowed pointer to the attribute
value will be a borrowed pointer to the
*/
const char *fz_dom_get_attribute(fz_context
const char **att);

element.
attributes.
be NULL if there are not
*att will be filled in
name, and the return
value.
*ctx, fz_xml *elt, int i,

---

It is worth noting that attributes are not ordered in any particular way.

An attribute can be added (or changed) for a node using:

/**
Add an attribute to an element.
Ownership of att and value remain with the caller.
*/
void fz_dom_add_attribute(fz_context *ctx, fz_xml *elt, const char *att,
const char *value);
And finally, an attribute can be removed from a node using:
/**
Remove an attribute from an element.
*/
void fz_dom_remove_attribute(fz_context *ctx, fz_xml *elt, const char
*att);

##### 16.4 Parsing warnings

As a convenience, we provide a way to retrieve a string full of any warnings that
might be given as we parse the HTML and CSS. This is entirely optional.

/*
Retrieve the warnings given from parsing this story.
If there are warnings, this will be returned as a NULL terminated
C string. If there are no warnings, this will return NULL.
These warnings will not be complete until AFTER any DOM manipulations
have been completed.
This function does not need to be called, but once it has been
the DOM is no longer accessible, and any fz_xml pointer
retrieved from fz_story_docment is no longer valid.
*/
const char *fz_story_warnings(fz_context *ctx, fz_story *story);

Because the document manipulation stage can change the CSS embedded within
the document (in terms of inline styles), we can only retrieve the warnings after
such manipulation is complete.

If the function returns NULL, then no warnings were generated.

If your program is taking user supplied HTML/CSS, then displaying these warnings would seem sensible given MuPDFs limitations in terms of features sup- ported. In common with HTML consumers the world over, the fact that no
warnings are given should not be taken as a guarantee that the HTML will not
have problems!

##### 16.5 Placing the story

As well as the textual content, stories notionally contain a ’current point’. This
is the position within the story where the next placement attempt will start
from. When first created this current point is set to the start of the story.

Callers should then figure out the first rectangle into which the story should be
placed, and pass that into the following:

/*
Place (or continue placing) a story into the supplied rectangle
’where’, updating ’filled’ with the actual area that was used.
Returns zero if all the content fitted, non-zero if there is
more to fit.
Note, that filled may not be returned as a strict subset of
where, due to padding/margins at the bottom of pages, and
non-wrapping content extending to the right.
Subsequent calls will attempt to place the same section of story
again and again, until the placed story is drawn using fz_draw_story,
whereupon subsequent calls to fz_place_story will attempt to place
the unused remainder of the story.
After this function is called, the DOM is no longer accessible,
and any fz_xml pointer retrieved from fz_story_document is no
longer valid.
*/
int fz_place_story(fz_context *ctx, fz_story *story, fz_rect where,
fz_rect *filled);

The return value tells you whether there is ’more’ still to lay out, and the
rectangle returned within filled tells you how much space was actually used.

Generally the filled rectangle should be a subset of the rectangle passed in, but
this may not always be the case. Callers may want to place a clip box around
the draw call if this is a problem.

After consulting the filled box, the caller can choose to retry with different boxes
by just calling the function again (as many times as required). Each placement
attempt will place the same content again (starting at the current point).

When the caller is happy, they simply continue to next stage.

---

##### 16.6 Inspecting the placed story

In some cases, the caller may wish to inspect the positions at which different
elements have been laid out.

The classic example of this would be where a large story is being laid out over
multiple pages - perhaps the complete text of a book. In order to generate
a table of contents for the book, the caller would like to know whereabouts
chapters, sections and subsections start. Clearly this cannot be know until the
story has been placed.

Accordingly, we offer a function to enumerate the positions of different elements
placed in the last call to fz place story:

/*
Enumerate the positions for
This will cause the supplied
each
element in the story that is
*/
void fz_story_positions(fz_context
fz_story_position_callback

key blocks
function
either a
*ctx,
*cb, void

in the story.
to be called with details of
header, or has an id.
fz_story *story,
*arg);

This function takes a callback function as a parameter, and calls that for every
’interesting’ element placed by the most recent call to fz place story. An
element is currently deemed to be interesting if it is either a heading, or has an
id attribute. This definition may be extended to other elements in future.

The callback is provided both with the argument passed to fz story positions
and with the pointer to a structure filled with information:

typedef struct
{
/* The overall depth of this element in the box structure.
* This can be used to compare the relative depths of different
* elements, but shouldn’t be relied upon not to change between
* different versions of MuPDF. */
int depth;
/* The heading level of this element. 0 if not a header, or 1-6 for
h1-h6. */
int heading;
/* The id for this element. */
const char *id;
/* The rectangle for this element. */
fz_rect rect;

---

```html
    /* The immediate text for this element. */
    const char *text;

    /* This indicates whether this opens and/or closes this element.
    *
    * As we traverse the tree we do a depth first search. In order for
    * the caller of fz_story_positions to know whether a given element
    * is inside another element, we therefore announce ’start’ and
         ’stop’
    * for each element. For instance, with:
    *
    *   <div id="part1">
    *   <h1>Chapter 1</h1>...
    *   <h1>Chapter 2</h1>...
    *   ...
    *   </div>
    *   <div id="part2">
    *   <h1>Chapter 10</h1>...
    *   <h1>Chapter 11</h1>...
    *   ...
    *   </div>
    *
    * We would announce:
    *   + id=’part1’ (open)
    *   + header=1 "Chapter 1" (open/close)
    *   + header=1 "Chapter 2" (open/close)
    *   ...
    *   + id=’part1’ (close)
    *   + id=’part2’ (open)
    *   + header=1 "Chapter 10" (open/close)
    *   + header=1 "Chapter 11" (open/close)
    *   ...
    *   + id=’part2’ (close)
    *
    * If bit 0 is set, then this ’opens’ the element.
    * If bit 1 is set, then this ’closes’ the element.
    */
    int open_close;

    /* A count of the number of rectangles that the layout code has
        split the
    * story into so far. After the first layout, this will be 1. If a
    * layout is repeated, this number is not incremented. */
    int rectangle_num;
  fz_story_element_position;

typedef void (fz_story_position_callback)(fz_context *ctx, void *arg,
    const fz_story_element_position *);
```

---

The different entries in the fz story element position are worthy of discussion.

depth is a simple numerical count of the number of layers down the heirarchy
this element is. The exact meaning of this may change in future, dependent as
it is on the way that the HTML parser behaves, but it should suffice in simple
comparisons to spot whether elements are at the same level or not.

If an element is a heading (from a h1..h6 tag) then heading will be set to the
appropriate value (1 to 6), otherwise it will be zero.

If an element has an id attribute then id will be a pointer to a null terminated
string with the id in it. If not, it will be NULL. Ownership of this string remains
with MuPDF - do not free it, or rely on it being valid beyond the life of the
callback.

The element bounds are given in rect.

If an element immediately contains any text, this will be collated into a string
and a pointer returned to it in text. Again, ownership of this string remains
with MuPDF - do not free it, or rely on it being valid beyond the life of the
callback.

The open close field is perhaps less immediately obvious, and is best explained
with the help of an example.

The laid out structure is a heirarchical one, with elements that may encapsulate
other elements. Consider the layout created by the following HTML fragment.

```html
<div id="part1">
 <h1>Chapter 1</h1>
  ...
 <h1>Chapter 2</h1>
  ...
</div>
<div id="part2">
 <h1>Chapter 6</h1>
  ...
 <h1>Chapter 7</h1>
  ...
</div>
```

The headings for Chapter 1 and 2 are contained within the div with
id="part1", so to indicate this nesting we perform the callbacks as follows:

❼ id=”part1” open close=1

❼ header=1 text=”Chapter 1” open close=1

❼ header=1 text=”Chapter 1” open close=2

❼ header=1 text=”Chapter 2” open close=1

---

❼ header=1 text=”Chapter 2” open close=2

❼...

❼ id=”part1” open close=2

❼ id=”part2” open close=1

❼ header=1 text=”Chapter 6” open close=1

❼ header=1 text=”Chapter 6” open close=2

❼ header=1 text=”Chapter 7” open close=1

❼ header=1 text=”Chapter 7” open close=2

❼...

❼ id=”part2” open close=2

The best way to understand this is to consider the nodes of the tree in the order
in which they would be visited during a depth first traversal. When a node is
visited and found to be ’interesting’, we send a callback for it, with bit 0 of
open close set. This indicates that this node is ’opening’.

We then continue to traverse all its children, performing the callbacks for them as
required. Before we pass onto our next sibling (or our parent, as appropriate),
we perform another callback, this time with bit 1 of open close set. This
indicates that the node is ’closing’.

Thus any callbacks that happen between the ’opening’ of a node and the ’closing’
of it are known to be nested within it.

Note that in future, MuPDF may make callbacks with both bits 0 and 1 set at
the same time (to indicate that a node has no children).

Similarly, future versions of MuPDF may define more bits within open close,
so care should be taken to test bitwise, rather than just for the value as a
whole. Finally, such future versions of MuPDF may make calls on a node that
are neither opens or closes, so callers should cope with neither bit 0 or 1 being
set.

The caller is free to make as many calls to fz story positions as they want
to (including none!). Once finished they can either return to the placing stage
(perhaps to modify the placement rectangle based upon information gathered
from the callbacks), or they can proceed to draw the placed content.

##### 16.7 Drawing the placed story

After having successfully placed (some of) the story into a rectangle, the next
stage is to draw that content out. This is done by calling:

---

/*
Draw the placed story to the given device.
This moves the point at which subsequent calls to fz_place_story
will restart placing to the end of what has just been output.
*/
void fz_draw_story(fz_context *ctx, fz_html_story *story, fz_device
*dev, fz_matrix ctm);

If this is just a dry run to evaluate the complete layout, dev can be passed as
NULL to avoid any drawing actually being done.

This call moves the story’s current point to be the furthest point within the
story that was successfully placed.

Typically a caller would consult the ’more’ value returned from the
fz place story call at this point. If non-zero (more content remains to be
placed), the caller would return to call fz place story again.

Eventually, when all the story has been placed and drawn, they simply continue
to the next stage.

##### 16.8 Resetting the story

Some callers may wish to do a complete ’dry-run’ of the placement/drawing
process, perhaps using a NULL device to swallow the output. If so, then at this
point (or indeed at any point during the placement/drawing process), they can
reset the current point to the start of the document by simply calling:

/*
Reset the position within the story at which the next layout call
will continue to the start of the story.
*/
void fz_reset_story(fz_context *ctx, fz_story *story);

Once this is called the placement/drawing process can be restarted anew.

##### 16.9 Dropping the story

Once a caller is finished with a story, it should be dropped in the usual way:

/*
Drop the story.
*/
void fz_drop_story(fz_context *ctx, fz_story *story);

---

##### 16.10 Styling stories

The PDF engine in MuPDF supports styling both with inline styles, and with
cascading style sheets. It should be noted that our CSS only supports CSS2
selectors, not the enhanced selectors available in CSS3.

Similarly, our styling engine does not support every style defined in the specification. Historically we have been focussed on supporting styles commonly used
for ebooks, so some of the more esoteric styles remain unimplemented for now.

It is therefore probably worth us saying a few words about what styling we do
recommend for use with stories.

###### 16.10.1 Font selection and sizing

Styles can be used to select from the different fonts built into MuPDF. For
instance:

```html
<span style="font-family: ’sans-serif’">
```

will select whichever sans-serif font MuPDF has been built with (typically a
Nimbus Sans variant).

The question of what fonts are available to you will depend upon how MuPDF
is built; see chapter 34 Font provision within MuPDF for more details.

Any font built in to MuPDF can be selected by name here. Alternatively, fonts
can be loaded using the font-face style. For example:

```
@font-face {
  font-family: myFontName;
  font-style: italic;
  font-weight: bold;
  font-variant: small-caps;
  src: url(path/to/my/font.ttf)
}
```

MuPDF understands bold and bolder weights, (all others are held to be
normal). Similarly it understands italic and oblique styles. The only supported variant is small-caps.

###### 16.10.2 Padding, Margins and Borders

Margins, Padding and Borders are supported, for positive numbers only.

###### 16.10.3 Line Height and Leading

The standard line-height style is supported. This sets the minimum line
height between lines, but HTML layout allows for larger heights to be used if required.

To allow for cases where this automatic expansion is not desirable, MuPDF
provides an extra style, -mupdf-leading. This sets the exact height to be used
for line to line spacing, and therefore matches the concept of leading used within
the PDF specification.

###### 16.10.4 Page breaks

MuPDF supports page-break-before and page-break-after styles on HTML
elements. It recognises many values as specified in the CSS documentation but
these are not all acted upon. auto and avoid currently have no effect. Because
fz place story has no idea what page we are laying out for, the behaviour
of left and right should be considered undefined, currently. The only really
useful options is always which will cause the laid out content to break until the
next rectangle passed to fz place story.

###### 16.10.5 Text colour

MuPDF supports both color and background-color properties, as you’d expect.

###### 16.10.6 Visibility

MuPDF recognises visibility values of visible, hidden and collapse, but
simply treats anything other than visible as hidden.

###### 16.10.7 White space

MuPDF recognises and acts on white-space values of normal, pre, nowrap,
pre-wrap and pre-line.

###### 16.10.8 Text indent

MuPDF recognises the text-indent property and indents the first line of each
paragraph by it. The correct behaviour of negative values should not be relied
on.

###### 16.10.9 Alignment

MuPDF support text-align values of left, right, center and justify.

Similarly it supports vertical-align values of baseline, sub, super, top,
bottom, text-top, and text-bottom. Currently text-top behaves identically
to top and text-bottom behaves identically to bottom.

---

###### 16.10.10 Overflow wrap

MuPDF supports overflow-wrap operation for normal and break-word modes.
Other values are treated as normal.

---

### Chapter 17

## Archives

##### 17.1 Overview

Some document types, such as XPS, ebooks or CBZ, consist of a container that
groups multiple different files together. Other document types, such as HTML,
contain all the basic document information in a single file, but can refer to
externally supplied resources (such as fonts or image data).

MuPDF offers the fz archive type as an abstraction to cope with both these
cases.

An fz archive is a source from which files can be read (either as streams or as
raw data). Currently fz archives are read-only.

##### 17.2 API

###### 17.2.1 Creating an archive

The exact mechanism for creating an archive will vary according to archive type.
See section 17.3 Archive Types for the currently defined archive types and how
to create them.

A typical example would be to open an archive pointer to the current directory:

```
archive = fz_open_directory(ctx, ".");
```

Actions on this archive will permit files within (or reachable below) the current
directory to be accessed.

---

###### 17.2.2 Reference counting

Creating an archive will return a pointer with a single reference taken. Additional references to archives can be taken and released in the usual fashion:

/**
Drop a reference to an archive.
When the last reference is dropped, this closes and releases
any memory or filehandles associated with the archive.
*/
void fz_drop_archive(fz_context *ctx, fz_archive *arch);
/**
Keep a reference to an archive.
*/
fz_archive *
fz_keep_archive(fz_context *ctx, fz_archive *arch);

When the final reference to an archive is released the storage associated with
the archive will be released, and the pointer invalidated.

###### 17.2.3 Checking if an archive entry exists

All archives support checking if a given named entry exists:

/**
Check if entry by given name exists.
If named entry does not exist 0 will be returned, if it does
exist 1 is returned.
name: Entry name to look for, this must be an exact match to
the entry name in the archive.
*/
int fz_has_archive_entry(fz_context *ctx, fz_archive *arch, const char
*name);

###### 17.2.4 Opening an archive entry as a stream

All archives support opening a given named entry as a stream:

/**
Opens an archive entry
name: Entry name to look
the entry name in the
Throws an exception if

as a stream.
for, this
archive.
a matching

must be an exact match to
entry cannot be found.

---

```
*/
fz_stream *fz_open_archive_entry(fz_context *ctx, fz_archive *arch,
    const char *name);
```

###### 17.2.5 Reading an archive entry as a buffer

All archives support reading the contents of a given named entry as a buffer:

/**
Reads all bytes in an archive entry
into a buffer.
name: Entry name to look for, this must be an exact match to
the entry name in the archive.
Throws an exception if a matching entry cannot be found.
*/
fz_buffer *fz_read_archive_entry(fz_context *ctx, fz_archive *arch,
const char *name);

###### 17.2.6 Archive format

In some cases, such as opening a directory for reading, the format of the archive
opened is known by construction. In other cases, such as when opening an
archive file on disk, the format can vary according to data within the archive
itself.

A printable string representing the format of the archive can be retrieved using:

/**
Return a pointer to a string describing the format of the
archive.
The lifetime of the string is unspecified (in current
implementations the string will persist until the archive
is closed, but this is not guaranteed).
*/
const char *fz_archive_format(fz_context *ctx, fz_archive *arch);

This is primarily of use for debugging purposes. In the case of multi archives,
this will report ”multi” rather than the format of any of the subarchives.

###### 17.2.7 Counting archive entries

Some archives, such as .zip and .tar files, allow the number of entries within the
archive to be counted:

/**

---

###### CHAPTER 17. ARCHIVES

Number of entries in archive.
Will always return a value >= 0.
May throw an exception if this type of archive cannot count the
entries (such as a directory).
*/
int fz_count_archive_entries(fz_context *ctx, fz_archive *arch);

Others, such as virtual archives pointing at directories will throw an exception.
This is primarily of use for debugging purposes.

###### 17.2.8 Enumerating archive entries

Some archives, such as .zip and .tar files, allow the entries within the archive to
be be enumerated:

/**
Get listed name of entry position idx.
idx: Must be a value >= 0 < return value from
fz_count_archive_entries. If not in range NULL will be
returned.
May throw an exception if this type of archive cannot list the
entries (such as a directory).
*/
const char *fz_list_archive_entry(fz_context *ctx, fz_archive *arch, int
idx);

Others, such as virtual archives pointing at directories, or multi archives, will
throw an exception. This is primarily of use for debugging purposes.

##### 17.3 Archive Types

###### 17.3.1 Overview

A variety of different archive implementations exist within MuPDF, and callers
can even implement their own.

Some archive types are ’virtual’, in that they represent a collection of files where
the collection, at least, and sometimes the files themselves, are not represented
in permanent storage. These types can only be created using type specific APIs
documented below.

Other archive types are based upon a traditional archive file, and the content
type can be detected automatically. These can be opened by using the generic
functions:

---

/**
Open a zip or tar archive
Open a file and identify its archive type based on the archive
signature contained inside.
filename: a path to a file as it would be given to open(2).
*/
fz_archive *fz_open_archive(fz_context *ctx, const char *filename);
/**
Open zip or tar archive stream.
Open an archive using a seekable stream object rather than
opening a file or directory on disk.
*/
fz_archive *fz_open_archive_with_stream(fz_context *ctx, fz_stream
*file);

Currently, only zip and tar archives are supported, but this may be extended in
future.

###### 17.3.2 Zip archives

As well as being accessible using the generic functions above, zip archives can
be detected and opened using zip-specific API functions.

/**
Detect if stream object
Assumes that the stream
*/
int fz_is_zip_archive(fz_context
/**
Open a zip archive file.
An exception is throw if
indicated by the presence
filename: a path to a zip
open(2).
*/
fz_archive *fz_open_zip_archive(fz_context
/**
Open a zip archive stream.
Open an archive using a

is a zip archive.
object is seekable.
*ctx, fz_stream *file);
the file is not a zip archive as
of a zip signature.
archive file as it would be given to
*ctx, const char *path);
seekable stream object rather than

---

###### CHAPTER 17. ARCHIVES

opening a file or directory on disk.
An exception is throw if the stream is not a zip archive as
indicated by the presence of a zip signature.
*/
fz_archive *fz_open_zip_archive_with_stream(fz_context *ctx, fz_stream
*file);

###### Zip writer

While, as stated, archive support is currently read-only, we do have an API to
allow zip files to be created.

This is achieved by a fz zip writer:

/**
fz_zip_writer offers methods for creating and writing zip files.
It can be seen as the reverse of the fz_archive zip
implementation.
*/
typedef struct fz_zip_writer fz_zip_writer;
/**
Create a new zip writer that writes to a given file.
Open an archive using a seekable stream object rather than
opening a file or directory on disk.
*/
fz_zip_writer *fz_new_zip_writer(fz_context *ctx, const char *filename);
/**
Create a new zip writer that writes to a given output stream.
Ownership of out passes in immediately upon calling this function.
The caller should never drop the fz_output, even if this function
throws
an exception.
*/
fz_zip_writer *fz_new_zip_writer_with_output(fz_context *ctx, fz_output
*out);

Once a fz zip writer has been created, individual entries can then be output:

/**
Given a buffer of data, (optionally) compress it, and add it to
the zip file with the given name.
*/
void fz_write_zip_entry(fz_context *ctx, fz_zip_writer *zip, const char

---

```
*name, fz_buffer *buf, int compress);
```

When all the entries have been written, the zip file should be closed:

/**
Close the zip file for writing.

This flushes any pending data to the file. This can throw
exceptions.
*/
void fz_close_zip_writer(fz_context *ctx, fz_zip_writer *zip);

And finally, the reference to the writer should be dropped:

/**
Drop the reference to the zipfile.
In common with other ’drop’ methods, this will never throw an
exception.
*/
void fz_drop_zip_writer(fz_context *ctx, fz_zip_writer *zip);

The zip writer can be dropped at any point during usage to cleanly free up
the resources, but unless it has been properly closed first the data within the
written zipfile may be truncated.

As can be seen from the API, the zip file writer is independent to that of archives.
Once a zip file has been fully written, it can then be opened and read using the
archive mechanism, but neither the writer not the archive mechanisms can be
used to modify an existing zipfile.

Should such functionality be desired, the best we can offer is to create a writer
to a new zip file, open an archive view on an existing zip file, and then to copy
entries across, whereupon new entries can be added.

###### 17.3.3 Tar archives

As well as being accessible using the generic functions above, tar archives can
be detected and opened using tar-specific API functions.

/**
Detect if stream object
Assumes that the stream
*/
int fz_is_tar_archive(fz_context
/**
Open a tar archive file.

is a tar achieve.
object is seekable.
*ctx, fz_stream *file);

---

An exception is throw if the file is not a tar archive as
indicated by the presence of a tar signature.
filename: a path to a tar archive file as it would be given to
open(2).
*/
fz_archive *fz_open_tar_archive(fz_context *ctx, const char *filename);
/**
Open a tar archive stream.
Open an archive using a seekable stream object rather than
opening a file or directory on disk.
An exception is throw if the stream is not a tar archive as
indicated by the presence of a tar signature.
*/
fz_archive *fz_open_tar_archive_with_stream(fz_context *ctx, fz_stream
*file);

###### 17.3.4 ‘Virtual’ directory archives

In some cases, it can be useful to make whole directories on the local filing
system appear as ‘virtual’ archives.

/**
Open a directory as if it was an archive.
A special case where a directory is opened as if it was an
archive.
Note that for directories it is not possible to retrieve the
number of entries or list the entries. It is however possible
to check if the archive has a particular entry.
path: a path to a directory as it would be given to opendir(3).
*/
fz_archive *fz_open_directory(fz_context *ctx, const char *path);

Care should be taken by callers of this function to consider the security implications of allowing read-only access to the local filing system. In many cases
this will not be a problem, but in others (perhaps where a MuPDF-based app
might run user submitted scripts on a server), there are potential data-leakage
implications.

To mitigate against such issues, all ‘paths’ passed to fz archive functions are

---

‘cleaned’ to avoid such constructs as ‘.’, ‘..’, and absolute paths (paths beginning
with ‘/’).

###### 17.3.5 ‘Virtual’ tree archives

On occasion, it can be useful to construct a virtual archive of entries that exist
in memory. One such example of this would be to make image or font resources
available for an Story (see chapter 16 Stories).

For this, we provide the tree archive, so called because it is built upon the
fz tree structure.

A tree archive can be created using:

/**
Create an archive that holds named buffers.
tree can either be a preformed tree with fz_buffers as values,
or it can be NULL for an empty tree.
*/
fz_archive *fz_new_tree_archive(fz_context *ctx, fz_tree *tree);

The tree can either be a pointer to an existing fz tree where the values for
each node within the tree are fz buffer references, or it can be NULL to create
an initially empty archive.

Whichever option is taken, new entries can be added to the archive by either
passing in fz buffer pointers:

/**
Add a named buffer to an existing tree
The tree will take a new reference to
is not transferred.
*/
void fz_tree_archive_add_buffer(fz_context
char *name, fz_buffer *buf);

archive.
the buffer. Ownership
*ctx, fz_archive *arch, const

or by passing blocks of data in directly:

/**
Add a named block of data to an existing
The data will be copied into a buffer,
may free it as soon as this returns.
*/
void fz_tree_archive_add_data(fz_context
char *name, const void *data, size_t

tree archive.
and so the caller
*ctx, fz_archive *arch, const
size);

---

Using fz buffers is more desirable to passing in raw data, as this avoids the
need to make a new copy the data as fz buffers have a better defined lifespan.

###### 17.3.6 Multi archives

The final type of archive, is that of a multi archive. This allows multiple existing
archives to be joined together to appear as one.

As an example of why this might be useful, consider using stories (see chapter 16
Stories) to create multiple documents - perhaps daily reports of some kind. Each
document might want to share the same fonts, but might have different image
data associated with it.

Whenever the program runs, we’d create the image(s) for the report in memory,
where the font data (constant between runs) might be held on disc as a zip file.
We can use a tree archive (see subsection 17.3.5 ‘Virtual’ tree archives) to hold
the images, but we need some way to join both the contents of the tree archive
and the zip file.

This can be achieved using a multi-archive.

/**
Create a new multi archive (initially empty).
*/
fz_archive *fz_new_multi_archive(fz_context *ctx);

This call creates
archives into it:

an initially empty archive. We can then ‘mount’ existing

/**
Add an archive to the set of archives handled by a multi
archive.
If path is NULL, then the archive contents will appear at the
top level, otherwise, the archives contents will appear prefixed
by path.
*/
void fz_mount_multi_archive(fz_context *ctx, fz_archive *arch_,
fz_archive *sub, const char *path);

In our example above, we might first mount the zip file containing the font data,
and then make another call to mount the tree archive containing the image data.

When called with non-NULL paths, this is very similar to the idea of mounting
filing systems on unix. For instance, mounting the zip file at ‘resources’, would
mean that every entry of the zip file (e.g. ‘Courier’, ‘Helvetica/Bold’ etc) would
appear to users of the multi archive prefixed by ‘resources’ (e.g. ‘resources/-
Courier’, ‘resources/Helvetica/Bold’ etc).

---

When called with a NULL path, the contents of the mounted archive will appear
without a prefix.

If two archives contain entries with the same filename (including any prefix)
then the later entry will be the one found in the multi-archive. That is to say,
entries in later archives override conflicting entries in earlier ones.

---

### Chapter 18

# Progressive Mode

##### 18.1 Overview

When used in the normal way, MuPDF requires the entirety of a file to be
present before it can be opened. For some applications, this can be a significant
restriction - for instance, when downloading a PDF file over a slow internet link,
being able to view just the first page or two may be enough to know whether it
is the correct file or not.

Normal PDF files require the end of the file to be present before file reading can
begin, as this is where the ‘trailer’ lives (effectively the index for the entire file).
In an effort to allow early display of the first page, Adobe (the originators of the
PDF format) introduced the concept of a ‘linearized’ PDF file. This is a PDF
file that, while constructed in accordance with the original specification, also
has some extra information contained within the file to allow fast access to the
first page. This information is known as the ‘hint stream’. In addition, extra
constraints are placed upon the ordering of data within the file in an effort to
ensure that the first page will download quickly.

Unfortunately, Linearized PDF files are far from a panacea. The specification
is overly-complex, unclear and consequently poorly supported in both readers
and writers of the format. Even when implemented correctly, it is of limited use
for pages other than the first one.

MuPDF therefore attempts to solve the problem using a combination of mechanisms, known together as “progressive mode”. When run in this mode, MuPDF
can not only take advantage of the linearization information (if present) in a
file, but is also capable of directing the actual download mechanism used by a
file. By controlling the order in which sections of a file are fetched, any page
required can be viewed before the whole fetch is complete.

For optimum performance a file should be both linearized and be available over a byte-range supporting link, but benefits can still be had with either one of
these alone.

Coupled with the ability to render pages ignoring (and detecting) errors, this
means that ‘rough renderings’ of pages can be given even before all the content
(such as images and fonts) for a page have been downloaded.

##### 18.2 Implementation

MuPDF has made various extensions to its mechanisms for handling progressive
loading. They rely on some special properties built into a type of fz stream
known as a ‘progressive’ stream.

###### 18.2.1 Progressive Streams

At its lowest level MuPDF reads file data from a fz stream, using the fz open document with stream call. The alternative entrypoint
fz open document is implemented by calling this.

The PDF interpreter uses the fz lookup metadata call to check for its stream
being progressive or not. Any non-progressive stream will be read as normal,
with the system assuming that the entire file is present immediately.

If it is found to be progressive, another fz lookup metadata call is made to
find out what the length of the stream will be once the entire file is fetched. An
HTTP fetcher can know this by consulting the Content-Length header before
any data has been fetched.

With this information MuPDF can decide whether a file is linearized or not.
(Technically, knowing the length enables us to check with the length value given
in a linearized object - if these differ, the assumption is that an incremental save
has taken place, thus the file is no longer linearized.)

Other than supporting the required metadata responses, the key thing that
marks a stream as being progressive, is that it will not block when attempting
to read data it does not have. Instead, it will throw a FZ ERROR TRYLATER error.
This particular error code will be interpreted by the caller as an indication that
it should retry the parsing of the current objects at a later time.

When a MuPDF call is made on a progressive stream, such as
fz open document with stream, or fz load page, the caller should be prepared to handle a FZ ERROR TRYLATER error as meaning that more data is required before it can continue. No indication is directly given as to exactly how
much more data is required, but as the caller will be implementing the progressive fz stream that it has passed into MuPDF to start with, it can reasonably
be expected to figure out an estimate for itself.

With these mechanisms in place, a caller can repeatedly try to render each page
in turn until it gets a successful result.

---

###### 18.2.2 Rough renderings

Once a page has been loaded, if its contents are to be ‘run’ as normal (using e.g.
fz run page) any error (such as failing to read a font, or an image, or even a
content stream belonging to the page) will result in a rendering that aborts with
a FZ ERROR TRYLATER error. The caller can catch this and display a placeholder
instead.

If each pages data was entirely self-contained and sent in sequence this would
perhaps be acceptable, with each page appearing one after the other. Unfortunately, the linearization procedure as laid down by Adobe does NOT do this:
objects shared between multiple pages (other than the first) are not sent with
the pages themselves, but rather AFTER all the pages have been sent.

This means that a document that has a title page, then contents that share a
font used on pages 2 onwards, will not be able to correctly display page 2 until
after the font has arrived in the file, which will not be until all the page data
has been sent.

To mitigate against this, MuPDF provides a way whereby callers can indicate
that they are prepared to accept an ‘incomplete’ rendering of the file (perhaps
with missing images, or with substitute fonts).

Callers prepared to tolerate such renderings should set the ‘incomplete ok’ flag
in the cookie, then call fz run page etc as normal. If a FZ ERROR TRYLATER error
is thrown at any point during the page rendering, the error will be swallowed,
the ‘incomplete’ field in the cookie will become non-zero and rendering will
continue. When control returns to the caller the caller can check the value of the
‘incomplete’ field and know that the rendering it received is not authoritative.

###### 18.2.3 Directed downloads

If the caller has control over the fetch of the file (be it http or some other
protocol), then it is possible to use byte range requests to fetch the document
‘out of order’. This enables non-linearized files to be progressively displayed
as they download, and fetches complete renderings of pages earlier than would
otherwise be the case. This process requires no changes within MuPDF itself,
but rather in the way the progressive stream learns from the attempts MuPDF
makes to fetch data.

Consider for example, an attempt to fetch a hypothetical file from a server.

❼ The initial http request for the document is sent with a “Range:” header
to pull down the first (say) 4k of the file.

❼ As soon as we get the header in from this initial request, we can respond
to meta stream operations to give the length, and whether byte requests
are accepted.

---

– If the header indicates that byte ranges are acceptable the stream
proceeds to go into a loop fetching chunks of the file at a time (not
necessarily in-order). Otherwise the server will ignore the Range:
header, and just serve the whole file.

– If the header indicates a content-length, the stream returns that.

❼ MuPDF can then decide how to proceed based upon these flags and
whether the file is linearized or not. (If the file contains a linearized
object, and the content length matches, then the file is considered to be
linear, otherwise it is not).

If the file is linear:

– We proceed to read objects out of the file as it downloads. This will
provide us the first page and all its resources. It will also enable us
to read the hint streams (if present).

– Once we have read the hint streams, we unpack (and sanity check)
them to give us a map of where in the file each object is predicted
to live, and which objects are required for each page. If any of these
values are out of range, we treat the file as if there were no hint
streams.

– If we have hints, any attempt to load a subsequent page will cause
MuPDF to attempt to read exactly the objects required. This will
cause a sequence of seeks in the fz stream followed by reads. If
the stream does not have the data to satisfy that request yet, the
stream code should remember the location that was fetched (and
fetch that block in the background so that future retries will succeed)
and should raise a FZ ERROR TRYLATER error.

[Typically therefore when we jump to a page in a linear file on a byte
request capable link, we will quickly see a rough rendering, which
will improve fairly fast as images and fonts arrive.]

– Regardless of whether we have hints or byte requests, on every
fz load page call MuPDF will attempt to process more of the stream
(that is assumed to be being downloaded in the background). As linearized files are guaranteed to have pages in order, pages will gradually become available. In the absence of byte requests and hints
however, we have no way of getting resources early, so the renderings
for these pages will remain incomplete until much more of the file
has arrived.

[Typically therefore when we jump to a page in a linear file on a non
byte request capable link, we will see a rough rendering for that page
as soon as data arrives for it (which will typically take much longer
than would be the case with byte range capable downloads), and that will improve much more slowly as images and fonts may not appear
until almost the whole file has arrived.]

– When the whole file has arrived, then we will attempt to read the
outlines for the file.

For a non-linearized PDF on a byte request capable stream:

– MuPDF will immediately seek to the end of the file to attempt to
read the trailer. This will fail with a FZ ERROR TRYLATER due to the
data not being here yet, but the stream code should remember that
this data is required and it should be prioritized in the background
fetch process.

– Repeated attempts to open the stream should eventually succeed
therefore. As MuPDF jumps through the file trying to read first the
xrefs, then the page tree objects, then the page contents themselves
etc, the background fetching process will be driven by the attempts
to read the file in the foreground.

[Typically therefore the opening of a non-linearized file will be slower than
a linearized one, as the xrefs/page trees for a non-linear file can be 20%+
of the file data. Once past this initial point however, pages and data can
be pulled from the file almost as fast as with a linearized file.]

For a non-linearized PDF on a non-byte request capable stream:

– MuPDF will immediately seek to the end of the file to attempt to
read the trailer. This will fail with a FZ ERROR TRYLATER due to the
data not being here yet. Subsequent retries will continue to fail until
the whole file has arrived, whereupon the whole file will be instantly
available.

[This is the worst case situation - nothing at all can be displayed until the
entire file has downloaded.]

###### 18.2.4 Example implementation

An example implementation of a fetcher process can be found in curl-stream.c.
This implements a fz stream using the popular ‘curl’ http fetching library.

The structure of this process broadly behaves as follows:

❼ We consider the file as an (initially empty) buffer which we are filling
by making requests. In order to ensure that we make maximum use of
our download link, we ensure that whenever one request finishes, we immediately launch another. Further, to avoid the overheads for the request/response headers being too large, we may want to divide the file
into ‘chunks’, perhaps 4 or 32k in size.

---

❼ We have a receiver thread that sits there in a loop requesting chunks to fill
this buffer. In the absence of any other impetus the receiver should request
the next chunk of data from the file that it does not yet have, following the
last fill point. Initially we start the fill point at the beginning of the file,
but this will move around based on the requests made of the progressive
stream.

❼ Whenever MuPDF attempts to read from the stream, we check to see if
we have data for this area of the file already. If we do, we can return it. If
not, we remember this as the next ‘fill point’ for our receiver process and
throw a FZ ERROR TRYLATER error.

❼ The caller process is responsible for implementing the fetcher, hence it can
know when more data has arrived. This can trigger retries of renderings
intelligently, thus avoiding retrying renders when the incoming data is
stalled.

---

### Chapter 19

## Fonts

##### 19.1 Overview

Fonts are represented in MuPDF by the abstract fz font type. This reference
counted structure, encapsulates the basic information about a font, specifically:

Glyph list Each font consists of a list of glyphs.

Glyph data How to draw each glyph. In traditional fonts this information is
known as the ‘Outline data’ (or ‘Outlines’), but some font types (such as
Type 3 fonts from PDF) can encapsulate other data, such as images and
colors too.

Unicode map Most (but not all) fonts contain information that enables glyphs
to be mapped to/from the Unicode code points they represent. Without
such information, it can be impossible to meaningfully extract text information from a document (such as for cut and paste).

Font BBox All fonts include information for a bounding box that covers all the
glyphs within a font. Sadly this can frequently be inaccurate or incorrect,
so should be treated with distrust.

Glyph advances All fonts contain simple Glyph advance information - how far
to move the text cursor after having drawn a given glyph. This information
ensures that successive characters are properly spaced w.r.t. each other.

Kerning data Most fonts contain simple kerning data; this allows for the glyph
advance between any 2 glyphs to be adjusted based upon particular glyph
values. The classic example of kerning is noting that the spacing between
A and the left hand edge of its following letter is typically different between
AV and AN.

Shape data Some fonts allow for the automatic ‘shaping’ of glyph sequences.

---

The trivial example of this in western fonts is that the letters ‘f’ and ‘i’ can
be combined into a single ligature glyph ‘fi’. For many non Latin scripts
(especially Indic and south east Asian scripts), this procedure happens to a
far greater extent. This can be as simple as the incorporation of diacritical
marks, or as complex as the complete rearrangement or replacement of
glyph sequences to give different appearances on the final rendered page.
This process is know as ‘font shaping’ and the data required to perform
this is font specific, and is optionally encapsulated within fonts themselves.

The fz font does not include information about the particular size that a font
is used at on the page, nor the basic colour used to render a font. It is therefore
typical to see fz fonts passed around the system paired with both a size (and/or
transformation matrix), a colorspace, and color definition.

MuPDF uses Freetype to handle most of its font rendering. For Type 3 PDF
fonts, it renders them itself. Font shaping is done using the HarfBuzz library.

##### 19.2 Inbuilt Fonts

The exact set of fonts built in to any version of MuPDF is configurable (See
chapter 20 Build configuration).

For PDF, we build in a basic set of fonts licensed from URW. Originally the PDF
specification suggested that 14 standard fonts should be available on all readers,
and that any other fonts should be embedded within files. This recommendation
has since been updated to suggest that all fonts (or at least the required subset
thereof) are embedded in all files. Nonetheless it is still common to find many
PDF files that ask for fonts that are not embedded.

In order to cope with the widest range of scripts possible, MuPDF is supplied
with (and can optionally include) a selection of the ‘Noto’ fonts from Google.

If this would take too much space on your target system, an alternative is to
use the supplied DroidSansFallback font (also from Google) which is a good
trade-off between size and coverage.

MuPDF does not, by default, make use of fonts present on the underlying system (for instance, on Windows, MuPDF will not look for fonts in
C:/Windows/). Should you wish to implement this kind of ‘system font’
loading, however, MuPDF does provide hooks for this to be done. The
fz install load system font funcs call takes a set of function pointers that
can be used for this purpose.

##### 19.3 Implementation

The implementation details of fz fonts are still in flux, so it would be inappropriate to document them in any more detail at the moment.

---

### Chapter 20

# Build configuration

##### 20.1 Overview

By default, MuPDF builds almost the most capable version of itself that it can.
This can result in larger library sizes than are actually required for any given
application. So
…[truncated]