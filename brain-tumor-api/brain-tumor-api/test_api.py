import os
import sys
import io
import time
from PIL import Image

# سنحاول استيراد مكتبة requests لتنفيذ الطلبات
try:
    import requests
except ImportError:
    print("[!] مكتبة 'requests' غير مثبتة. يرجى تثبيتها لتشغيل هذا السكربت:")
    print("pip install requests")
    sys.exit(1)

# عنوان الـ API المحلي الافتراضي
API_URL = "http://127.0.0.1:8000"

def test_health():
    """فحص صحة اتصال السيرفر ومعلومات النموذج"""
    print("\n[1] جاري فحص حالة اتصال الـ API...")
    try:
        response = requests.get(f"{API_URL}/health")
        if response.status_code == 200:
            data = response.json()
            print("[+] تم الاتصال بالـ API بنجاح!")
            print(f"    - حالة السيرفر: {data.get('status')}")
            print(f"    - حالة تحميل النموذج: {data.get('model_loaded')}")
            print(f"    - محرك التنبؤ المستخدم: {data.get('inference_engine')}")
            print(f"    - الفئات المدعومة: {data.get('supported_classes')}")
            return data.get('model_loaded')
        else:
            print(f"[!] خطأ في الاستجابة: {response.status_code} - {response.text}")
            return False
    except requests.exceptions.ConnectionError:
        print(f"[!] فشل الاتصال بالخادم. تأكد من تشغيل FastAPI على الرابط: {API_URL}")
        print("    لتشغيل السيرفر، اكتب: uvicorn main:app --reload")
        sys.exit(1)

def test_prediction(image_path=None):
    """إرسال صورة للتنبؤ بها وطباعة النتيجة"""
    print("\n[2] جاري فحص عملية التصنيف...")
    
    # 1. إعداد صورة للتجربة إذا لم يحدد المستخدم مسار صورة حقيقية
    temp_created = False
    if not image_path:
        image_path = "temp_test_mri.png"
        print(f"[*] لم يتم تحديد مسار صورة حقيقية. جاري إنشاء صورة تجريبية فارغة (300x300)...")
        # إنشاء صورة بيضاء 300x300 لحجم EfficientNetB3 الافتراضي
        img = Image.new("RGB", (300, 300), color="gray")
        img.save(image_path)
        temp_created = True

    if not os.path.exists(image_path):
        print(f"[!] لم يتم العثور على الصورة في المسار المحدد: {image_path}")
        return

    # 2. إرسال الصورة في طلب POST إلى السيرفر مع بيانات المريض
    print(f"[*] جاري إرسال الصورة '{image_path}' إلى الـ API...")
    start_time = time.time()
    try:
        # بيانات المريض الافتراضية للاختبار
        patient_data = {
            "patient_name": "Sarah Johnson",
            "patient_id": "BRN-2024-001",
            "scan_date": "March 15, 2024"
        }
        with open(image_path, "rb") as f:
            files = {"file": (os.path.basename(image_path), f, "image/png")}
            response = requests.post(f"{API_URL}/predict", files=files, data=patient_data)
            
        elapsed_time = time.time() - start_time
        
        if response.status_code == 200:
            result = response.json()
            p_info = result.get('patient_info', {})
            pred = result.get('prediction', {})
            metrics = result.get('metrics', {})
            
            print("[+] تم التنبؤ بنجاح!")
            print(f"    - زمن الاستجابة: {elapsed_time:.3f} ثانية")
            print(f"    - بيانات المريض: {p_info.get('name')} (ID: {p_info.get('id')}) - تاريخ الفحص: {p_info.get('scan_date')}")
            print(f"    - نوع الورم (Tumor Type): {pred.get('tumor_type')}")
            print(f"    - التصنيف الطبي (Classification): {pred.get('classification')}")
            print(f"    - نسبة الثقة بالنوع (Confidence): {pred.get('confidence') * 100:.2f}%")
            print(f"    - احتمالية وجود ورم (Probability of Presence): {pred.get('probability_of_presence') * 100:.2f}%")
            print(f"    - معايير دقة النظام (Metrics):")
            print(f"        * الحساسية (Sensitivity): {metrics.get('sensitivity')}")
            print(f"        * الخصوصية (Specificity): {metrics.get('specificity')}")
            print(f"    - وضع التشغيل الفعلي: {result.get('engine')}")
        else:
            print(f"[!] فشل التنبؤ. رمز الخطأ: {response.status_code}")
            print(f"    - التفاصيل: {response.text}")
            
    except Exception as e:
        print(f"[!] حدث خطأ أثناء إرسال الطلب: {str(e)}")
    finally:
        # حذف الصورة المؤقتة إذا تم إنشاؤها
        if temp_created and os.path.exists(image_path):
            try:
                os.remove(image_path)
            except Exception:
                pass

if __name__ == "__main__":
    print("==================================================")
    print("    سكربت اختبار واجهة برمجة تطبيقات تصنيف الأورام  ")
    print("==================================================")
    
    # 1. اختبار الـ Health Check
    model_loaded = test_health()
    
    # 2. إذا حدد المستخدم مسار صورة في الطرفية، نستخدمها، وإلا نستخدم صورة وهمية للتجربة
    custom_image = sys.argv[1] if len(sys.argv) > 1 else None
    
    # 3. اختبار التنبؤ
    test_prediction(custom_image)
    print("\n==================================================")
