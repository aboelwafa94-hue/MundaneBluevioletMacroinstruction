# دراسة استبدال عرض PDF.js بمحرك Android أصلي

**تاريخ البحث:** 8 ديسمبر 2026  
**العمق:** قياسي  
**المصادر:** 17

## الملخص التنفيذي

**التوصية: لا تستبدل PDF.js بالكامل الآن.** إذا قررت اختبار مسار أصلي، فابدأ بـ`Android PdfRenderer` كخلفية رسم Bitmap خاصة بـAndroid فقط، خلف مفتاح تجربة وبقاء PDF.js كخيار رجوع. هذا اختبار جدوى وليس حكمًا بأن الرسم الأصلي أسرع على MatePad 12X؛ لم تُجرَ مقارنة على الجهاز، ولم يُبنَ APK التزامًا بطلبك.

هناك تفصيل مهم: `PdfRenderer` ليس محركًا مستقلًا عن PDFium من الداخل. تنفيذ Android المفتوح المصدر يستدعي PDFium، لكن `PdfRenderer` يقدمه عبر واجهة نظام أبسط، بينما ربط PDFium مباشرة يعني تغليف JNI ومكتبات أصلية وتحديثها وإدارة توافق ABI والخيوط بنفسك. لذلك الخيار العملي الأول ليس «PDFium مقابل PdfRenderer» بقدر ما هو «واجهة Android المُدارة لـPDFium مقابل دمج PDFium بنفسك». [1](https://android.googlesource.com/platform/frameworks/base/+/260a36d/core/jni/android/graphics/pdf/PdfRenderer.cpp) [2](https://pdfium.googlesource.com/pdfium/+/main/public/fpdfview.h) [3](https://android.googlesource.com/platform/external/pdfium)

يمكن دمج الرسم الأصلي مع Tauri دون إعادة كتابة التطبيق: يبقى WebView مسؤولًا عن التمرير وتخطيط الصفحات، وترسم Kotlin الصفحة إلى صورة، ثم تملأ بها `canvas` الموجود وتبقي طبقة SVG الحالية فوقه. لكن ملفات PDF عندنا محفوظة كـBlob داخل IndexedDB، بينما `PdfRenderer` يحتاج واصف ملف قابلًا للبحث. يلزم مسار مؤقت وآمن لنسخ الملف إلى كاش Android، وجسر Tauri، وطريقة محدودة النطاق لعرض صور النتائج للـWebView. هذا تغيير Android حقيقي يتطلب إصدارًا جديدًا عند التنفيذ، وليس مجرد تبديل مكتبة في JavaScript. [4](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer) [5](https://v2.tauri.app/develop/plugins/develop-mobile) [6](https://v2.tauri.app/security/asset-protocol)

## الخلفية

التطبيق الآن يحمّل PDF.js ويعرض الصفحات في Canvas، ويضع التعليقات والرسم في طبقة SVG منفصلة. كما تعتمد وظائف أخرى على كائن PDF.js نفسه: قياسات الصفحات، المصغرات، القصّ وبعض مسارات التصدير. وتلتقط الصفحة الحالية صورة الـCanvas لتكوين امتداد اللوح المصغر. لذلك يستطيع محرك جديد استبدال **مصدر صورة الصفحة**، لكنه لا يستطيع إزالة PDF.js بأمان بمجرد نجاح عرض صفحة واحدة. [7](https://mozilla.github.io/pdf.js/examples) [8](https://github.com/mozilla/pdf.js/blob/master/src/display/api.js)

يضع تصميمك حدودًا واضحة للتغيير: Android فقط؛ لا تغيير لـWindows أو الويب أو صيغة التعليقات أو قاعدة البيانات؛ لا حذف لـPDF.js قبل إثبات البديل. هذه الحدود تجعل المسار الهجين أنسب من استبدال مكوّن عرض الصفحة كله. ينبغي أيضًا التفريق بين «تغيير محرك رسم الصفحة» و«تغيير التمرير»: حتى لو أصبح الرسم أصليًا، سيظل تمرير الصفحة وتنسيق الطبقات وإدخال القلم داخل WebView ما لم نقرر لاحقًا بناء عارض native كامل، وهو مسار مختلف وأعلى مخاطرة.

## النتائج الرئيسية

### 1. ما الذي يستطيع PdfRenderer فعله، وأين حدوده؟

توفر واجهة Android `PdfRenderer` فتح مستند من `ParcelFileDescriptor`، وفتح صفحة، ثم رسمها إلى `Bitmap` باستخدام مصفوفة تحويل ومستطيل قص. مستطيل القص يسمح برسم جزء من الصفحة بدل إنشاء صورة ضخمة كاملة، وهو أساس مناسب لقطع/بلاطات الدقة العالية عند التكبير. واجهة النظام موجودة منذ API 21 للرسم الأساسي، لكن بعض إمكانات PDF الأحدث مثل معلمات التحميل والميزات المرتبطة بالنماذج تختلف حسب إصدار Android وامتداد SDK؛ لا ينبغي افتراض أن كل وظيفة متاحة على كل جهاز. [4](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer) [9](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page) [10](https://developer.android.com/develop/ui/views/layout/pdf/implement-pdf-viewer)

المحرك آمن للاستدعاء من عدة خيوط بحسب مرجع Android، لكنه ينسق الوصول داخليًا، ولا يسمح بالاحتفاظ بعدة صفحات مفتوحة في الوقت نفسه على renderer واحد. كما تحذر الوثائق من أن فتح renderer قد يستغرق وقتًا، وتطلب تمريره إلى خيط خلفي، وتوصي بعزل معالجة ملفات PDF غير الموثوقة عندما يكون ذلك مناسبًا. هذا يعني أن «نجهز صفحات كثيرة بالتوازي» لن يتحقق تلقائيًا بإنشاء عدة طلبات؛ نحتاج طابور أولويات وإلغاء للمهام القديمة، وربما أكثر من renderer بتكلفة ذاكرة أعلى. [4](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer) [9](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page)

الذاكرة أكبر قيد ملموس. صورة `ARGB_8888` تحتاج أربعة بايت لكل بكسل؛ صفحة بحجم 3000×4000 بكسل تستهلك تقريبًا 45.8 MiB قبل نسخ الصورة، وذاكرة PDFium المؤقتة، وصور الصفحات الأخرى، وذاكرة WebView. وجود 12 GB في الجهاز لا يجعل إبقاء صفحات كاملة عالية الدقة بلا حدود خيارًا آمنًا. يلزم سقف ذاكرة مشترك ومقاس فعليًا، وإخلاء LRU، وإعادة استخدام Bitmap، وتحويل التكبير إلى بلاطات. [11](https://developer.android.com/topic/performance/memory/guide/bitmaps) [9](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page)

**النتيجة:** `PdfRenderer` مناسب لاختبار رسم الصفحات في هذا التطبيق، وليس كبديل كامل مثبت الملاءمة لكل PDF أو لكل وظيفة. نجاحه يتوقف على ملفاتك الفعلية: صور مسح ضوئي كبيرة، صفحات مختلطة المقاس، الخطوط العربية، التدوير، المستندات المحمية، وأي نماذج أو روابط تستخدمها.

### 2. مقارنة المسارات

| المسار | ما يقدمه | العائق في هذا التطبيق | القرار |
|---|---|---|---|
| PDF.js الحالي | واجهة JavaScript متكاملة مع الصفحة وCanvas؛ مستند/صفحة/Viewport ورسم غير متزامن إلى Canvas. [7](https://mozilla.github.io/pdf.js/examples) [8](https://github.com/mozilla/pdf.js/blob/master/src/display/api.js) | قد يكون عمل تفسير PDF والرسم جزءًا من حمل WebView؛ لكن لا يوجد قياس يثبت أنه سبب كل التقطيع. | يبقى الأساس والرجوع، وتبقى وظائف المستند والتصدير حتى اختبار تكافؤ كامل. |
| Android `PdfRenderer` | API نظام لرسم Bitmap، وقص منطقة للـtiles؛ لا يحتاج ضم مكتبة PDF مستقلة للتطبيق. [4](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer) [9](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page) | يحتاج ملفًا قابلًا للبحث، يرسم صفحة واحدة في كل مرة لكل renderer، ويستهلك Bitmap؛ واجهته لا توفر وحدها كل طبقات PDF.js. | أفضل مرشح لأول تجربة Android-only للرسم، لا لاستبدال PDF.js كاملًا. |
| PDFium مباشر | واجهة C/C++ للرسم وتحميل المستند والصفحات؛ PDFium هو الأساس الذي يستدعيه `PdfRenderer` داخليًا. [2](https://pdfium.googlesource.com/pdfium/+/main/public/fpdfview.h) [1](https://android.googlesource.com/platform/frameworks/base/+/260a36d/core/jni/android/graphics/pdf/PdfRenderer.cpp) | JNI وربط ABI وبناء أو اختيار ثنائيات موثوقة؛ استدعاءاته ليست thread-safe ويجب تسلسلها أو حمايتها؛ يلزم تدقيق رخصة الحزمة والتحديثات الأمنية. [2](https://pdfium.googlesource.com/pdfium/+/main/public/fpdfview.h) [3](https://android.googlesource.com/platform/external/pdfium) | خيار ثانٍ إذا أثبتت تجربة `PdfRenderer` قصورًا وظيفيًا، مع قبول تكلفة الصيانة الأصلية. |
| MuPDF | SDK وعارض Android من المورد وذاكرة صفحات مجاورة معلنة في العارض. [12](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html) | التكامل مع WebView ليس مباشرًا؛ يلزم التحقق من الرسم الجزئي وسلوك التكبير في النسخة المختارة. ترخيص المورد يعرض AGPL أو ترخيصًا تجاريًا، لذا يلزم قرار ترخيص قبل إدخاله في تطبيق موزع. [13](https://mupdf.readthedocs.io/en/latest/license.html) [14](https://mupdf.readthedocs.io/en/latest/cookbook/c/multi-threaded.html) | لا أوصي به قبل حسم الترخيص وقياس جهازك. |
| AndroidX PDF | عارض PDF native جاهز يتضمن عرض الصفحات والبحث/التحديد والتكبير وواجهة عرض. [15](https://developer.android.com/develop/ui/views/layout/pdf/pdf-viewer) [10](https://developer.android.com/develop/ui/views/layout/pdf/implement-pdf-viewer) | يقدّم واجهة عارض Android، لا مجرد مصدر Canvas داخل صفحة Tauri؛ دمجه سيخلق عارضين/مسارين إدخال منفصلين ويصعّب تثبيت طبقة التعليقات فوقه. إصدار التوثيق الذي روجع كان Beta. [16](https://developer.android.com/jetpack/androidx/releases/pdf) | مفيد كمرجع تصميم أو تطبيق native مستقل، وليس أفضل اختيار لهذا التغيير المحدود. |

لا تثبت هذه الوثائق أن محركًا بعينه أسرع على MatePad. AndroidX يصف عارضًا جاهزًا وPDF.js يصف API رسمه؛ أما المقارنة الحقيقية فتحتاج الملف نفسه، والتكبير نفسه، والتصفح نفسه، وقياسًا على الجهاز.

### 3. الدمج مع Tauri والوصول إلى ملفات IndexedDB

Tauri 2 يسمح بإضافة Android mobile plugin ينفذ Kotlin/Java مع بقاء الواجهة داخل WebView. هذا يكفي لعمل خدمة خلفية تستقبل معرّف المستند ورقم الصفحة والقص/الدقة، وتنفذ الرسم في خيط عمل، وتعيد أبعاد الصفحة ومصدر الصورة. لا نحتاج إعادة بناء واجهة التطبيق من الصفر أو استبدال Tauri. لكننا نحتاج تعديلًا في مشروع Android وواجهة Tauri، ثم إعادة بناء APK عند وقت التنفيذ للتحقق. [5](https://v2.tauri.app/develop/plugins/develop-mobile)

العقدة الخاصة بالمشروع هي مصدر الملف: `db.ts` يخزن PDF كـBlob في IndexedDB، و`pdf-document-cache.ts` يحوله إلى ArrayBuffer لتغذية PDF.js. لا يوجد الآن ملف مصدر على القرص يمكن تمرير واصفه إلى `PdfRenderer`. المسار الآمن هو إنشاء نسخة مؤقتة في كاش التطبيق عند الحاجة، مع تعريف عمرها وتنظيفها عند إغلاق المستند أو حذف الملف؛ تبقى نسخة IndexedDB هي الأصل ولا تتغير قاعدة البيانات. يجب اختبار كلفة النسخ الأول واحتياطي مساحة التخزين على PDF كبير. [4](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer)

لا أنصح بإرسال صورة صفحة كاملة كـBase64 داخل رسائل JavaScript/JSON؛ هذا يضيف تسلسلًا ونسخًا للبيانات. التصميم الأقرب هو أن يحفظ Kotlin الصورة الناتجة في كاش محدود، ويعرضها عبر مسار Tauri asset مضبوط النطاق، ثم يحمّلها WebView إلى الـCanvas الحالي. إعداد `tauri.conf.json` الحالي لا يصرح صراحةً بـ`assetProtocol`; قبل هذا المسار يجب مراجعة التفعيل وCSP والسماح بمجلد الكاش فقط، لا فتح مسارات عامة. استخدام عنوان asset يقلل نقل البايتات داخل IPC، لكنه لا يلغي فك الصورة أو استهلاك Canvas/الذاكرة في WebView. [6](https://v2.tauri.app/security/asset-protocol) [5](https://v2.tauri.app/develop/plugins/develop-mobile)

### 4. أثر الانتقال على القلم والتعليقات والوظائف الحالية

يمكن إبقاء طبقة التعليقات والرسم كما هي إذا ظل كل عنصر صفحة في نفس الإحداثيات والقياس والدوران. `PageSlot` يعرض `PdfCanvas` في الخلفية ويضع `AnnotationLayer` فوقه. لذلك ينبغي أن يملأ المحرك الجديد نفس Canvas، لا أن يضع Fragment native يغطي المحتوى. بهذه الطريقة تستمر إيماءات القلم والتحديد على الطبقة الحالية، ويظل التمرير والـpinch مع WebView كما هما.

لكن هناك اعتمادًا إضافيًا يجب عدم إسقاطه: عند اكتمال الرسم، يمرر الكود Canvas إلى تركيب صور اللوح المصغر؛ كذلك `pdf-annotation-export.ts` يعيد رسم الصفحة من PDF.js قبل دمج SVG والتصدير، وعدة مسارات في `workspace.tsx` تستدعي `pdf.getPage()`. لذلك إبقاء PDF.js مطلوب في البداية. قد يعمل PDF.js كخيار رجوع وخدمات المستند/التصدير، مع فتحه عند الحاجة بدل إبقاء عمليتي تحليل كاملتين نشطتين دائمًا إذا أظهرت القياسات ضغط ذاكرة. لا يتطلب ذلك تغيير بنية التعليقات أو بيانات IndexedDB. [7](https://mozilla.github.io/pdf.js/examples) [8](https://github.com/mozilla/pdf.js/blob/master/src/display/api.js) [15](https://developer.android.com/develop/ui/views/layout/pdf/pdf-viewer)

### 5. التصميم المرحلي الأنسب لسلاسة التمرير

أفضل تصميم يحافظ على التجربة الحالية هو **خلفية رسم Android، لا عارض Android كامل**:

1. **عقد موحد للرسم:** طلب غير متزامن يحدد document generation، الصفحة، الدوران، مساحة القص، دقة المعاينة أو الدقة النهائية، وإلغاء الطلبات القديمة.
2. **إظهار فوري بلا أبيض:** احتفظ بآخر صورة صالحة في Canvas. أثناء السحب السريع، اطلب صورة منخفضة الدقة لكل صفحة مرئية فقط، مع الجيران المستمرين حسب سياسة التطبيق الحالية؛ لا تحمّل صفحات قفزها المستخدم ولا تفرغ Canvas قبل البديل.
3. **ترقية بعد الهدوء:** بعد توقف الحركة، ارفع جودة الصفحة الحالية والسابقة واللاحقة، ثم استخدم tiles للأجزاء المكبرة بدل صورة فائقة الدقة للصفحة كاملة. إلغاء بلاطات zoom/scroll التي أصبحت قديمة.
4. **كاش محدود:** مفاتيح الصورة تشمل هوية/جيل المستند، الصفحة، الدوران، مستوى التكبير، ومربع tile؛ اجعل الميزانية مرتبطة بالذاكرة المتاحة، وأغلق/حرر bitmaps والملفات المنتهية. لا تخزن الرسم فوق بيانات التعليقات أو ملفات المصدر. AndroidX يوضح نمط تحميل مرئي/مجزأ، لكن لا ينبغي نسخ ميزانياته الداخلية لأنها ليست عقد API. [15](https://developer.android.com/develop/ui/views/layout/pdf/pdf-viewer) [16](https://developer.android.com/jetpack/androidx/releases/pdf) [11](https://developer.android.com/topic/performance/memory/guide/bitmaps)
5. **الإبقاء على واجهة WebView:** ارسم الناتج في Canvas الحالي لتبقى طبقة SVG، القلم، mini whiteboard، والتمرير في مكانها؛ لا تجعل Native Fragment يتحكم في scroll منفصل.
6. **تدرج رجوع:** إن فشل فتح الملف أو ظهرت اختلافات في صفحة بعينها، ارجع إلى PDF.js لتلك الوثيقة دون حذف المحرك القديم.

هذا التصميم قد يقلل حمل تفسير ورسم PDF.js على JavaScript، لكنه لا يعالج تلقائيًا بطء WebView أو compositor أو تحديث DOM أو استقبال القلم. كما أن وضع Kotlin يرسم ثم يحفظ الصورة ثم يعيد WebView فكها يضيف مراحل أخرى؛ يجب قياس زمن أول بكسل وزمن الترقية بدل افتراض أن نقل العمل إلى native يلغي الكلفة. [5](https://v2.tauri.app/develop/plugins/develop-mobile) [6](https://v2.tauri.app/security/asset-protocol) [8](https://github.com/mozilla/pdf.js/blob/master/src/display/api.js)

## التحليل

المشكلة الأصلية التي تصفها هي تقطيع أثناء السحب وظهور صفحات بيضاء ثم اكتمالها. هذا السلوك يتضمن أكثر من مرحلة: تحميل/قراءة bytes، تحليل صفحة PDF، رسم raster، نقل الصورة، عرض Canvas، وتحريك الصفحة ضمن WebView. الانتقال إلى API أصلي يمكن أن يغير مرحلة التحليل والرسم، لكنه لا يغير وحده توزيع الإطارات على الشاشة أو مكان Canvas أو طبقة اللمس. لذا فإن نتيجة «محرك أصلي» قد تكون أفضل إذا كان زمن PDF.js هو القيد، أو شبه متطابقة إذا كان القيد في التمرير أو إعادة تركيب الطبقات.

`PdfRenderer` أكثر منطقية من PDFium مباشر كأول تجربة لأن Android يقدم واجهة رسم وBitmap ويدير المكتبة الداخلية؛ لكنه ليس منفذًا سحريًا يرسم كل الصفحات مسبقًا. التزامن محدود، والذاكرة ترتفع مع حجم الـBitmap، وعليه أن يتلقى ملفًا قابلًا للبحث. إن أنتجت المعاينة منخفضة الدقة بسرعة ثم رفعت جودة الجزء المرئي عند الهدوء، فسوف يعتمد التحسن على زمن إنشاء الـBitmap وتقديمه للـWebView، وليس على اسم المحرك فقط. [4](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer) [9](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page) [11](https://developer.android.com/topic/performance/memory/guide/bitmaps)

ربط PDFium مباشرةً يرفع التحكم في الواجهة native، لكنه يزيد عبء المشروع في أكثر الأماكن حساسية: البناء لمعماريات Android، إدارة ذاكرة المؤشرات والصفحات، تسلسل استدعاءات غير thread-safe، وتحديثات الأمان لمكتبة تحليل ملفات غير موثوقة. وقد لا يكون مكسبًا جوهريًا في الرسم إذا كان `PdfRenderer` الحالي يستدعي PDFium أصلًا؛ قد يصبح مطلوبًا فقط عندما نحتاج API لا يوفره Android أو نريد إصدار PDFium موحدًا عبر الأجهزة. ملفات PDFIUM الأصلية والـAOSP تعطي أساسًا تقنيًا لهذا التمييز، لكنها لا تحدد أفضل نسخة ثنائية أو حجمًا أو أداءً لهذا التطبيق. [1](https://android.googlesource.com/platform/frameworks/base/+/260a36d/core/jni/android/graphics/pdf/PdfRenderer.cpp) [2](https://pdfium.googlesource.com/pdfium/+/main/public/fpdfview.h) [3](https://android.googlesource.com/platform/external/pdfium)

تجربة MuPDF قد تعطي viewer جاهزًا وله سلوك caching، ولكن المنتج لا يستطيع اعتمادها قبل قرار الترخيص. واجهة AndroidX PDF أيضًا تعرض عارضًا متكاملاً وقد تساعد على فهم إدارة التكبير والتحميل، لكن نقل التطبيق إلى واجهة native كاملة يصطدم مباشرةً باعتماد القلم والتعليقات على طبقة WebView الحالية. في الحالتين لا يوجد إثبات أنها تحقق التمرير المطلوب على جهازك. [12](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html) [13](https://mupdf.readthedocs.io/en/latest/license.html) [15](https://developer.android.com/develop/ui/views/layout/pdf/pdf-viewer) [16](https://developer.android.com/jetpack/androidx/releases/pdf)

هناك أيضًا عدم يقين في تعريف الجهاز الدقيق. تقرير APK الذي أرسلته يعرض Android 12، بينما صفحة Huawei Egypt لطراز MatePad 12 X موديل 2025 تعرض HarmonyOS 4.3 وذاكرة 12 GB. قد تكون صفحة المواصفات لسنة/نسخة إقليمية مختلفة عن جهازك؛ لذلك أعطي تقرير APK على الجهاز الأولوية في وصف بيئة التنفيذ، لكن يلزم تحديد رقم الطراز وإصدار النظام قبل اختبار توافق أي مكتبة. لا أستنتج من صفحة المواصفات أداءً أو refresh rate غير منشور فيها. [17](https://consumer.huawei.com/eg-en/tablets/matepad-12-x-2025/specs/)

## القيود

لا توجد نتيجة benchmark لـ`PdfRenderer` أو PDFium أو MuPDF على MatePad 12X مع مستنداتك، ولم يتم إنشاء APK أو تشغيل build بناءً على شرطك. لذلك لا أستطيع الجزم بأن أي بديل أسرع، أو تحديد زمن تحميل صفحات، أو ضمان عدم ظهور بياض أو ضبابية. كذلك لم تُفحص مجموعة ملفاتك لتحديد نسب الملفات المحمية أو النماذج أو الصفحات الممسوحة بدقة عالية. صفحات AndroidX PDF التي راجعتها تعرض معلومات توافق مختلفة بين دليل الدمج وملاحظات الإصدار؛ يجب تثبيت artifact/version والتحقق من API قبل أي تنفيذ. [10](https://developer.android.com/develop/ui/views/layout/pdf/implement-pdf-viewer) [16](https://developer.android.com/jetpack/androidx/releases/pdf)

## التوصيات

1. **لا تحذف PDF.js ولا تستبدله بالكامل حاليًا.**
2. **إذا وافقت لاحقًا على اختبار، ابدأ بـ`PdfRenderer` كخلفية raster اختيارية على Android**؛ أبقِ التمرير وCanvas وطبقات القلم والتعليقات كما هي.
3. **اعتمد ملف كاش مؤقتًا مشتقًا من Blob IndexedDB**، مع تنظيف واضح، ولا تغيّر قاعدة البيانات أو ملف PDF الأصلي.
4. **نفّذ الاختبار بمرحلتين:** أولًا صفحة واحدة مع محاذاة annotation وmini-whiteboard والتصدير، ثم scrolling fast/slow وjump وpinch مع cache محدودة. اختبر ملفات نصية عربية وصور مسح ضوئي وملفات كبيرة وتدوير وصفحات بأحجام مختلفة. قارن PDF.js الحالي وPdfRenderer على نفس الجهاز والملفات.
5. **قِس لا تفترض:** زمن أول معاينة، زمن الصورة الواضحة، زمن صفحة بعد القفز، زمن إطارات السحب، الذاكرة native/WebView، وعدد صفحات بيضاء، مع cache بارد ودافئ وحرارة الجهاز.
6. **انتقل إلى PDFium مباشر فقط إذا أثبت الاختبار أن واجهة النظام غير كافية**، وبعد تحديد مكتبة Android صيانتها وترخيص كامل اعتمادياتها. لا تستخدم MuPDF قبل حسم خيار AGPL/الرخصة التجارية.

**الخلاصة:** `PdfRenderer` هو المرشح الأقل مخاطرة لتجربة محدودة، وليس توصية باستبدال المحرك بالكامل. الخطوة التالية، بعد موافقتك، تكون خطة إثبات جدوى صغيرة قابلة للرجوع؛ أما هذا التقرير فلم يغير الكود أو قاعدة البيانات أو المحرك ولم يشغّل أي build.

## Sources

**تفسير التقييم:** Tier 1 هنا يعني مرجعًا رسميًا أو مصدرًا أوليًا لحقيقة API/كود؛ لا يعني قياسًا مستقلًا للأداء. مراجع الموردين Tier 3 موضحة، ولا تُستخدم وحدها لإثبات سرعة على الجهاز.

1. [PdfRenderer.cpp | Android Open Source Project](https://android.googlesource.com/platform/frameworks/base/+/260a36d/core/jni/android/graphics/pdf/PdfRenderer.cpp) — Commit date not stated; fetched 2026-12-08؛ Tier 1. الدليل المحفوظ: research/sources/native-android-11-pdfrenderer-aosp-implementation.md
2. [public/fpdfview.h | PDFium](https://pdfium.googlesource.com/pdfium/+/main/public/fpdfview.h) — Current main source; fetched 2026-12-08؛ Tier 1. الدليل المحفوظ: research/sources/native-pdfium-04-public-api.md
3. [platform/external/pdfium | Android Open Source Project](https://android.googlesource.com/platform/external/pdfium) — Visible main merge 25Q1, approximately 21 months before review؛ Tier 1. الدليل المحفوظ: research/sources/native-pdfium-02-aosp.md
4. [PdfRenderer | Android Developers](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer) — Not stated; reviewed 2026-12-08؛ Tier 1. الدليل المحفوظ: research/sources/native-android-01-pdf-renderer-api.md
5. [Mobile Plugin Development | Tauri](https://v2.tauri.app/develop/plugins/develop-mobile) — Not stated; reviewed 2026-12-08؛ Tier 1. الدليل المحفوظ: research/sources/native-tauri-01-android-plugin.md
6. [Asset protocol scope | Tauri](https://v2.tauri.app/security/asset-protocol) — Not stated; reviewed 2026-12-08؛ Tier 1. الدليل المحفوظ: research/sources/native-tauri-02-asset-protocol.md
7. [PDF.js - Examples](https://mozilla.github.io/pdf.js/examples) — Not stated; reviewed 2026-12-08؛ Tier 1. الدليل المحفوظ: research/sources/android-pdf-architecture-01-pdfjs-canvas-api.md
8. [PDF.js display API source](https://github.com/mozilla/pdf.js/blob/master/src/display/api.js) — Revision dated 2026-12-05; fetched 2026-12-08؛ Tier 1. الدليل المحفوظ: research/sources/android-pdf-architecture-07-pdfjs-api-reference.md
9. [PdfRenderer.Page | Android Developers](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page) — Updated 2026-12-04؛ Tier 1. الدليل المحفوظ: research/sources/native-android-06-pdf-page-api.md
10. [Implement a PDF viewer | Android Developers](https://developer.android.com/develop/ui/views/layout/pdf/implement-pdf-viewer) — Not stated; reviewed 2026-12-08؛ Tier 1. الدليل المحفوظ: research/sources/native-android-03-implement-viewer.md
11. [Bitmaps and memory | Android Developers](https://developer.android.com/topic/performance/memory/guide/bitmaps) — Not stated; reviewed 2026-12-08؛ Tier 1. الدليل المحفوظ: research/sources/native-android-10-bitmap-memory.md
12. [Using with Android | MuPDF 1.28.7](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html) — Not stated; docs identify version 1.28.7؛ Tier 3. الدليل المحفوظ: research/sources/native-mupdf-01-android-sdk.md
13. [License | MuPDF 1.28.7](https://mupdf.readthedocs.io/en/latest/license.html) — Not stated; docs identify version 1.28.7؛ Tier 3. الدليل المحفوظ: research/sources/native-mupdf-02-license.md
14. [Multi-threaded | MuPDF 1.28.7](https://mupdf.readthedocs.io/en/latest/cookbook/c/multi-threaded.html) — Not stated; docs identify version 1.28.7؛ Tier 3. الدليل المحفوظ: research/sources/native-mupdf-03-threading.md
15. [Android PDF viewer | Android Developers](https://developer.android.com/develop/ui/views/layout/pdf/pdf-viewer) — Not stated; reviewed 2026-12-08؛ Tier 1. الدليل المحفوظ: research/sources/native-android-02-androidx-pdf-viewer.md
16. [PDF | Jetpack release notes](https://developer.android.com/jetpack/androidx/releases/pdf) — Beta 1.0.0-beta01 dated 2026-08-26؛ Tier 1. الدليل المحفوظ: research/sources/native-android-04-pdf-release-notes.md
17. [HUAWEI MatePad 12 X Specifications | HUAWEI Egypt](https://consumer.huawei.com/eg-en/tablets/matepad-12-x-2025/specs/) — 2025 model page; publication date not stated؛ Tier 3. الدليل المحفوظ: research/sources/android-pdf-architecture-02-huawei-matepad-12-x-specs.md
