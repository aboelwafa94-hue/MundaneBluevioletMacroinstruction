# Research Notes: Android Native PDF Rendering

**Status:** complete
**Depth:** Standard

## Plan

- **Question:** هل يستحق استبدال عرض PDF.js على Android بمحرك أصلي مع بقاء Tauri والويب وWindows وسلامة التعليقات؟
- **Scope:** مقارنة PDF.js وAndroid PdfRenderer وPDFium وMuPDF وAndroidX PDF؛ يشمل توافق Tauri، الذاكرة، التكبير، الملفات المحلية، القلم والتعليقات والتمرير. لا يشمل تعديل التطبيق أو بناءه.
- **Audience:** صاحب التطبيق ومطوره.
- **Deliverable:** تقرير عربي يوصي بمسار مناسب لـMatePad 12X ويفصل الحقائق المنشورة عن الأداء الذي يحتاج اختبارًا فعليًا.

## Focus Areas

| # | Area | Status | Sources |
|---|---|---|---|
| 1 | Android PdfRenderer وAndroidX PDF: الواجهات والقيود | done | 6 |
| 2 | PDFium: التغطية والترخيص والتغليف على Android | done | 2 |
| 3 | MuPDF: التغطية والأداء والترخيص | done | 3 |
| 4 | دمج محرك أصلي داخل Tauri Android دون تغيير التخزين | done | 2 |
| 5 | اعتماد التطبيق الحالي على PDF.js وCanvas، وخطة انتقال قابلة للرجوع | done | 3 |

## Coverage Checklist

- [x] هل PdfRenderer يرسم الصفحات جزئيًا وبجودة مناسبة مع قيود الذاكرة والتكبير والملفات الكبيرة؟
- [x] ما الذي يقدمه AndroidX PDF فوق PdfRenderer، وهل يناسب WebView داخل Tauri؟
- [x] كيف يقارن PDFium وMuPDF في التوافق، الأداء، والتكلفة الترخيصية؟
- [x] ما مسار وصول المحرك الأصلي إلى ملفات PDF المخزنة حاليًا في IndexedDB؟
- [x] هل يمكن إبقاء طبقة التعليقات والقلم واللوح المصغر والتصدير كما هي؟
- [x] ما التصميم المرحلي الذي يزيل خطر تغيير الويب وWindows أو صيغة البيانات؟
- [x] ما الذي يمكن وما الذي لا يمكن الجزم به عن الأداء الفعلي على MatePad 12X؟

## Findings Log

_[@key] markers reference sources in research/native-pdf-rendering-sources.json; they become numbered citations in the final report._

### Android APIs

- `PdfRenderer` واجهة Android أصلية ضيقة لرسم Bitmap، لكنها تستدعي PDFium في طبقة النظام؛ ليست محركًا مختلفًا عن PDFium من الداخل [@android-pdfrenderer-api] [@android-pdfrenderer-native-implementation].
- مدخلها `ParcelFileDescriptor` قابل للبحث؛ الصفحة ترسم إلى Bitmap ويمكن قص منطقة؛ بناء المحرك مكلف نسبيًا للوحدة ويجب أن يكون خارج UI thread [@android-pdfrenderer-api] [@android-pdfrenderer-page-api].
- 3000×4000 ARGB_8888 يقارب 45.8 MiB لصورة صفحة واحدة قبل النسخ والذاكرة المؤقتة [@android-bitmap-memory].
- AndroidX PDF يوفر قارئًا أصليًا جاهزًا وسلوك تحميل/تكبير/بحث، لكن واجهته native viewer ليست طبقة raster بديلة داخل WebView، وإصداره الموثق beta [@androidx-pdf-viewer] [@androidx-pdf-viewer-implementation] [@androidx-pdf-release].

### PDFium and MuPDF

- API PDFium المباشر يمنح وصولًا أوسع إلى التحميل والرسم ويدعم كلمة مرور في واجهة التحميل، لكن upstream يطلب أن تكون كل الاستدعاءات على thread واحد أو محمية بقفل؛ التغليف والبناء وتحديث الثنائيات مسؤولية التطبيق [@pdfium-public-api] [@pdfium-android-build].
- `PdfRenderer` نفسه مبني على استدعاءات PDFium، بينما ربط PDFium مباشرةً يعني تحمل JNI/ABI وإدارة الثنائيات، لا إعادة استعمال مكتبة Chrome الخاصة [@android-pdfrenderer-native-implementation] [@pdfium-public-api].
- MuPDF لديه SDK وعارض Android من المورد، مع page cache معلن، لكن لا يوجد قياس مستقل للجهاز المستهدف. الترخيص يعرض AGPL أو تجاريًا [@mupdf-android-guide] [@mupdf-license] [@mupdf-threading].

### Tauri and application integration

- Tauri يدعم مكونات Kotlin/Java عبر mobile plugin؛ يمكن بقاء واجهة التطبيق والتمرير في WebView مع محرك أصلي خلفي [@tauri-mobile-plugin].
- يمكن تمرير صور النتائج كملفات كاش محلية عبر asset protocol محدود النطاق، لكن تهيئة الأصل وCSP لازم يراجعا، ولا ينبغي إرسال صورة صفحة كبيرة داخل JSON/Base64 [@tauri-asset-protocol].
- PDF.js الحالي يرسم إلى Canvas عبر `PDFDocumentProxy`؛ ومراجعة التطبيق أكدت أن PDF في IndexedDB كـBlob، وأن مكون الصفحة يستخدم Canvas ليبقي لقطة اللوح المصغر متاحة، بينما التعليقات SVG فوقها. التصدير وعمليات المستند تستخدم PDF.js أيضًا [@pdfjs-examples] [@pdfjs-api].

## Conflicts & Open Questions

- قائمة Huawei الرسمية لطراز MatePad 12 X موديل 2025 تقول HarmonyOS 4.3، في حين أن تقرير APK الذي أرسله المستخدم يعرض Android 12؛ لا يمكن الجزم أن صفحة المواصفات هي نفس SKU أو firmware [@huawei-matepad-12x-specs].
- AndroidX PDF docs في الإصدار التجريبي فيها اختلاف في الحد الأدنى حسب API/feature؛ يجب التحقق من artifact بالضبط قبل اعتماده [@androidx-pdf-viewer-implementation] [@androidx-pdf-release].
- لا يوجد قياس مضبوط لـPdfRenderer أو PDFium أو MuPDF على MatePad 12X، ولم يُجرَ build امتثالًا لطلب المستخدم.

## Gaps

- قياس فعلي على MatePad -> محدودية مقصودة؛ التقرير لا يرتب الأداء ولم يختبر APK.
- توافق كل مستندات المستخدم -> لا يمكن حسمه دون مجموعة ملفات اختبار؛ يجب أن يسبق أي إطلاق.
- القرار النهائي -> لم يُنفذ أي تعديل، حذف، تغيير محرك، APK أو build.
