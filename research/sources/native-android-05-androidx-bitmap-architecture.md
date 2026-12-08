Source: https://github.com/androidx/androidx/blob/androidx-main/pdf/pdf-viewer/src/main/kotlin/androidx/pdf/view/BitmapFetcher.kt
Title: androidx/pdf/pdf-viewer/src/main/kotlin/androidx/pdf/view/BitmapFetcher.kt at androidx-main · androidx/androidx · GitHub
Fetched: 2026-12-08T15:58:02.033Z

[Skip to content](https://github.com/androidx/androidx/blob/androidx-main/pdf/pdf-viewer/src/main/kotlin/androidx/pdf/view/BitmapFetcher.kt#start-of-content)

You signed in with another tab or window. [Reload](https://github.com/androidx/androidx/blob/androidx-main/pdf/pdf-viewer/src/main/kotlin/androidx/pdf/view/BitmapFetcher.kt) to refresh your session.You signed out in another tab or window. [Reload](https://github.com/androidx/androidx/blob/androidx-main/pdf/pdf-viewer/src/main/kotlin/androidx/pdf/view/BitmapFetcher.kt) to refresh your session.You switched accounts on another tab or window. [Reload](https://github.com/androidx/androidx/blob/androidx-main/pdf/pdf-viewer/src/main/kotlin/androidx/pdf/view/BitmapFetcher.kt) to refresh your session.Dismiss alert

{{ message }}

## Collapse file tree

## Files

androidx-main

Search this repository(forward slash)` forward slash/`

/

# BitmapFetcher.kt

Copy path

Blame

More file actions

Blame

More file actions

## Latest commit

[![liutikas](https://avatars.githubusercontent.com/u/1418185?v=4&size=40)](https://github.com/liutikas)[liutikas](https://github.com/androidx/androidx/commits?author=liutikas)

[Format all code with ktfmt 0.64](https://github.com/androidx/androidx/commit/7ac433e44e797de53af85226797862687f37735f)

Open commit details

3 months agoSep 2, 2026

[7ac433e](https://github.com/androidx/androidx/commit/7ac433e44e797de53af85226797862687f37735f) · 3 months agoSep 2, 2026

## History

[History](https://github.com/androidx/androidx/commits/androidx-main/pdf/pdf-viewer/src/main/kotlin/androidx/pdf/view/BitmapFetcher.kt)

Open commit details

[View commit history for this file.](https://github.com/androidx/androidx/commits/androidx-main/pdf/pdf-viewer/src/main/kotlin/androidx/pdf/view/BitmapFetcher.kt) History

571 lines (516 loc) · 22.7 KB

/

# BitmapFetcher.kt

Copy path

Top

## File metadata and controls

- Code

- Blame


571 lines (516 loc) · 22.7 KB

[Raw](https://github.com/androidx/androidx/raw/refs/heads/androidx-main/pdf/pdf-viewer/src/main/kotlin/androidx/pdf/view/BitmapFetcher.kt)

Copy raw file

Download raw file

You must be signed in to make or propose changes

More edit options

Open symbols panel

Edit and raw actions

1

2

3

4

5

6

7

8

9

10

11

12

13

14

15

16

17

18

19

20

21

22

23

24

25

26

27

28

29

30

31

32

33

34

35

36

37

38

39

40

41

42

43

44

45

46

47

48

49

50

51

52

53

54

55

56

57

58

59

60

61

62

63

64

65

66

67

68

69

70

71

72

73

74

75

76

77

78

79

80

81

82

83

84

85

86

87

88

89

90

91

92

93

94

95

96

97

98

99

100

101

102

103

104

105

106

107

108

109

110

111

112

113

114

115

116

117

118

119

120

121

122

123

124

125

126

127

128

129

130

131

132

133

134

135

136

137

138

139

140

141

142

143

144

145

146

147

148

149

150

151

152

153

154

155

156

157

158

159

160

161

162

163

164

165

166

167

168

169

170

171

172

173

174

175

176

177

178

179

180

181

182

183

184

185

186

187

188

189

190

191

192

193

194

195

196

197

198

199

200

201

202

203

204

205

206

207

208

209

210

211

212

213

214

215

216

217

218

219

220

221

222

223

224

225

226

227

228

229

230

231

232

233

234

235

236

237

238

239

240

241

242

243

244

245

246

247

248

249

250

251

252

253

254

255

256

257

258

259

260

261

262

263

264

265

266

267

268

269

270

271

272

273

274

275

276

277

278

279

280

281

282

283

284

285

286

287

288

289

290

291

292

293

294

295

296

297

298

299

300

301

302

303

304

305

306

307

308

309

310

311

312

313

314

315

316

317

318

319

320

321

322

323

324

325

326

327

328

329

330

331

332

333

334

335

336

337

338

339

340

341

342

343

344

345

346

347

348

349

350

351

352

353

354

355

356

357

358

359

360

361

362

363

364

365

366

367

368

369

370

371

372

373

374

375

376

377

378

379

380

381

382

383

384

385

386

387

388

389

390

391

392

393

394

395

396

397

398

399

400

401

402

403

404

405

406

407

408

409

410

411

412

413

414

415

416

417

418

419

420

421

422

423

424

425

426

427

428

429

430

431

432

433

434

435

436

437

438

439

440

441

442

443

444

445

446

447

448

449

450

451

452

453

454

455

456

457

458

459

460

461

462

463

464

465

466

467

468

469

470

471

472

473

474

475

476

477

478

479

480

481

482

483

484

485

486

487

488

489

490

491

492

493

494

495

496

497

498

499

500

501

502

503

504

505

506

507

508

509

510

511

512

513

514

515

516

517

518

519

520

521

522

523

524

525

526

527

528

529

530

531

532

533

534

535

536

537

538

539

540

541

542

543

544

545

546

547

548

549

550

551

552

553

554

555

556

557

558

559

560

561

562

563

564

565

566

567

568

569

570

571

/\*

\\* Copyright 2024 The Android Open Source Project

\*

\\* Licensed under the Apache License, Version 2.0 (the "License");

\\* you may not use this file except in compliance with the License.

\\* You may obtain a copy of the License at

\*

\\* http://www.apache.org/licenses/LICENSE-2.0

\*

\\* Unless required by applicable law or agreed to in writing, software

\\* distributed under the License is distributed on an "AS IS" BASIS,

\\* WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.

\\* See the License for the specific language governing permissions and

\\* limitations under the License.

\*/

packageandroidx.pdf.view

importandroid.annotation.SuppressLint

importandroid.graphics.Bitmap

importandroid.graphics.Point

importandroid.graphics.PointF

importandroid.graphics.RectF

importandroid.os.RemoteException

importandroid.util.Size

importandroidx.annotation.AnyThread

importandroidx.annotation.GuardedBy

importandroidx.annotation.MainThread

importandroidx.annotation.VisibleForTesting

importandroidx.core.graphics.toRect

importandroidx.pdf.PdfDocument

importandroidx.pdf.exceptions.RequestFailedException

importandroidx.pdf.exceptions.RequestMetadata

importandroidx.pdf.util.ExceptionUtils.isHandledRemoteException

importandroidx.pdf.util.PAGE\_BITMAP\_REQUEST\_NAME

importandroidx.pdf.util.PAGE\_BITMAP\_TILE\_REQUEST\_NAME

importandroidx.pdf.util.RectUtils

importkotlin.math.roundToInt

importkotlinx.coroutines.CoroutineScope

importkotlinx.coroutines.Job

importkotlinx.coroutines.ensureActive

importkotlinx.coroutines.flow.MutableSharedFlow

importkotlinx.coroutines.launch

/\*\*

\\* Manages the loading of \[Bitmap\]s for a single PDF page

\*

\\* Bitmaps can be obtained from the \[pageBitmaps\] property, which will be either a \[FullPageBitmap\]

\\* or a \[TileBoard\] depending on \[maxBitmapSizePx\] and the current zoom level as provided to

\\* \[maybeFetchNewBitmaps\].

\*

\\* \[maybeFetchNewBitmaps\] dictates the nature of bitmaps that will be fetched. If it's never called,

\\* no bitmaps will be fetched. \[pageBitmaps\] is eventually consistent with respect to the most

\\* recent zoom level and view area provided to \[maybeFetchNewBitmaps\], so take into account the

\\* \[PageContents.bitmapScale\] when using the bitmaps.

\*

\\* This fetcher retains memory-intensive resources, and it should be \[close\]d when it's no longer

\\* needed (e.g. the PDF page it pertains to is not visible). \[discardAndCancelTileBitmaps\] can be

\\* used to release especially heavy weight resources (i.e. high-res bitmaps) while keeping others

\\* open (e.g. if the PDF page it pertains to is nearly visible).

\*/

@MainThread

internalclassBitmapFetcher(

privatevalpageNum:Int,

privatevalpageSize:Point,

pdfDocument:PdfDocument,

privatevalbackgroundScope:CoroutineScope,

/\*\*

\\* The maximum size of a single bitmap in pixels. If the pageSize \* current zoom exceeds this

\\* threshold, we will start to use tiled rendering.

\*/

privatevalmaxBitmapSizePx:Point,

privatevalonBitmapReady: (Int) ->Unit,

/\*\\* Error flow for propagating error occurred while processing to \[PdfView\]. \*/

privatevalerrorFlow:MutableSharedFlow<Throwable>,

) : AutoCloseable {

/\*\*

\\* The maximum size of a full page bitmap that is used as the background for a tiled rendering.

\\* We draw a low-res bitmap behind tiles to avoid blank spaces in the page as high res tiles are

\\* being loaded.

\*/

privateval maxTileBackgroundSizePx =Point(maxBitmapSizePx.x /2, maxBitmapSizePx.y /2)

privateval pageBitmapsLock =Any()

/\*\\* The bitmaps to draw for this page, as \[PageContents\] \*/

@get:AnyThread

@set:AnyThread

@GuardedBy("pageBitmapsLock")

var pageBitmaps:PageContents?=null

set(value) = synchronized(pageBitmapsLock) { field = value }

get() = synchronized(pageBitmapsLock) { field }

/\*\\* The \[PdfDocument.BitmapSource\] from which to obtain \[Bitmap\]s \*/

privateval bitmapSource:PdfDocument.BitmapSource= pdfDocument.getPageBitmapSource(pageNum)

/\*\\* The scale, i.e. zoom level for which we're actively fetching \[Bitmap\]s \*/

@VisibleForTesting var currentFetchingScale:Float?=null

/\*\\* The \[BitmapRequestHandle\] for any ongoing fetch \*/

@VisibleForTesting var fetchingWorkHandle:BitmapRequestHandle?=null

/\*\*

\\* Update the view area and scale for which we should be fetching bitmaps

\*

\\* @param scale the current scale

\\* @param viewArea represents the portion of the page that's invalidated when

\\* hasFormStateChanged is true, otherwise it represents the portion of the page that's

\\* visible, in content coordinates

\\* @param hasFormStateChanged denotes whether the form state has changed.

\*/

funmaybeFetchNewBitmaps(scale:Float, viewArea:RectF, hasFormStateChanged:Boolean = false) {

val scaledViewArea = scaleViewArea(scale, viewArea)

if (shouldFetchNewContents(scale) \|\| (hasFormStateChanged &&!needsTiling(scale))) {

// Scale has changed, fetch entirely new PageContents

fetchNewContents(scale, scaledViewArea)

} elseif (hasFormStateChanged) {

invalidateTiles(scale, scaledViewArea)

} else {

// View area has changed, fetch new tiles and discard obsolete ones IFF we're tiling

maybeUpdateTiling(scale, scaledViewArea)

}

}

/\*\\* Discard all high-res bitmaps in the current tiling and stop fetching new ones \*/

fundiscardAndCancelTileBitmaps() {

(pageBitmaps as?TileBoard)?.let { for (tile in it.tiles) tile.bitmap =null }

fetchingWorkHandle?.cancel()

}

privatefunmaybeUpdateTiling(scale:Float, scaledViewArea:RectF) {

// Exit early if we're not tiling

val currentTileBoard = pageBitmaps as?TileBoard?:return

val currentTilingWork = fetchingWorkHandle as?TileBoardRequestHandle

val tileRequests = mutableMapOf<Int, SingleBitmapRequestHandle>()

var tileJob:Job?=null

for (tile in currentTileBoard.tiles) {

val ongoingRequest = currentTilingWork?.tileRequestHandles?.get(tile.index)

if (

tile.rectPx.intersects(

scaledViewArea.left,

scaledViewArea.top,

scaledViewArea.right,

scaledViewArea.bottom,

)

) {

// Tile is visible, make sure we have, or have requested, a Bitmap for it

if (ongoingRequest?.isActive ==true) {

// Continue tracking the active request for this tile

tileRequests\[tile.index\] = ongoingRequest

} elseif (tile.bitmap ==null) {

// Make a new request for this tile

tileJob = fetchBitmap(tile, scale, tileJob)

tileRequests\[tile.index\] =SingleBitmapRequestHandle(tileJob)

}

} else {

// Tile is no longer visible, cancel any active request and clean up the Bitmap

ongoingRequest?.cancel()

tile.bitmap =null

}

}

if (tileRequests.isNotEmpty()) {

fetchingWorkHandle =

TileBoardRequestHandle(tileRequests, currentTilingWork?.backgroundRequestHandle)

currentFetchingScale = scale

}

}

privatefuninvalidateTiles(scale:Float, invalidatedArea:RectF) {

val currentTileBoard = pageBitmaps as?TileBoard?:return

val currentTilingWork = fetchingWorkHandle as?TileBoardRequestHandle

val tileRequests = mutableMapOf<Int, SingleBitmapRequestHandle>()

var tileJob:Job?=null

for (tile in currentTileBoard.tiles) {

val ongoingRequest = currentTilingWork?.tileRequestHandles?.get(tile.index)

if (

tile.rectPx.intersects(

invalidatedArea.left,

invalidatedArea.top,

invalidatedArea.right,

invalidatedArea.bottom,

)

) {

// Tile intersects the scaled area, request the latest bitmap for the tile.

if (ongoingRequest?.isActive ==true) {

// Cancel any ongoing request for this tile

ongoingRequest.cancel()

}

// Make a new request for this tile.

tileJob = fetchBitmap(tile, scale, tileJob)

tileRequests\[tile.index\] =SingleBitmapRequestHandle(tileJob)

}

}

// Reload the background as well.

// Before creating a new request, cancel any ongoing request.

currentTilingWork?.backgroundRequestHandle?.cancel()

val backgroundRequest =

SingleBitmapRequestHandle(

fetchFullPageBitmap(limitBitmapSize(scale, maxTileBackgroundSizePx)) {

currentTileBoard.fullPageBitmap = it

}

)

if (tileRequests.isNotEmpty()) {

fetchingWorkHandle =TileBoardRequestHandle(tileRequests, backgroundRequest)

currentFetchingScale = scale

}

}

/\*\*

\\* Notify this fetcher that the zoom level / scale factor of the UI has changed, and that it

\\* ought to fetch new bitmaps

\*/

privatefunfetchNewContents(scale:Float, scaledViewArea:RectF) {

fetchingWorkHandle?.cancel()

fetchingWorkHandle =

if (needsTiling(scale)) {

fetchTiles(scale, scaledViewArea)

} else {

fetchNewBitmap(scale)

}

currentFetchingScale = scale

}

/\*\*

\\* Returns true if this fetcher should start fetching a net-new \[PageContents\], i.e. if the

\\* scaled has changed since we started or finished fetching the previous set of Bitmaps

\*/

privatefunshouldFetchNewContents(scale:Float): Boolean {

val fetchingAtCurrentScale =

currentFetchingScale == scale && fetchingWorkHandle?.isActive ==true

val fetchedAtCurrentScale = pageBitmaps?.let { it.bitmapScale == scale } ==true

return!fetchedAtCurrentScale &&!fetchingAtCurrentScale

}

/\*\*

\\* Cancel ongoing work and release resources, including \[Bitmap\]s and \[AutoCloseable\]s held by

\\* this fetcher

\*/

overridefunclose() {

currentFetchingScale =null

pageBitmaps =null

fetchingWorkHandle?.cancel()

fetchingWorkHandle =null

bitmapSource.close()

}

/\*\\* Fetch a \[FullPageBitmap\] \*/

privatefunfetchNewBitmap(scale:Float): SingleBitmapRequestHandle {

val job =

fetchFullPageBitmap(limitBitmapSize(scale, maxBitmapSizePx)) {

pageBitmaps =FullPageBitmap(it, scale)

onBitmapReady(pageNum)

}

returnSingleBitmapRequestHandle(job)

}

/\*\\* Fetch a \[TileBoard\] \*/

privatefunfetchTiles(scale:Float, scaledViewArea:RectF): TileBoardRequestHandle {

val pageSizePx =Point((pageSize.x \* scale).roundToInt(), (pageSize.y \* scale).roundToInt())

val tileBoard =TileBoard(tileSizePx, pageSizePx, scale)

// Re-use an existing low-res background if we have one to avoid displaying any blank space

val prevFullPageBitmap =

(pageBitmaps as?TileBoard)?.fullPageBitmap ?: (pageBitmaps as?FullPageBitmap)?.bitmap

tileBoard.fullPageBitmap = prevFullPageBitmap

pageBitmaps = tileBoard

// Always fetch a new low-res one background. If zoom decreased this will save memory. If

// zoom increased this will be a higher res, more suitable background

val backgroundRequest =

SingleBitmapRequestHandle(

fetchFullPageBitmap(limitBitmapSize(scale, maxTileBackgroundSizePx)) {

tileBoard.fullPageBitmap = it

}

)

val tileRequests = mutableMapOf<Int, SingleBitmapRequestHandle>()

// Used to sequence requests so tiles are loaded left-to-right and top-to-bottom

var tileJob:Job?=null

for (tile in tileBoard.tiles) {

val tileRect = tile.rectPx

if (

scaledViewArea.intersects(

tileRect.left,

tileRect.top,

tileRect.right,

tileRect.bottom,

)

) {

tileJob = fetchBitmap(tile, scale, tileJob)

tileRequests\[tile.index\] =SingleBitmapRequestHandle(tileJob)

}

}

returnTileBoardRequestHandle(tileRequests.toMap(), backgroundRequest)

}

/\*\\* Fetch a full page bitmap at \[size\], and return the \[Job\] that's doing the fetching \*/

privatefunfetchFullPageBitmap(size:Size, onReady: (Bitmap) ->Unit): Job {

return backgroundScope.launch {

ensureActive()

try {

val bitmap = bitmapSource.getBitmap(size)

ensureActive()

onReady(bitmap)

} catch (e:RemoteException) {

if (!e.isHandledRemoteException) throw e

val exception =

RequestFailedException(

requestMetadata =

RequestMetadata(

requestName =PAGE\_BITMAP\_REQUEST\_NAME,

pageRange = pageNum..pageNum,

),

throwable = e,

)

errorFlow.emit(exception)

} catch (e:IllegalStateException) {

/\*

This exception is thrown when attempting to render a page that has already

been closed. This can happen in a race condition where the document is

closed while a background render task is in progress. We can safely ignore

this exception because if the document is being closed, the rendered bitmap

is no longer needed.

\*/

}

}

}

/\*\*

\\* Fetch a \[Bitmap\] for this \[TileBoard.Tile\]

\*

\\* @param tile the \[TileBoard.Tile\] to fetch a bitmap for

\\* @param scale the scale factor of the bitmap

\\* @param prevJob the \[Job\] that is fetching a bitmap for the tile left or above \[tile\], i.e. to

\\* guarantee tiles are loaded left-to-right and top-to-bottom

\*/

privatefunfetchBitmap(tile:TileBoard.Tile, scale:Float, prevJob:Job?): Job {

val job = backgroundScope.launch {

prevJob?.join()

ensureActive()

try {

val bitmap =

bitmapSource.getBitmap(

Size(

(pageSize.x \* scale).roundToInt(),

(pageSize.y \* scale).roundToInt(),

),

tile.rectPx.toRect(),

)

ensureActive()

tile.bitmap = bitmap

onBitmapReady(pageNum)

} catch (e:RemoteException) {

if (!e.isHandledRemoteException) throw e

// Service was disconnected or another IPC error occurred.

val exception =

RequestFailedException(

requestMetadata =

RequestMetadata(

requestName =PAGE\_BITMAP\_TILE\_REQUEST\_NAME,

pageRange = pageNum..pageNum,

),

throwable = e,

)

errorFlow.emit(exception)

return@launch

} catch (e:IllegalStateException) {

/\*

This exception is thrown when attempting to render a page that has already

been closed. This can happen in a race condition where the document is

closed while a background render task is in progress. We can safely ignore

this exception because if the document is being closed, the rendered bitmap

is no longer needed.

\*/

}

}

return job

}

/\*\\* True if the \[pageSize\] \* \[scale\] exceeds \[maxBitmapSizePx\] \*/

privatefunneedsTiling(scale:Float): Boolean {

return ((pageSize.x \* scale) >= maxBitmapSizePx.x) \|\|

((pageSize.y \* scale) >= maxBitmapSizePx.y)

}

/\*\*

\\* Returns a size that is as near as possible to \[pageSize\] \* \[requestedScale\] while being

\\* smaller than \[maxSize\] in both dimensions

\*/

privatefunlimitBitmapSize(requestedScale:Float, maxSize:Point): Size {

val finalSize =PointF(pageSize.x \* requestedScale, pageSize.y \* requestedScale)

// Reduce final size by 10% in each dimension until the constraints are satisfied

while (finalSize.x > maxSize.x \|\| finalSize.y > maxSize.y) {

finalSize.x \*=0.9f

finalSize.y \*=0.9f

}

returnSize(finalSize.x.roundToInt(), finalSize.y.roundToInt())

}

@SuppressLint("CheckResult")

privatefunscaleViewArea(scale:Float, viewArea:RectF): RectF {

// Scale the provided viewArea, and clip it to the scaled bounds of the page

// Carefully avoid mutating the provided Rect

val scaledViewArea =RectF(viewArea)

RectUtils.scale(scaledViewArea, scale)

scaledViewArea.intersect(0f, 0f, (pageSize.x \* scale), (pageSize.y \* scale))

return scaledViewArea

}

internalfunisFullyRendered(zoom:Float, viewArea:RectF?): Boolean {

val pageBitmaps =this.pageBitmaps

if (viewArea ==null\|\| viewArea.isEmpty) {

returnfalse

}

returnwhen (pageBitmaps) {

isFullPageBitmap->true

isTileBoard-> {

val scaledViewArea = scaleViewArea(zoom, viewArea)

// Checks if all tiles intersecting the scaledViewArea are loaded.

pageBitmaps.tiles

.filter { tile ->

tile.rectPx.intersects(

scaledViewArea.left,

scaledViewArea.top,

scaledViewArea.right,

scaledViewArea.bottom,

)

}

.all { tile -> tile.bitmap !=null }

}

else->false

}

}

companionobject {

/\*\\* The size of a single tile in pixels, when tiling is used \*/

@VisibleForTesting internalval tileSizePx =Point(800, 800)

}

}

/\*\\* Represents a cancellable handle to a request for one or more \[Bitmap\]s \*/

internalsealedinterfaceBitmapRequestHandle {

/\*\\* True if this request is active \*/

val isActive:Boolean

/\*\\* Cancel this request completely \*/

funcancel()

}

/\*\\* Cancellable \[BitmapRequestHandle\] for a single \[Bitmap\] \*/

internalclassSingleBitmapRequestHandle(privatevaljob:Job) : BitmapRequestHandle {

overrideval isActive:Boolean

get() = job.isActive

overridefuncancel() {

job.cancel()

}

}

/\*\*

\\* Cancellable \[BitmapRequestHandle\] for a full \[TileBoard\], composing multiple

\\* \[SingleBitmapRequestHandle\] for the low-res background and each high-res tile

\*/

internalclassTileBoardRequestHandle(

/\*\\* Map of \[TileBoard.Tile.index\] to a \[BitmapRequestHandle\] to fetch that tile's bitmap \*/

valtileRequestHandles:Map<Int, SingleBitmapRequestHandle>,

/\*\*

\\* \[SingleBitmapRequestHandle\] to fetch a low-res background for this tiling, or null if we

\\* re-used the background from a previous tiling

\*/

valbackgroundRequestHandle:SingleBitmapRequestHandle? = null,

) : BitmapRequestHandle {

overrideval isActive:Boolean

get() =

tileRequestHandles.values.any { it.isActive } \|\|

backgroundRequestHandle?.isActive ==true

overridefuncancel() {

tileRequestHandles.values.forEach { it.cancel() }

backgroundRequestHandle?.cancel()

}

}

/\*\\* Represents the \[Bitmap\] or \[Bitmap\]s used to render this page \*/

internalsealedinterfacePageContents {

val bitmapScale:Float

val needsWhiteBackground:Boolean

}

/\*\\* A singular \[Bitmap\] depicting the full page, when full page rendering is used \*/

internalclassFullPageBitmap(valbitmap:Bitmap, overridevalbitmapScale:Float) : PageContents {

/\*\*

\\* A \[FullPageBitmap\] never requires a white background, as we don't instantiate one without a

\\* \[Bitmap\] covering the whole page

\*/

overrideval needsWhiteBackground:Boolean=false

}

/\*\*

\\* A set of \[Bitmap\]s that depict the full page as a rectangular grid of individual bitmap tiles.

\\* This \[PageContents\] is mutable; it's updated with new Bitmaps as tiles are loaded incrementally

\*/

internalclassTileBoard(

valtileSizePx:Point,

valpageSizePx:Point,

overridevalbitmapScale:Float,

) : PageContents {

/\*\\* The low res background \[Bitmap\] for this \[TileBoard\] \*/

var fullPageBitmap:Bitmap?=null

/\*\\* The number of rows in the current tiling \*/

privateval numRows

get() = (1+ (pageSizePx.y -1) / tileSizePx.y)

/\*\\* The number of columns in the current tiling \*/

privateval numCols

get() = (1+ (pageSizePx.x -1) / tileSizePx.x)

/\*\\* The \[Tile\]s in this board \*/

val tiles =Array(numRows \* numCols) { index ->Tile(index) }

/\*\*

\\* We need to draw a white background behind a \[androidx.pdf.view.TileBoard\] until we have a

\\* background \[Bitmap\] covering the full page

\*/

overrideval needsWhiteBackground:Boolean

get() = fullPageBitmap ==null

/\*\\* An individual \[Tile\] in this \[TileBoard\] \*/

innerclassTile(valindex:Int) {

/\*\\* The x position of this tile in the tile board \*/

privateval rowIdx = index / numCols

/\*\\* The y position of this tile in the tile board \*/

privateval colIdx = index % numCols

/\*\*

\\* The offset of this \[Tile\] from the origin of the page in pixels, used in computations

\\* where an exact pixel size is expected, e.g. fetching bitmaps

\*/

val offsetPx =Point(colIdx \* tileSizePx.x, rowIdx \* tileSizePx.y)

/\*\\* The size of this \[Tile\] in pixels \*/

val exactSizePx =

Point(

minOf(tileSizePx.x, pageSizePx.x - offsetPx.x),

minOf(tileSizePx.y, pageSizePx.y - offsetPx.y),

)

/\*\\* The exact pixel location of this tile in the scaled page \*/

val rectPx =

RectF(

offsetPx.x.toFloat(),

offsetPx.y.toFloat(),

(offsetPx.x + exactSizePx.x).toFloat(),

(offsetPx.y + exactSizePx.y).toFloat(),

)

/\*\\* The high res \[Bitmap\] for this \[Tile\] \*/

var bitmap:Bitmap?=null

}

}

You can’t perform that action at this time.