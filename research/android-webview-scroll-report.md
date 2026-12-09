# تقرير اختلاف سلاسة التمرير بين تطبيق Android وChrome

**تاريخ البحث:** 8 ديسمبر 2026  
**العمق:** قياسي  
**عدد المصادر:** 22

## الملخص التنفيذي

الخلاصة: لا يوجد دليل أن تشغيل البناء على GitHub Actions يجعل التطبيق أبطأ أثناء الاستخدام. GitHub يحدد نسخة المصدر التي بُني منها APK، ونوع البناء، ثم يحفظ الناتج؛ أما محرك الويب داخل التطبيق فيأتي من الجهاز. Tauri على Android يستخدم **Android System WebView المبني على Chromium**، ولا يضم نسخة Chrome خاصة به. لهذا يمكن أن يكون Chrome داخل المتصفح حديثًا بينما يستخدم APK مزوّد WebView أقدم أو مختلفًا. [[1](https://v2.tauri.app/reference/webview-versions)] [[2](https://developer.chrome.com/docs/webview)] [[3](https://developer.android.com/reference/android/webkit/WebView#getCurrentWebViewPackage())] [[4](https://github.com/chromium/chromium/blob/main/android_webview/docs/webview-providers.md)]

تقرير APK الذي أرسلته يذكر Android 12 وChromium 114.0.5735.196 وPDF.js 6.4.299. لقطة Chrome تعرض Chromium 155 وأرقامًا أفضل في قياس الإطارات، لكن ملف التشخيص المقابل يعرّف سياقه بأنه `web-preview` و`Linux`؛ لذلك لا أتعامل مع الرقمين كاختبار مضبوط يثبت أن فرق Chromium وحده سبب التقطيع. التقرير يثبت وجود وقت raster ملحوظ: وسيط 55 ms وP90 71 ms لعملية رسم الصفحة، وليس أنه يجمد الإطار كله لهذه المدة.

أقوى تفسير حالي هو اجتماع عاملين محتملين: مزوّد WebView أقدم/مختلف عن Chrome، وجدولة رسم Android الخاصة بالتطبيق؛ الكود يحصر Android في خانة PDF واحدة بينما يسمح المتصفح بخانتين، مع اختلاف سياسة المعاينات والجودة أثناء الحركة. لا أوصي الآن بتبديل المحرك إلى GeckoView. أوصي أولًا بتحديد حزمة WebView الفعلية، والتحقق من مصدر ونسخة APK، ثم مقارنة مضبوطة على الجهاز. وهناك تجربة أقل مخاطرة من تغيير المحرك: PDF.js 6.5.438 يتضمن تغييرات حديثة في الرسم عبر worker ومعالجة canvas الفارغ عند توقف الرسم، لكن لم يُختبر مع هذا التطبيق أو WebView 114. [[5](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438)]

## الخلفية

التطبيق والويب يشتركان في واجهة React وPDF.js، لكنهما لا يعملان داخل غلاف متصفح واحد. في Android، Tauri ينشئ Android WebView؛ إصدار Chromium الذي يراه التطبيق يتبع مزوّد WebView المحدد على الجهاز. Chrome تطبيق متصفح مستقل، له إصدار وتحديثات وخصائص متصفح خاصة به. وجود Chromium في الاثنين يعني أن الأساس مشترك، لا أن رقم الإصدار أو إعدادات العمليات والذاكرة والرسم متطابقة. [[1](https://v2.tauri.app/reference/webview-versions)] [[2](https://developer.chrome.com/docs/webview)] [[6](https://chromium.googlesource.com/chromium/src/+/HEAD/android_webview/docs/architecture.md)] [[7](https://www.chromium.org/chrome-release-channels/)]

| العنصر | APK المثبّت | صفحة الويب داخل Chrome |
|---|---|---|
| الغلاف | Tauri 2 ثم Android System WebView | تطبيق Chrome الكامل |
| المحرك المبلّغ عنه | Android 12، Chromium 114.0.5735.196 | لقطة الأداء تعرض Chromium 155؛ ملف التشخيص المنفصل يقول `web-preview` و`Linux` |
| PDF.js | 6.4.299 وفق تقرير APK | 6.4.299 في ملف تشخيص `web-preview` |
| العمل أثناء التمرير | خانة رسم Android واحدة؛ معاينات منخفضة الدقة أثناء الحركة السريعة؛ تأجيل بعض الرسوم الكاملة | خانتا رسم عامتان وجدولة مشتركة للمتصفح |
| تحديث المحرك | مزود WebView في نظام الجهاز | تحديث Chrome نفسه |

الصفوف الخاصة بإصدارات التطبيق وجدولته مبنية على لقطاتك وفحص ملفات المشروع، لا على قياس جديد أجريته على الجهاز. مستند Android يوضح أن Android يوفر واجهات حديثة لإدارة WebView والاتصال بمزوّده، لكنه لا يحدد مزوّد MatePad الفعلي من تقريرنا الحالي. [[8](https://developer.android.com/guide/webapps/managing-webview)]

## النتائج الرئيسية

### 1. APK لا يستخدم محرك Chrome المثبّت تلقائيًا

المستندات الرسمية لـTauri تقول صراحة إن Android يستخدم WebView النظام ولا يضمّن Tauri محرك WebView داخل التطبيق؛ إصدار التشغيل يتبع المزوّد المختار على الجهاز. وتشرح وثائق Chrome وChromium أن WebView مكوّن قابل للتحديث ومزوّده قد يختلف بحسب الجهاز ونسخة Android. يمكن استعلام الحزمة التي حمّلها التطبيق عبر `WebView.getCurrentWebViewPackage()`، أو فحص اختيار التنفيذ في إعدادات المطوّر. [[1](https://v2.tauri.app/reference/webview-versions)] [[2](https://developer.chrome.com/docs/webview)] [[3](https://developer.android.com/reference/android/webkit/WebView#getCurrentWebViewPackage())] [[4](https://github.com/chromium/chromium/blob/main/android_webview/docs/webview-providers.md)]

إذًا أنا لا أقول إن **Chrome نفسه قديم**. ما يقوله تقرير APK هو أن بيئة التطبيق تعرض Chromium 114.0.5735.196. ولقطة Chrome تعرض 155.0.0.0. اختلاف النسختين ممكن لأن Chrome وAndroid System WebView مساران منفصلان، لكنه لا يكفي لتشخيص سبب البطء. يلزم معرفة اسم الحزمة/المزوّد الفعلي ومقارنة وقت القياسين. مستندات قنوات Chrome تصف قنوات المتصفح، وإعلان دورة إصدار Chrome يخص Chrome؛ ولا يثبت أي منهما أن WebView على جهازك تلقى الإصدار نفسه أو في الموعد نفسه. [[7](https://www.chromium.org/chrome-release-channels/)] [[9](https://developer.chrome.com/blog/chrome-two-week-release)] [[4](https://github.com/chromium/chromium/blob/main/android_webview/docs/webview-providers.md)]

### 2. هناك اختلافات حقيقية في مسار الرسم داخل كود التطبيق

في المشروع الحالي، PDF.js هو نفسه في الويب وAPK وفق الإصدار المقفل 6.4.299، لكن طبقة العرض المحيطة به ليست متطابقة. `pdf-canvas.tsx` يضبط خانة رسم واحدة عند Android مقابل خانتين في المتصفح، ويطلب معاينة صغيرة للصفحات المرئية أثناء السحب السريع. `pdf-render-scheduling.ts` يؤجل الرسوم الكاملة على Android أثناء الحركة، و`scroll-render-window.ts` يحدد نافذة الصفحات ذات الأولوية. هذا قرار لحماية الذاكرة واستجابة الإصبع، لكنه قد يجعل المعاينات والصفحات الكاملة تتنافس على خانة واحدة إذا تأخر الرسم. هذه ملاحظة مؤكدة من الكود؛ أما مقدار تأثيرها فيحتاج تسجيلًا أثناء التمرير.

التقرير المرفق من APK يحوي 31 حدثًا مكتملًا لرسم الصفحات، و29 حدثًا يتضمن زمن raster. في هذه العينة، وسيط raster هو 55 ms، وP90 هو 71 ms، وأعلى قيمة 112 ms. وسيط الزمن الإجمالي 83 ms، ووصلت أعلى عينة إلى 247 ms بسبب انتظار طابور بلغ 158 ms. هذه أزمنة مهمة مقارنة بإطار 8–11 ms، لكنها **زمن عملية الرسم المقاسة** ولا تثبت وحدها أن JavaScript منع عرض إطار لمدة 55 أو 112 ms؛ قد يتوزع العمل على أكثر من إطار. كما أن سجل الأحداث ليس trace من النظام ولا يحتوي عينة متزامنة للمتصفح.

Android يوضح أن تسريع الرسوم عبر GPU قد يزيد استخدام الذاكرة، وأن WebView له استهلاك ذاكرة وrenderer يجب قياسهما. وعند حدوث jank، توصي أدوات Android بفحص مراحل الإطار وتتبع Perfetto بدل التخمين من رقم FPS وحده. [[10](https://developer.android.com/develop/ui/views/graphics/hardware-accel)] [[11](https://developer.android.com/develop/ui/views/layout/webapps/manage-webview-memory)] [[12](https://developer.android.com/studio/profile/jank-detection)]

### 3. الأرقام تدعم وجود فرق، لكنها لا تثبت سببه

بحسب اللقطات المرفقة:

| القياس الظاهر | Chrome | APK |
|---|---:|---:|
| FPS المبلّغ عنه | 116 | 81 |
| متوسط الفترة | 8.6 ms | 12.3 ms |
| P50 | 8.3 ms | 11.1 ms |
| P95 | 8.4 ms | 11.2 ms |
| P99 | 25 ms | 44.4 ms |
| أطول فترة | 33.3 ms | 111.1 ms |
| cadence rAF المرصود | 120.5 Hz | 90.1 Hz |
| فترات تقطيع مقدرة | 7 | 33 |

هذه مقارنة **بين القياسين اللذين أرسلتهما**، وليست مقارنة مختبرية: لا نعرف أن الملف والتكبير وحالة الكاش ومسار السحب والطاقة وحرارة الجهاز وتردد الشاشة كانت متطابقة. كما أن ملف التشخيص الخاص بصفحة الويب يسجل `appRuntime: web-preview` و`os: Linux`؛ لذلك لا أستخدمه لإثبات أن Chromium 155 هو إصدار مزوّد Android على MatePad. كود القياس يحسب FPS من فواصل `requestAnimationFrame`، ويقدّر فرص العرض التي فاتت؛ لا يقيس زمن وصول اللمسة إلى الضوء على الشاشة ولا يحدد وحده إن كان التأخير من JavaScript أو GPU أو compositor. [[12](https://developer.android.com/studio/profile/jank-detection)] [[13](https://developer.android.com/codelabs/android-macrobenchmark-inspect)]

الكود لا يفرض تردد شاشة معينًا حسب البحث في إعدادات Tauri/Android. و`observedRafHz` معرف في الكود على أنه أفضل cadence رصدها `requestAnimationFrame`، لا مواصفة الشاشة. لذلك ظهور 90.1 Hz في APK و120.5 Hz في Chrome قد يعكس اختلاف cadence الفعلية أو وضع الشاشة أو ظروف القياس؛ لا أستنتج منه أن التطبيق مقفول على 90 Hz.

### 4. GitHub ليس سببًا بحد ذاته؛ اختيار الـrun قد يغير ما تم تثبيته

GitHub Actions يبني من المرجع الذي تم تشغيل الـworkflow عليه؛ توثيق GitHub يتيح اختيار الفرع/المرجع عند التشغيل اليدوي، والـworkflow هنا يستخدم `actions/checkout` ثم يبني التطبيق ويرفع APK كـartifact. الـartifact يحفظ ناتج البناء، ولا يجعل التمرير أبطأ أثناء تشغيل التطبيق. لكن تنزيل APK من run أو فرع أو commit مختلف، أو اختيار بناء Debug بدل Release، يمكن أن يعطي ملفًا مختلفًا ويشوّش المقارنة. [[14](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)] [[15](https://docs.github.com/en/actions/concepts/workflows-and-actions/workflow-artifacts)] [[16](https://docs.github.com/en/actions/concepts/security/artifact-attestations)]

في المستودع وجدت مسارين لبناء APK. `build-native-artifacts.yml` لا يحدد `ANDROID_BUILD_TYPE`، والسكريبت يجعل الافتراضي Debug. المسار الآخر `build-windows-installer.yml` يختار Release افتراضيًا. بناء Release يفعّل تحسينات Android، بينما Debug قابل للتصحيح. كلاهما يبني ملفات الواجهة بأمر Vite الإنتاجي قبل تغليف Tauri؛ لذلك لا أعتبر اختلاف run وحده دليلًا أن PDF.js تغير، لكنه سبب يستحق التحقق من اسم الـworkflow ونوع البناء والفرع وSHA. السكريبت يطبع SHA-256 وشهادة التوقيع، لكن لا يظهر في الـworkflow الحالي إصدار attestations يربط APK تشفيريًا بمرجع الكود. GitHub يشرح أن attestation يمكن أن يربط الملف بالـworkflow والـcommit عند إضافتها والتحقق منها. [[14](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)] [[16](https://docs.github.com/en/actions/concepts/security/artifact-attestations)]

### 5. لا أبدّل المحرك الآن؛ اختبر تحديث PDF.js قبل GeckoView

Tauri 2.13 أُعلن عنه في 7 ديسمبر 2026، لكن ملاحظاته تذكر إضافة حدث Android لإدارة دورة حياة Activity؛ لا تعرض إصلاحًا لمحرك التمرير أو استبدال Android WebView. المشروع يقفل Tauri 2.12.5 و`tauri-runtime-wry` 2.12.3 وWry 0.57.1؛ وطبقة Wry في Android تعتمد `android.webkit.WebView`. لذلك تحديث Tauri وحده لن يجعل التطبيق يستخدم محرك Gecko أو يضمّن Chromium أحدث من مزوّد الجهاز. [[17](https://v2.tauri.app/blog/tauri-2.13/)] [[18](https://github.com/tauri-apps/wry/blob/dev/src/android/kotlin/RustWebView.kt)] [[1](https://v2.tauri.app/reference/webview-versions)]

هناك تحديث أقرب للمشكلة من تبديل المحرك: إصدار PDF.js 6.5.438 المنشور في 1 نوفمبر 2026 يسجل نقل عمليات رسم canvas إلى worker، وتحسينات أداء/ذاكرة، وإصلاحًا بعنوان تجنب ظهور canvas فارغ عند توقف رسم worker. هذا يتصل مباشرة بأعراض البياض، لكنه لا يثبت أنه سيحسن هذا التطبيق: المشروع يستخدم 6.4.299، وقد تكون بعض مزايا الإصدار الجديد اختيارية أو غير مدعومة بالطريقة نفسها في WebView 114. ينبغي اختباره تجريبيًا مع ملفات PDF حقيقية قبل اعتماد التحديث. [[5](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438)] [[19](https://github.com/mozilla/pdf.js/blob/master/src/display/api.js)] [[20](https://github.com/mozilla/pdf.js/blob/master/web/pdf_rendering_queue.js)]

GeckoView بديل ممكن من حيث Android، لكنه ليس إعدادًا يمكن تغييره في Tauri. توثيق Mozilla يطلب دمج `GeckoRuntime` و`GeckoSession` وواجهة `GeckoView`، ولا يثبت توافق Tauri plugins أو جسر native الحالي. يوجد مشروع مجتمع كتجربة دمج، لكنه يذكر تعديلات على Activity والجسر وحجم الحزمة، وهي ملاحظات صاحب المشروع وليست ضمانًا رسميًا. لذلك قد يضيف تبديل المحرك مشاكل في الملفات المحلية والإضافات والتحديثات قبل أن يثبت تحسن التمرير. [[21](https://firefox-source-docs.mozilla.org/mobile/android/geckoview/consumer/geckoview-quick-start.html)] [[22](https://github.com/shittim-plana/tauri-geckoview-template)]

## التحليل

أقرب تفسير مدعوم ليس «PDF.js سيئ» ولا «GitHub بطيء»، بل أن التطبيق يعمل داخل WebView النظام ببيئة مختلفة عن متصفح Chrome، فوقه سياسة رسم Android خاصة. رقم Chromium 114 في تقرير التطبيق مهم لأنه يصف بيئة أقدم مما تعرضه لقطة Chrome، لكننا لا نعرف بعد اسم المزوّد الفعلي أو هل يمكن تحديثه على الجهاز. ويظل من الممكن أن تكون لقطة الويب قد التقطت صفحة من WebView مختلف/بيئة معاينة؛ حقل `web-preview` و`Linux` يمنع اعتماد رقم 155 كنسخة WebView على الجهاز.

في الوقت نفسه، التطبيق يعمل فعليًا بقرار جدولة أكثر تحفظًا على Android: خانة PDF واحدة بدل اثنتين، ورسم كامل يتوقف أثناء الحركة السريعة، والمعاينات تنتظر دورها. قياسات APK تقدم علامة أخرى على تكلفة الرسم: وسيط 55 ms للرaster، مع بعض مرات انتظار الطابور. هذه الأرقام لا تعزل محرك Chromium عن PDF.js، لكنها تجعل تكاليف الرسم والجدولة داخل التطبيق مرشحًا قويًا بجانب نسخة WebView. وأي اختبار يقارن Chrome وAPK دون ضبط هذه المتغيرات سيخلط تأثير المحرك بتأثير مسار الرسم.

أما القياس المعروض، فيفيد كإشارة أن السحب في APK أسوأ في العينة التي قستها، لكنه ليس كافيًا لتغيير المحرك. Android يوصي بتسجيل الإطارات المتعثرة وتتبع مراحلها؛ Macrobenchmark يسمح بتكرار نفس تفاعل المستخدم وقياس إطاراته بدل الاعتماد على ملاحظة عامة. الاختبار المفيد هنا ينبغي أن يثبت نفس الملف والتكبير والاتجاه والمدة وإعداد الشاشة والكاش، ويجمع تقرير التطبيق وtrace من Android في الجولة نفسها. [[12](https://developer.android.com/studio/profile/jank-detection)] [[13](https://developer.android.com/codelabs/android-macrobenchmark-inspect)]

## القيود

لم أصل إلى الجهاز أو APK المثبّت؛ لم أستطع قراءة مزوّد WebView النشط، سجل تحديثاته، أو SHA للملف الذي نزّلته. لقطات الأداء ليست متزامنة ولا تثبت تطابق الملف وحالة الشاشة والكاش، وملف الويب يقول `web-preview`/`Linux`. تقرير PDF يحتوي 31 حدث رسم مكتملًا فقط، وليس trace شاملًا لكل الإطارات. لذلك التقرير يحدد عوامل مرجحة وخطوات عزل، ولا يدّعي سببًا نهائيًا. كما أن المصادر الرسمية تصف قدرات WebView وطرق القياس، لكنها لا تقيس MatePad أو التطبيق نفسه.

## التوصيات

1. **تحقق من مزود WebView قبل تغيير المحرك.** من إعدادات المطور افحص «تنفيذ WebView» وإصدار الحزمة المحددة، أو أضف قراءة `getCurrentWebViewPackage()` إلى تقرير التشخيص بعد موافقتك. لا تثبّت APK WebView من مصدر غير رسمي؛ استخدم متجر/تحديثات الشركة المصنّعة المتاحة على جهازك. [[3](https://developer.android.com/reference/android/webkit/WebView#getCurrentWebViewPackage())] [[4](https://github.com/chromium/chromium/blob/main/android_webview/docs/webview-providers.md)] [[8](https://developer.android.com/guide/webapps/managing-webview)]
2. **تحقق من APK المثبّت.** من GitHub Actions سجّل اسم الـworkflow ورقم التشغيل والفرع وcommit SHA، ثم قارن SHA-256 المطبوع في سجل البناء. تأكد هل الملف Debug أم Release؛ الـworkflowان يختلفان في الافتراضي. هذه الخطوة تفرّق بين نسخة قديمة من الكود واختلاف بيئة WebView. [[14](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)] [[15](https://docs.github.com/en/actions/concepts/workflows-and-actions/workflow-artifacts)] [[16](https://docs.github.com/en/actions/concepts/security/artifact-attestations)]
3. **أعد القياس بمقارنة عادلة.** استخدم الملف نفسه ونفس التكبير والسحب المتصل لمدة 30 ثانية في كل تطبيق، كرر الاتجاهين عدة مرات، وثبّت وضع تردد الشاشة والطاقة والحرارة، وسجل حالة الكاش ونسخة WebView. كود القياس يعتبر المقارنة طويلة بما يكفي عند 30 ثانية و600 فاصل نشط على الأقل؛ الرقم الأقل يبقى مؤشرًا لا مقارنة. اجمع trace/Perfetto مع نتائج التطبيق لتحديد مرحلة الإطار المتأخرة. [[12](https://developer.android.com/studio/profile/jank-detection)] [[13](https://developer.android.com/codelabs/android-macrobenchmark-inspect)]
4. **اختبر PDF.js 6.5.438 منفصلًا قبل اعتماد أي تحديث.** ركّز على هل يقل blank-canvas وهل يتحسن زمن raster على WebView الفعلي، مع التحقق من توافق worker والملفات والـannotations. لا أرى مبررًا الآن لتبديل محرك Tauri إلى GeckoView؛ احتفظ به كخيار أخير إذا أثبت trace أن WebView نفسه هو عنق الزجاجة ولم تنجح تحديثات المزوّد وتحسين الرسم. [[5](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438)] [[21](https://firefox-source-docs.mozilla.org/mobile/android/geckoview/consumer/geckoview-quick-start.html)] [[22](https://github.com/shittim-plana/tauri-geckoview-template)]

**قرار التقرير:** لا تبديل محرك ولا إصدار APK جديد الآن. أحتاج أولًا اسم/إصدار WebView الفعلي وبيانات الـworkflow/الـcommit للـAPK الحالي؛ بعدهما يمكن تحديد هل التجربة التالية تحديث مزوّد WebView، أم اختبار PDF.js، أم تتبع أداء أعمق.

## المصادر

1. [Webview Versions | Tauri](https://v2.tauri.app/reference/webview-versions) — تاريخ النشر غير محدد؛ روجع في 2026-12-08, Tier 1
2. [WebView overview | Chrome for Developers](https://developer.chrome.com/docs/webview) — 2024-12-18 (updated), Tier 1
3. [WebView API reference: getCurrentWebViewPackage](https://developer.android.com/reference/android/webkit/WebView#getCurrentWebViewPackage()) — تاريخ النشر غير محدد؛ روجع في 2026-12-08, Tier 1
4. [WebView Providers | Chromium](https://github.com/chromium/chromium/blob/main/android_webview/docs/webview-providers.md) — 2026-04-14 (repository revision), Tier 1
5. [Release v6.5.438 | Mozilla PDF.js](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438) — 2026-11-01, Tier 1
6. [WebView Architecture | Chromium](https://chromium.googlesource.com/chromium/src/+/HEAD/android_webview/docs/architecture.md) — تاريخ النشر غير محدد؛ روجع في 2026-12-08, Tier 1
7. [Chrome Release Channels | Chromium](https://www.chromium.org/chrome-release-channels/) — تاريخ النشر غير محدد؛ روجع في 2026-12-08, Tier 1
8. [Manage WebView objects | Android Developers](https://developer.android.com/guide/webapps/managing-webview) — 2026-10-23 (updated), Tier 1
9. [Get features faster with Chrome's two-week release cycle | Chrome for Developers](https://developer.chrome.com/blog/chrome-two-week-release) — 2026-03-03, Tier 1
10. [Hardware acceleration | Android Developers](https://developer.android.com/develop/ui/views/graphics/hardware-accel) — تاريخ النشر غير محدد؛ روجع في 2026-12-08, Tier 1
11. [Manage and diagnose WebView memory | Android Developers](https://developer.android.com/develop/ui/views/layout/webapps/manage-webview-memory) — تاريخ النشر غير محدد؛ روجع في 2026-12-08, Tier 1
12. [UI jank detection | Android Studio](https://developer.android.com/studio/profile/jank-detection) — تاريخ النشر غير محدد؛ روجع في 2026-12-08, Tier 1
13. [Inspect app performance with Macrobenchmark | Android Developers](https://developer.android.com/codelabs/android-macrobenchmark-inspect) — تاريخ النشر غير محدد؛ روجع في 2026-12-08, Tier 1
14. [Manually running a workflow | GitHub Docs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow) — تاريخ النشر غير محدد؛ روجع في 2026-12-08, Tier 1
15. [Workflow artifacts | GitHub Docs](https://docs.github.com/en/actions/concepts/workflows-and-actions/workflow-artifacts) — تاريخ النشر غير محدد؛ روجع في 2026-12-08, Tier 1
16. [Artifact attestations | GitHub Docs](https://docs.github.com/en/actions/concepts/security/artifact-attestations) — تاريخ النشر غير محدد؛ روجع في 2026-12-08, Tier 1
17. [Announcing Tauri 2.13 | Tauri](https://v2.tauri.app/blog/tauri-2.13/) — 2026-12-07, Tier 1
18. [RustWebView.kt | Tauri Wry](https://github.com/tauri-apps/wry/blob/dev/src/android/kotlin/RustWebView.kt) — تاريخ النشر غير محدد؛ روجع في 2026-12-08, Tier 1
19. [PDF.js display API source](https://github.com/mozilla/pdf.js/blob/master/src/display/api.js) — تاريخ النشر غير محدد؛ روجع في 2026-12-08, Tier 1
20. [PDF.js rendering queue source](https://github.com/mozilla/pdf.js/blob/master/web/pdf_rendering_queue.js) — تاريخ النشر غير محدد؛ روجع في 2026-12-08, Tier 1
21. [Getting Started with GeckoView | Mozilla](https://firefox-source-docs.mozilla.org/mobile/android/geckoview/consumer/geckoview-quick-start.html) — تاريخ النشر غير محدد؛ روجع في 2026-12-08, Tier 1
22. [Tauri GeckoView template](https://github.com/shittim-plana/tauri-geckoview-template) — تاريخ النشر غير محدد؛ روجع في 2026-12-08, Tier 3
