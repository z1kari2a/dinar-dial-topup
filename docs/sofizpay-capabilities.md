# تحليل إمكانيات SofizPay API وخطة الدمج

تاريخ المراجعة: 2026-12-03. راجعت صفحات التوثيق العربية الثلاثين في خريطة الموقع، وصفحتي Webhooks وSandbox المرتبطتين من دليل SDK، وملفي `llms-full.txt` و`openapi.json` الرسميين. لم تُنفَّذ أي عملية شحن أو دفع أثناء التحليل.

## تنبيه مهم: نسختان مختلفتان في المصادر الرسمية

التوثيق العربي المتصفح يصف مسارات مثل `https://sofizpay.com/services/operation_post` والمفتاح `encrypted_sk`. ملف `openapi.json` و`llms-full.txt` يصفان Base URL آخر `https://api.sofizpay.com/v1` ومصادقة `X-API-Key` وحقولاً مختلفة. لا يجوز خلط النسختين. الدمج الحالي والتوسعة في هذه المرحلة يتبعان **التوثيق العربي الفعلي** المطابق للتكامل العامل في المشروع. مسارات OpenAPI الجديدة مدرجة أدناه وتحتاج تأكيداً من SofizPay قبل استعمالها.

## 1. Endpoints الموثقة في الصفحات العربية

| الخدمة | الطريقة والمسار | المصادقة والمدخلات الأساسية | الاستجابة/الملاحظات |
|---|---|---|---|
| شحن هاتف | `POST https://sofizpay.com/services/operation_post` | JSON: `encrypted_sk`, `phone`, `operator=mobilis/djezzy/ooredoo`, `amount`, `offer=prepaid/postpaid` | `status`, `message`, `operation_id`, `transaction_id`, `transaction_status` |
| شحن Idoom | `POST /services/operation_post` على المضيف نفسه | `phone` (10 أرقام 4G أو 9 ADSL)، `operator=idoom`, `amount`, `offer=IDOOM 4G {amount}` أو `IDOOM ADSL {amount}` | المبالغ: 500، 1000، 2000، 3000، 5000، 10000 دج |
| كتالوج الألعاب والتطبيقات | `GET https://sofizpay.com/services/get_products/` مع JSON Body | `encrypted_sk` مطلوب؛ `search` اختياري | بدون بحث: عائلات المنتجات. مع بحث: `name`, `price`, `operator`, `offer` |
| شراء لعبة/تطبيق | `POST /services/operation_post` | `encrypted_sk`, `operator` و`offer` من الكتالوج، `playerId`, `amount` | معرّف عملية ومعاملة؛ يجب مطابقة السعر والرمز مع الكتالوج |
| تفاصيل عملية | `GET https://sofizpay.com/operation-details/{operation_id}/?encrypted_sk=...` | `operation_id` في المسار و`encrypted_sk` في Query | تفاصيل وحالة العملية وسجل المزود |
| سجل العمليات | `GET https://sofizpay.com/services/operation-history/` | `encrypted_sk` مطلوب؛ `limit` و`offset` اختياريان | `operations`, `pagination.total_count/limit/offset/has_more` |
| جلب فاتورة حية | `POST https://epay.sofizpay.com/api/operations/fetch/{service}/` | `service=sonelgaz/idoom/ade/seaal`؛ `encrypted_sk` مشفر RSA-OAEP SHA-256؛ حقول المرجع أدناه | `bills[]` مع المبلغ والرقم و`ebb` و`customer_num` |
| حفظ بيانات فاتورة | `POST https://epay.sofizpay.com/api/operations/facture-data/` | `encrypted_sk`, `facture_number`, `bill_number`, `ebb`, `customer_number` | مرحلة تسبق التسديد وفق الدليل |
| مفتاح تشفير الفواتير | `GET https://epay.sofizpay.com/api/operations/public-key/` | عام | مفتاح RSA العام؛ المفتاح نفسه منشور في صفحة الفواتير |
| تسديد فاتورة | `POST /services/operation_post` | `encrypted_sk`, `amount`, `operator`, `offer` وحقول المزود أدناه | `operation_id`, `transaction_id`, `transaction_status` |
| إنشاء CIB/الذهبية | `GET https://sofizpay.com/make-cib-transaction/` | `account`, `amount`, `full_name`, `phone`, `email`, `redirect`؛ واختيارياً `return_url`, `webhook_url`, `invoice_id`, `language`, `memo`, `keep_return_url` | `payment_url`, `transaction_id`, `cib_transaction_id`, `status=pending_user_transfer_start` |
| فحص CIB/الذهبية | `GET https://sofizpay.com/cib-transaction-check/?order_number=...` | `order_number` | `orderStatus`, `Amount`, `destination_account` وأكواد البنك |
| فحص Sandbox | `GET https://sofizpay.com/sandbox/cib-transaction-check/?order_number=...` | `order_number` | مثال الصفحة يعرض أيضاً مسار الإنتاج؛ سلوك المسارين يحتاج اختبار Sandbox |
| Webhook CIB/الذهبية | POST يرسله SofizPay إلى `webhook_url` | JSON `cib.payment.updated` وتوقيع `signature` RSA PKCS#1 v1.5 SHA-256 | `payment_status=success` و`order_status=2` معاً شرط الدفع |
| إنشاء فاتورة تاجر | `POST https://sofizpay.com/merchant/invoices/create/` | `encrypted_sk`, `amount`؛ `items`, `existing_item_ids`, `status` اختيارية | كائن `invoice` وعناصره |
| تحديث فاتورة تاجر | `POST https://sofizpay.com/merchant/invoices/update/` | `encrypted_sk`, `invoice_id` وحقول الإضافة/الحذف/التحديث | تحديث العناصر والحالة |
| قائمة فواتير التاجر | `GET https://sofizpay.com/merchant/invoices/` | `encrypted_sk`؛ التوثيق يذكر فلترة وترقيمًا دون أسماء معاملات | أسماء معاملات الفلترة **تحتاج تأكيداً من SofizPay** |
| إنشاء عناصر تاجر | `POST https://sofizpay.com/merchant/items/` | `encrypted_sk`, `items[]`؛ `invoice_id` اختياري | عناصر بمعرفات وحالة `active` |
| تحديث عنصر تاجر | `PATCH https://sofizpay.com/merchant/items/` | `encrypted_sk`, `item_id` وحقول التعديل | العنصر المحدّث |
| قائمة عناصر التاجر | `GET https://sofizpay.com/merchant/items/` | `encrypted_sk`؛ فلترة وترقيم مذكوران دون أسماء معاملات | أسماء معاملات الفلترة **تحتاج تأكيداً من SofizPay** |
| رابط دفع | `GET https://sofizpay.com/create-payment-link/` | Query: `account`, `amount`, `memo`, `return_url` | رابط يُنشأ محلياً بالصيغة الموثقة |
| QR دفع | ليس Endpoint | `publicKey&a=amount&dt=memo` | يولَّد بأي مكتبة QR؛ `dt` اختياري |

