import React, { useState } from 'react';
import './AnalysisResults.css';

const AnalysisResults = () => {
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [doctorNotes, setDoctorNotes] = useState('');

  // بيانات المريض الافتراضية (يمكنك ربطها بنظام قاعدة البيانات لديك لاحقاً)
  const [patientInfo, setPatientInfo] = useState({
    name: 'Sarah Johnson',
    patientId: 'BRN-2024-001',
    scanDate: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
    scanType: 'MRI T1-weighted'
  });

  // معالجة اختيار الملف
  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setResult(null); // إعادة تعيين النتيجة السابقة
      setError(null);
    }
  };

  // إرسال الصورة إلى FastAPI
  const handleAnalyze = async () => {
    if (!selectedFile) {
      setError('يرجى اختيار صورة رنين مغناطيسي أولاً.');
      return;
    }

    setLoading(true);
    setError(null);

    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      // إرسال الطلب لـ FastAPI المحلي
      const response = await fetch('http://127.0.0.1:8000/predict', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'حدث خطأ أثناء تحليل الصورة في السيرفر.');
      }

      const data = await response.json();
      
      // استقبال النتيجة بنجاح وتخزينها
      setResult(data);
    } catch (err) {
      console.error(err);
      setError(err.message || 'فشل الاتصال بالسيرفر. تأكد من تشغيل FastAPI.');
    } finally {
      setLoading(false);
    }
  };

  // دالة تصنيف طبيعة الورم (حميد أو خبيث) بناءً على نوع الورم المكتشف
  const getTumorClassification = (prediction) => {
    if (prediction === 'Glioma') {
      return { type: 'Malignant (خبيث)', className: 'status-malignant' };
    } else if (prediction === 'Meningioma' || prediction === 'Pituitary') {
      return { type: 'Benign (حميد)', className: 'status-benign' };
    }
    return { type: 'Normal (سليم)', className: 'status-normal' };
  };

  return (
    <div className="analysis-container">
      {/* رأس الصفحة */}
      <header className="analysis-header">
        <div className="logo-container">
          <span className="logo-icon">🧠</span>
          <span className="logo-text">Brainalyze</span>
        </div>
        <nav className="nav-menu">
          <a href="#home">Home</a>
          <a href="#about">About</a>
          <a href="#diagnosis">Diagnosis</a>
          <a href="#results" className="active">Results</a>
          <a href="#contact">Contact Us</a>
        </nav>
        <div className="user-profile"></div>
      </header>

      {/* المحتوى الرئيسي */}
      <main className="analysis-main">
        <h1 className="main-title">Analysis Results</h1>
        <p className="main-subtitle">Comprehensive brain scan analysis completed</p>

        {/* قسم رفع الصور والتجربة */}
        <section className="upload-section card">
          <h3>Upload MRI Scan for AI Analysis</h3>
          <div className="upload-controls">
            <input 
              type="file" 
              accept="image/*" 
              id="mri-upload" 
              onChange={handleFileChange} 
              style={{ display: 'none' }} 
            />
            <label htmlFor="mri-upload" className="btn btn-secondary">
              📁 Choose MRI Image
            </label>
            <button 
              onClick={handleAnalyze} 
              disabled={loading || !selectedFile} 
              className="btn btn-primary"
            >
              {loading ? 'Analyzing...' : '⚡ Run AI Analysis'}
            </button>
          </div>
          {previewUrl && (
            <div className="image-preview-container">
              <img src={previewUrl} alt="MRI Preview" className="mri-preview" />
              {loading && <div className="scanning-line"></div>}
            </div>
          )}
          {error && <div className="alert alert-error">{error}</div>}
        </section>

        {/* عرض النتائج في حال نجاح التحليل */}
        {result && (
          <>
            {/* قسم نتيجة التحليل */}
            <section className="outcome-section card">
              <div className="outcome-header">
                <h4>Analysis Outcome</h4>
                <span className={`priority-badge ${result.prediction !== 'No Tumor' ? 'priority-high' : 'priority-low'}`}>
                  {result.prediction !== 'No Tumor' ? 'High Priority' : 'Normal'}
                </span>
              </div>

              <div className="outcome-body">
                {result.prediction !== 'No Tumor' ? (
                  // في حال تم اكتشاف ورم
                  <div className="tumor-detected-content">
                    <div className="warning-icon-wrapper">⚠️</div>
                    <h2 className="outcome-title text-danger">Tumor Detected</h2>
                    <div className="outcome-details">
                      <p>Tumor Type: <strong>{result.prediction}</strong></p>
                      <p>
                        Classification:{' '}
                        <strong className={getTumorClassification(result.prediction).className}>
                          {getTumorClassification(result.prediction).type}
                        </strong>
                      </p>
                      <p>AI Confidence Score: <strong>{(result.confidence * 100).toFixed(2)}%</strong></p>
                    </div>
                    <div className="danger-banner">
                      🚫 Immediate consultation with a neurologist is recommended
                    </div>
                  </div>
                ) : (
                  // في حال سلامة الفحص
                  <div className="no-tumor-content">
                    <div className="success-icon-wrapper">✅</div>
                    <h2 className="outcome-title text-success">No Tumor Detected</h2>
                    <div className="outcome-details">
                      <p>Classification: <strong className="status-normal">Normal (خالي من الأورام)</strong></p>
                      <p>AI Confidence Score: <strong>{(result.confidence * 100).toFixed(2)}%</strong></p>
                    </div>
                    <div className="success-banner">
                      🟢 No immediate action required. Regular screening is advised.
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* قسم معلومات المريض والمصادقة الطبية */}
            <div className="info-grid">
              {/* بطاقة معلومات المريض */}
              <section className="patient-info-card card">
                <h4>👤 Patient Information</h4>
                <div className="info-list">
                  <div className="info-item">
                    <span className="info-label">Name:</span>
                    <span className="info-value">{patientInfo.name}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Patient ID:</span>
                    <span className="info-value">{patientInfo.patientId}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Scan Date:</span>
                    <span className="info-value">{patientInfo.scanDate}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Scan Type:</span>
                    <span className="info-value">{patientInfo.scanType}</span>
                  </div>
                </div>
              </section>

              {/* بطاقة المصادقة الطبية للطبيب */}
              <section className="clinical-validation-card card">
                <h4>🩺 Doctor's Clinical Validation</h4>
                <textarea
                  placeholder="Enter clinical observations, confirm AI findings, or recommend further tests... Example: Reviewed AI analysis results - Confirmed abnormal tissue detected - Patient presents no concerning symptoms - Recommend routine follow-up in 12 months."
                  value={doctorNotes}
                  onChange={(e) => setDoctorNotes(e.target.value)}
                  className="clinical-textarea"
                />
                <div className="validation-buttons">
                  <button className="btn btn-outline">📥 Export as PDF</button>
                  <button className="btn btn-primary" onClick={() => alert('تم حفظ التقرير والمصادقة عليه بنجاح!')}>
                    💾 Save & Finalize Report
                  </button>
                </div>
              </section>
            </div>
          </>
        )}
      </main>

      {/* تذييل الصفحة */}
      <footer className="analysis-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <span className="logo-icon">🧠</span>
            <span className="logo-text">Brainalyze</span>
            <p>Revolutionizing medical diagnostics with AI-powered brain tumor detection, empowering healthcare professionals worldwide.</p>
          </div>
          <div className="footer-links">
            <h5>Quick Links</h5>
            <a href="#home">Home</a>
            <a href="#about">About Us</a>
            <a href="#diagnosis">Diagnosis</a>
            <a href="#contact">Contact Us</a>
          </div>
          <div className="footer-contact">
            <h5>Contact</h5>
            <p>📧 contact@brainalyze.com</p>
            <p>📞 +201023456789</p>
            <p>📍 Cairo, Egypt</p>
          </div>
        </div>
        <div className="footer-disclaimer">
          Product Disclaimer: This AI analysis is intended for screening and diagnostic assistance only. All results must be reviewed and validated by qualified medical professionals. This tool is not a substitute for professional medical judgement.
        </div>
      </footer>
    </div>
  );
};

export default AnalysisResults;
