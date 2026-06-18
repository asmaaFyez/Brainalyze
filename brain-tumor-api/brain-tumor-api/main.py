import io
from fastapi import FastAPI, File, UploadFile, HTTPException, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from PIL import Image

from predictor import TumorPredictor

# إنشاء تطبيق FastAPI مع توثيق مخصص باللغة العربية والإنجليزية
app = FastAPI(
    title="Brain Tumor Classification API",
    description=(
        "واجهة برمجة تطبيقات (API) لتصنيف أورام الدماغ من صور الرنين المغناطيسي (MRI) "
        "باستخدام نموذج الذكاء الاصطناعي المدرب **EfficientNetB3**.\n\n"
        "### الفئات المدعومة (Classes):\n"
        "- **Glioma** (ورم دبقي)\n"
        "- **Meningioma** (ورم سحائي)\n"
        "- **Pituitary** (ورم نخامي)\n"
        "- **No Tumor** (سليم / خالي من الأورام)\n\n"
        "### طريقة الاستخدام:\n"
        "قم بإرسال طلب POST إلى رابط `/predict` مرفقاً معه ملف الصورة."
    ),
    version="1.0.0"
)

# تفعيل CORS (سماح بالاتصال من أي منصة أو واجهة أمامية)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # يمكنك تقييد هذا النطاق لاحقاً لحماية السيرفر
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# تهيئة المصنف (سيحاول تلقائياً تحميل الملف model.h5)
predictor = None

@app.on_event("startup")
def startup_event():
    global predictor
    # سيقوم بالبحث عن نموذج model.h5 في مجلد model أو المجلد الرئيسي
    predictor = TumorPredictor()

@app.get("/", include_in_schema=False)
def root():
    # توجيه المستخدم تلقائياً إلى صفحة Swagger التفاعلية لتجربة الـ API
    return RedirectResponse(url="/docs")

@app.get("/health", tags=["System Health"])
def health_check():
    """
    فحص حالة الخادم ومعرفة ما إذا كان النموذج الحقيقي محملًا أم يعمل في وضع المحاكاة.
    """
    if predictor is None:
        return {"status": "initializing"}
        
    return {
        "status": "healthy",
        "model_loaded": predictor.model_loaded,
        "model_file": predictor.model_name,
        "model_path": predictor.model_path if predictor.model_loaded else None,
        "supported_classes": predictor.classes,
        "inference_engine": "TensorFlow/Keras" if predictor.model_loaded else "Simulated Fallback"
    }

@app.post("/predict", tags=["Classification"])
async def predict_tumor(
    file: UploadFile = File(...),
    patient_name: str = Form(...),
    patient_id: str = Form(...),
    scan_date: str = Form(...)
):
    """
    استقبال صورة رنين مغناطيسي وتصنيفها مع بيانات المريض:
    - **file**: ملف الصورة المرفوع (JPG, PNG, WEBP, etc.)
    - **patient_name**: اسم المريض الكامل
    - **patient_id**: الرقم التعريفي للمريض
    - **scan_date**: تاريخ إجراء الأشعة
    """
    # 1. التحقق من أن الملف المرفوع هو صورة
    if not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=400,
            detail="الملف المرفوع ليس صورة صالحة. يرجى رفع ملف بصيغة صورة (image/*)."
        )
        
    try:
        # 2. قراءة محتوى الملف وتحويله إلى كائن PIL Image
        image_data = await file.read()
        image = Image.open(io.BytesIO(image_data))
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"فشل في معالجة وقراءة الصورة: {str(e)}"
        )
        
    try:
        # 3. تشغيل التنبؤ
        prediction_result = predictor.predict(image)
        return {
            "success": True,
            "patient_info": {
                "name": patient_name,
                "id": patient_id,
                "scan_date": scan_date,
                "scan_type": "MRI T1-weighted"
            },
            "prediction": {
                "tumor_type": prediction_result["predicted_class"],
                "classification": prediction_result["classification"],
                "confidence": prediction_result["confidence"],
                "probability_of_presence": prediction_result["probability_of_presence"],
                "probabilities": prediction_result["confidence_details"]
            },
            "metrics": prediction_result["metrics"],
            "engine": prediction_result["model_status"]
        }
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"حدث خطأ أثناء إجراء عملية التصنيف: {str(e)}"
        )