### حقول الفواتير حسب المزود

| المزود | الاستعلام | التسديد (`operation_post`) |
|---|---|---|
| سونلغاز | `customer_num` (11 خانة)؛ `bill_number`, `ebb` اختياريان | `operator=sonelgaz`, `offer=sonelgaz`, `bill`, `ebb`, `customerId`, `customernumber` |
| اتصالات الجزائر | `nd` | `operator=AT`, `offer=AT`, `amount`, `montant`, `phone`, `bill`, `bill_number`, `memo=00:{nd}` |
| ADE | `c_paiement` | `operator=ade`, `offer=ade`, `bill`, `c_paiement`, `customerId` |
| SEAAL | `customer_num` | `operator=seaal`, `offer=SEAAL`, `phone`, `bill`, `memo=00:{num}` |

## 2. مسارات OpenAPI المنشورة — تحتاج تأكيداً من SofizPay

Base URL المعلن: `https://api.sofizpay.com/v1`، ومصادقة `X-API-Key`. هذه المسارات لا تطابق التوثيق العربي العامل ولم تُستعمل:

- `POST /recharge/phone`: `phone_number`, `operator`, `amount`.
- `POST /recharge/internet`: `subscription_number`, `provider`, `package_id` (يضيف `djaweb`).
- `POST /recharge/game`: `game_id`, `product_id`, `player_id` (يذكر `codm` في النص الكامل).
- `POST /cib/transaction`: `amount`, `currency`, `order_id`, `return_url`, `description`.
- `POST /cib/transaction/check`: `order_id`.
- `POST /bills/pay`: `bill_type`, `reference`, `amount`.
- `GET /operations/{operationId}` و`GET /operations` مع `page`, `per_page`, `type`, `from`, `to`.
- `GET /products` مع `category` اختياري.
- `GET/POST /merchant/invoices` بمخطط `title`, `amount`, `currency`, `description`.

لا يعلن OpenAPI أي Webhooks ولا يغطي عناصر التاجر أو تحديث الفواتير أو رابط الدفع أو QR. لذلك لا يُعد وحده مرجعاً كاملاً.

## 3. الحالات والأخطاء

