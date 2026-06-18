# استخدام إصدار بايثون 3.12 الخفيف كقاعدة للتشغيل
FROM python:3.12-slim

# تحديد مجلد العمل داخل الحاوية
WORKDIR /app

# نسخ ملف المكتبات وتثبيتها
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# نسخ باقي ملفات المشروع إلى الحاوية
COPY . .

# التنبيه: Hugging Face يتطلب تشغيل الحاويات على المنفذ 7860 حصراً
EXPOSE 7860

# تشغيل خادم uvicorn على المنفذ 7860
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "7860"]