- عمليات الخدمات: `Pending`, `Processing`, `Completed`, `Failed`. داخلياً نضيف `Unknown` عند المهلة أو الرد غير الحاسم. نجاح HTTP أو `transaction_status=confirmed` في رد الإرسال لا يكفي وحده لسياسة المشروع؛ تُقرأ التفاصيل قبل التأكيد النهائي.
- CIB/الذهبية: الإنشاء يبدأ `pending_user_transfer_start`. `order_status=2` وحده مع `payment_status=success` يعني دفعاً مؤكداً. الحالة 6 مثال رفض، و3 مثال مهلة Sandbox. أي قيمة أخرى لا تبرر تسليم خدمة.
- فواتير التاجر: `PENDING`, `PAID`, `CANCELLED`.
- أخطاء موثقة: 400 JSON غير صالح، `encrypted_sk` مفقود، مفتاح غير صالح أو صيغته غير صحيحة، معاملات مفقودة/غير صالحة؛ 404 عنصر/فاتورة أو معاملة غير موجودة؛ 500 خطأ المزود. لا يوجد فهرس شامل لرموز الأخطاء **ويحتاج تأكيداً من SofizPay**.
- CIB: `errorCode=0` و`actionCode=0` و`respCode=00` أمثلة نجاح؛ 116 و51 مثالا عدم كفاية الرصيد؛ OTP الصحيح في Sandbox هو `123456`. لا تُعتمد هذه الأمثلة منفردة بدل `orderStatus=2` والمبلغ والحساب المستلم.
- Webhooks موثقة لـ CIB/الذهبية فقط. لا يوجد في الصفحات المقروءة Webhook عام لشحن الهاتف أو Idoom أو الألعاب أو الفواتير.

## 4. التصنيف حسب الأولوية والحالة

| الأولوية | الإمكانيات | الوضع قبل هذه التوسعة |
|---|---|---|
| P1 | الهاتف، Idoom، تنفيذ موحد، التفاصيل، السجل، حالات موحدة، منع التكرار، تسجيل آمن، مصالحة | مدمج؛ قيود العمليات كانت تحتاج تعميمها للألعاب والفواتير |
| P2 | الألعاب والتطبيقات، الفواتير، CIB/الذهبية، Webhooks، رابط الدفع | الكتالوج للقراءة فقط؛ الباقي غير مدمج |
| P3 | عناصر وفواتير التاجر، QR، تفعيل الخدمات، الإحصاءات، مراقبة Webhooks والتنبيهات | غير مدمج |
| P4 | التحقق التلقائي، منع التكرار، المصالحة، معالجة المهلة، حدود الطلبات، تقليل الطلبات | أساسها موجود؛ تحتاج تغطية الاختبارات والخدمات الجديدة |
| SDK فقط | رصيد DZT، إرسال DZT، البحث بـ Memo/Hash، البث اللحظي | وظائف SDK موثقة بلا REST مستقل واضح؛ **تحتاج تأكيداً من SofizPay** قبل إضافتها |

## 5. معلومات مطلوبة من SofizPay

1. هل `api.sofizpay.com/v1` و`X-API-Key` جيل جديد متاح لحسابنا، أم أن `sofizpay.com/services/*` هو المسار المعتمد؟ وهل يوجد Base URL منفصل لـ Sandbox؟
2. هل يوجد Endpoint REST موثق لرصيد المحفظة والسحب والتحويل، أم أن هذه الوظائف حصرية بـ SDK؟
3. أسماء معاملات فلترة وترقيم `GET /merchant/invoices/` و`GET /merchant/items/`، ومخطط الاستجابة الكامل.
4. فهرس رموز الأخطاء والحالات الكاملة لكل خدمة، وسياسة إعادة المحاولة وحدود المعدل الرسمية.
5. هل تصل Webhooks لخدمات غير CIB/الذهبية؟ وما سياسة إعادة إرسال Webhook ومدة انتهاء صلاحيته؟
6. تأكيد حقول `keep_return_url` وسلوك `redirect=no` ومسار إنشاء Sandbox، لأن بعض أوصافها وردت بصياغة متعارضة.

## 6. استثناء صريح من المستخدم

- ممنوع إضافة شعار SofizPay إلى الموقع.
- ممنوع دمج أو عرض الدفع بواسطة CIB أو الذهبية. معلوماتها أعلاه موثقة للتحليل فقط، ولن تتحول إلى واجهة أو عمليات تنفيذية.

## 7. قواعد الدمج الملزمة

- كل المفاتيح السرية على الخادم ومشفرة؛ المفتاح العام وحده قابل للعرض.
- حجز UUID داخلي قبل أي طلب منفّذ، وعدم إعادة POST عند النتيجة الغامضة.
- إعادة قراءة الكتالوج/الفاتورة على الخادم قبل الشراء لمنع تعديل السعر من المتصفح.
- لا نجاح مالي دون تفاصيل العملية؛ لا دفع CIB دون توقيع صحيح أو فحص مستقل، مع `order_status=2` والمبلغ والحساب المطابقين.
- Webhook قابل للتكرار، وتحديث الرصيد ذري ومرة واحدة فقط.
- الاختبارات الآلية وSandbox فقط؛ لا شحن حقيقي دون موافقة صريحة من المستخدم.
