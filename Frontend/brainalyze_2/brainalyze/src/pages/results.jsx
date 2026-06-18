import React, { useState, useEffect } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import { Mail, Phone, MapPin } from "lucide-react";

import Swal from "sweetalert2";

export default function Results() {
  const location = useLocation();
  const navigate = useNavigate();

  const [status, setStatus] = useState("loading");
  const [resultData, setResultData] = useState(null);
  const [clinicalNotes, setClinicalNotes] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  // ================= CHATBOT STATE =================
  const [chatMessages, setChatMessages] = useState([
    {
      role: "assistant",
      text: "Hello Doctor! I'm your AI medical assistant. I can help you interpret scan results and answer your clinical questions about this case."
    }
  ]);
  const [chatInput, setChatInput] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);
  const chatEndRef = React.useRef(null);

  const analysisId =
    location.state?.analysisId ||
    localStorage.getItem("analysisId") ||
    null;

  const patientId =
    location.state?.patientId ||
    localStorage.getItem("patientId") ||
    "N/A";

  const patientName =
    location.state?.patientName ||
    localStorage.getItem("patientName") ||
    "N/A";

  useEffect(() => {
    const savedResult = localStorage.getItem("resultData");

    const dataFromNav =
      location.state?.resultData ||
      (savedResult ? JSON.parse(savedResult) : null);

    if (!dataFromNav) {
      setStatus("failed");
      return;
    }

    const root = dataFromNav.data || dataFromNav.result || dataFromNav;

    const tumorType =
      root.tumorType ||
      root.tumor_type ||
      root.label ||
      root.TumorType ||
      "";

    const rawConfidence = root.confidence ?? root.Confidence ?? 0;
    const confidence =
      typeof rawConfidence === "string"
        ? parseFloat(rawConfidence) || 0
        : rawConfidence;

    const normalizedType = String(tumorType).toLowerCase().trim();
    const normalizedClass = String(root.classification || root.Classification || "").toLowerCase().trim();

    const hasNoTumorKeywords = (str) => {
      return (
        str === "" ||
        str === "n/a" ||
        str.includes("no tumor") ||
        str.includes("no_tumor") ||
        str.includes("none") ||
        str.includes("healthy") ||
        str.includes("normal") ||
        str.includes("negative")
      );
    };

    const isTumor =
      (!hasNoTumorKeywords(normalizedType)) ||
      (normalizedClass !== "" && !hasNoTumorKeywords(normalizedClass));

    let displayProbability = "0.0";
    if (confidence > 0) {
      displayProbability = confidence <= 1 ? (confidence * 100).toFixed(1) : confidence.toFixed(1);
    }

    const formatted = {
      patient_name: patientName,
      patient_id: patientId,
      scan_date: root.scan_date || new Date().toLocaleDateString(),
      detectionProbability: displayProbability,
      probability: displayProbability,
      tumor_type: tumorType || "N/A",
      classification: root.classification || root.Classification || "N/A",
      tumorImageUrl:
        root.tumorImagePath ||
        root.TumorImagePath ||
        root.tumorImageUrl ||
        root.TumorImageUrl ||
        "",
      sensitivity: root.sensitivity || null,
      specificity: root.specificity || null,
      result: isTumor ? "tumor" : "no_tumor",
    };

    setResultData(formatted);
    setStatus(formatted.result);

    localStorage.setItem("resultData", JSON.stringify(dataFromNav));

    // ── Auto-save every result to analysisHistory so the chatbot always sees all cases ──
    try {
      const historyRaw = localStorage.getItem("analysisHistory");
      const history = historyRaw ? JSON.parse(historyRaw) : [];

      // Use analysisId or a combo of patient+date as a unique key to avoid duplicates
      const uniqueKey = `${patientName}_${patientId}_${formatted.scan_date}`;
      const alreadyExists = history.some((h) => h.uniqueKey === uniqueKey);

      if (!alreadyExists) {
        history.push({
          uniqueKey,
          patientName: patientName,
          patientId: patientId,
          scanDate: formatted.scan_date,
          tumorType: formatted.tumor_type,
          classification: formatted.classification,
          confidence: formatted.detectionProbability,
          result: isTumor ? "tumor" : "no_tumor",
          savedAt: new Date().toISOString(),
        });
        localStorage.setItem("analysisHistory", JSON.stringify(history));
      }
    } catch (e) {
      console.error("Error auto-saving to analysisHistory", e);
    }

    // Load notes if they already exist in savedReports for this patient
    try {
      const savedReportsRaw = localStorage.getItem("savedReports");
      const savedReports = savedReportsRaw ? JSON.parse(savedReportsRaw) : [];
      const currentReport = savedReports.find(
        (r) =>
          r.patientName === patientName &&
          r.patientId === patientId &&
          r.scanDate === formatted.scan_date
      );
      if (currentReport && currentReport.notes) {
        setClinicalNotes(currentReport.notes);
      }
    } catch (e) {
      console.error("Error loading saved notes", e);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ================= AUTO-SAVE CLINICAL NOTES =================
  useEffect(() => {
    if (!resultData) return;

    try {
      const savedReportsRaw = localStorage.getItem("savedReports") || "[]";
      let savedReports = JSON.parse(savedReportsRaw);

      const existingIdx = savedReports.findIndex(
        (r) =>
          r.patientName === resultData.patient_name &&
          r.patientId === resultData.patient_id &&
          r.scanDate === resultData.scan_date
      );

      if (existingIdx > -1) {
        savedReports[existingIdx].notes = clinicalNotes;
      } else {
        savedReports.push({
          analysisId: resultData.analysisId || `analysis-${Date.now()}`,
          patientId: resultData.patient_id,
          patientName: resultData.patient_name,
          scanDate: resultData.scan_date,
          tumorType: resultData.tumor_type,
          classification: resultData.classification,
          confidence: resultData.probability || resultData.detectionProbability,
          notes: clinicalNotes,
          savedAt: new Date().toISOString(),
        });
      }

      localStorage.setItem("savedReports", JSON.stringify(savedReports));
    } catch (e) {
      console.error("Auto-saving clinical notes failed", e);
    }
  }, [clinicalNotes, resultData]);


  // ================= CHATBOT HANDLER =================

  // Detect if the message is Arabic
  const isArabic = (text) => /[\u0621-\u064A]/.test(text);

  const handleSendChat = async () => {
    if (!chatInput.trim() || isChatLoading) return;

    const userMsg = chatInput.trim();
    setChatInput("");
    setChatMessages(prev => [...prev, { role: "user", text: userMsg }]);
    setIsChatLoading(true);

    const arabic = isArabic(userMsg);

    // Build a unified all-results list: current patient FIRST, then ALL history + saved reports
    let allResultsList = "";
    let allResultsTable = "";
    try {
      // Read from BOTH sources: analysisHistory (auto-saved) + savedReports (manually saved)
      const historyRaw = localStorage.getItem("analysisHistory");
      const savedReportsRaw = localStorage.getItem("savedReports");
      const analysisHistory = historyRaw ? JSON.parse(historyRaw) : [];
      const savedReports = savedReportsRaw ? JSON.parse(savedReportsRaw) : [];
      // Put savedReports FIRST so that deduplication retains the report with notes!
      const seen = new Set();
      const mergedPrevious = [];
      [...savedReports, ...analysisHistory].forEach((r) => {
        const key = `${r.patientName}_${r.patientId}_${r.scanDate}`;
        // Skip if it's the current patient (we'll add them as #1)
        const isCurrentPatient =
          r.patientName === (resultData?.patient_name || patientName) &&
          r.patientId === (resultData?.patient_id || patientId) &&
          r.scanDate === resultData?.scan_date;
        if (!seen.has(key) && !isCurrentPatient) {
          seen.add(key);
          mergedPrevious.push(r);
        }
      });

      // Current patient always first
      const currentRecord = {
        patientName: resultData?.patient_name || patientName || "Current Patient",
        patientId: resultData?.patient_id || patientId || "N/A",
        scanDate: resultData?.scan_date || "N/A",
        tumorType: resultData?.tumor_type || (status === "tumor" ? "Brain Tumor" : "No Tumor"),
        classification: resultData?.classification || (status === "tumor" ? "Detected" : "No Tumor"),
        confidence: resultData?.probability || resultData?.detectionProbability || 0,
        notes: clinicalNotes,
      };

      const allReports = [currentRecord, ...mergedPrevious];

      allResultsList = allReports.map((r, idx) =>
        `Record #${idx + 1}: Patient="${r.patientName || "N/A"}", ID="${r.patientId || "N/A"}", Date="${r.scanDate || "N/A"}", Tumor="${r.tumorType || "N/A"}", Classification="${r.classification || "N/A"}", Confidence="${r.confidence || r.probability || 0}%", Notes="${r.notes || "None"}"${idx === 0 ? " [THIS IS THE CURRENT CASE]" : ""}`
      ).join("\n");

      // Pre-built markdown table — AI must output this verbatim when a table is requested
      allResultsTable =
        "| # | Patient Name | Patient ID | Scan Date | Tumor Type | Classification | Confidence |\n" +
        "|---|---|---|---|---|---|---|\n" +
        allReports.map((r, idx) =>
          `| ${idx + 1} | ${r.patientName || "N/A"}${idx === 0 ? " *(Current)*" : ""} | ${r.patientId || "N/A"} | ${r.scanDate || "N/A"} | ${r.tumorType || "N/A"} | ${r.classification || "N/A"} | ${r.confidence || r.probability || 0}% |`
        ).join("\n");

    } catch (e) {
      console.error("Error building all-results context", e);
    }


    try {
      const systemInstructionText = arabic
        ? `أنت مساعد طبي ذكي ومتخصص في أورام الدماغ. لديك حق الوصول الكامل إلى تفاصيل المريض الحالي وجميع التقارير السابقة المحفوظة في قاعدة بيانات النظام.

معلومات المريض الحالي بالتفصيل:
- اسم المريض: ${resultData?.patient_name || "غير معروف"}
- الرقم التعريفي للمريض: ${resultData?.patient_id || "غير معروف"}
- تاريخ الفحص: ${resultData?.scan_date || "غير معروف"}
- نوع الفحص: ${resultData?.scan_type || "غير معروف"}
- التشخيص النهائي: ${status === "tumor" ? `تم اكتشاف ورم من نوع (${resultData?.tumor_type || "غير محدد"})` : "سليم - لم يتم اكتشاف ورم"}
- تصنيف الورم: ${resultData?.classification || "غير محدد"}
- نسبة احتمالية الكشف (دقة التأكيد): ${resultData?.probability || resultData?.detectionProbability || 0}%
- حساسية النموذج (Sensitivity): ${resultData?.sensitivity || "غير متوفرة"}
- خصوصية النموذج (Specificity): ${resultData?.specificity || "غير متوفرة"}
- الملاحظات السريرية المدونة بواسطة الطبيب: "${clinicalNotes || "لا توجد ملاحظات مدونة بعد"}"

=== قاعدة بيانات كاملة لجميع الحالات (الحالية والسابقة تشمل الملاحظات الطبية المدونة) ===
${allResultsList}

=== جدول Markdown جاهز لكل الحالات ===
${allResultsTable}

تعليمات الرد الهامة جداً:
1. أجب بدقة علمية كاملة 100% باللغة التي يسألك بها المستخدم.
2. إذا طلب المستخدم جدولاً أو "كل النتائج" أو "جميع النتائج" أو "all results" أو "table"، فيجب أن تعرض جدول Markdown الجاهز أعلاه كاملاً بدون حذف أي صف.
3. الجدول أعلاه يشمل الحالة الحالية والحالات السابقة جميعها — لا تتجاهل أي منها.
4. أجب على أسئلة اسم المريض، التاريخ، نوع الفحص، الحساسية، الخصوصية، أو الملاحظات/التقرير الطبي لأي مريض مباشرة من البيانات والجدول أعلاه.
5. كن محترفاً وموجزاً، لكن وسّع الإجابة عند طلب تفاصيل.`
        : `You are an AI medical assistant specializing in brain tumors. You have full access to the current patient's clinical results and all previously saved patient reports in the system.

Detailed Info for the Current Patient:
- Patient Name: ${resultData?.patient_name || "Unknown"}
- Patient ID: ${resultData?.patient_id || "Unknown"}
- Scan Date: ${resultData?.scan_date || "Unknown"}
- Scan Type: ${resultData?.scan_type || "Unknown"}
- Diagnosis: ${status === "tumor" ? `Tumor Detected (${resultData?.tumor_type || "N/A"})` : "No Tumor Detected"}
- Tumor Classification: ${resultData?.classification || "N/A"}
- Detection Probability (Confidence): ${resultData?.probability || resultData?.detectionProbability || 0}%
- Sensitivity: ${resultData?.sensitivity || "N/A"}
- Specificity: ${resultData?.specificity || "N/A"}
- Doctor's Clinical Notes: "${clinicalNotes || "No notes written yet"}"

=== COMPLETE DATABASE OF ALL CASES (Current + Previous including Clinical Notes) ===
${allResultsList}

=== PRE-BUILT MARKDOWN TABLE (use this exactly when a table is requested) ===
${allResultsTable}

Critical Response Guidelines:
1. Provide 100% accurate, scientific, and clinically sound responses.
2. Always reply in the same language used by the user (Arabic or English).
3. IMPORTANT: If the user asks for a table, "all results", "all patient results", or anything similar — you MUST output the pre-built Markdown table above in full, without omitting any row. The table already includes the current case and ALL previous saved cases.
4. Answer questions about patient name, scan date, scan type, sensitivity, specificity, or clinical validation notes/report for any patient directly from the detailed list and table above.
5. Be concise by default, but expand fully when the user asks for details or explanations.`;

      const historyContents = chatMessages.map(msg => ({
        role: msg.role === "user" ? "user" : "model",
        parts: [{ text: msg.text }]
      }));
      historyContents.push({
        role: "user",
        parts: [{ text: userMsg }]
      });

      const apiKey = process.env.REACT_APP_GEMINI_API_KEY || "";
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemInstructionText }]
            },
            contents: historyContents
          })
        }
      );

      if (response.ok) {
        const data = await response.json();
        const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (reply) {
          setChatMessages(prev => [...prev, { role: "assistant", text: reply }]);
        } else {
          // Gemini responded but no text — use smart fallback
          setChatMessages(prev => [...prev, { role: "assistant", text: getSmartReply(userMsg, resultData, arabic, allResultsTable, allResultsList) }]);
        }
      } else {
        const errBody = await response.json().catch(() => ({}));
        console.error("Gemini API error:", response.status, errBody);
        // Use improved smart fallback that knows all the data
        setChatMessages(prev => [...prev, { role: "assistant", text: getSmartReply(userMsg, resultData, arabic, allResultsTable, allResultsList) }]);
      }
    } catch (err) {
      console.error("Gemini fetch error:", err);
      setChatMessages(prev => [...prev, { role: "assistant", text: getSmartReply(userMsg, resultData, arabic, allResultsTable, allResultsList) }]);
    } finally {
      setIsChatLoading(false);
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    }
  };

  // Smart fallback replies — language-aware, data-aware
  const getSmartReply = (question, data, arabic = false, allResultsTable = "", allResultsList = "") => {
    const q = question.toLowerCase();
    const lang = arabic ? "ar" : "en";
    const tumor = (data?.tumor_type || "").toLowerCase();

    // ── TABLE / ALL RESULTS ──
    const wantsTable =
      q.includes("جدول") ||
      q.includes("كل النتائج") ||
      q.includes("جميع النتائج") ||
      q.includes("نتائج كل") ||
      q.includes("كل المرضى") ||
      q.includes("جميع المرضى") ||
      q.includes("كل النتايج") ||
      q.includes("جميع النتايج") ||
      q.includes("نتايج كل") ||
      q.includes("نتايج") ||
      q.includes("النتائج") ||
      q.includes("المرضى") ||
      q.includes("الحالات") ||
      q.includes("التقارير السابقة") ||
      q.includes("table") ||
      q.includes("all results") ||
      q.includes("all patients") ||
      q.includes("all cases") ||
      q.includes("show all") ||
      q.includes("list all") ||
      q.includes("create table") ||
      q.includes("display all") ||
      q.includes("results table");

    if (wantsTable) {
      if (allResultsTable) {
        return arabic
          ? `إليك جدول شامل بجميع النتائج المحفوظة في النظام:\n\n${allResultsTable}`
          : `Here is a complete table of all results stored in the system:\n\n${allResultsTable}`;
      }
      return arabic
        ? "لم يتم العثور على نتائج سابقة محفوظة بعد."
        : "No previous results found in the system yet.";
    }

    // ── DATES OF ALL RESULTS ──
    const wantsDates =
      (q.includes("تاريخ") && (q.includes("كل") || q.includes("جميع") || q.includes("سابق"))) ||
      q.includes("dates") || q.includes("date of all") || q.includes("all dates") || q.includes("تواريخ");

    if (wantsDates) {
      if (allResultsList) {
        return arabic
          ? `إليك تواريخ جميع الحالات المحفوظة:\n\n${allResultsTable}`
          : `Here are the dates of all stored cases:\n\n${allResultsTable}`;
      }
      return arabic
        ? `تاريخ الفحص الحالي: ${data?.scan_date || "غير معروف"}`
        : `Current scan date: ${data?.scan_date || "Unknown"}`;
    }

    // ── CLASSIFICATION OF ALL ──
    const wantsClassification =
      (q.includes("تصنيف") || q.includes("classif")) &&
      (q.includes("كل") || q.includes("جميع") || q.includes("all"));

    if (wantsClassification) {
      if (allResultsTable) {
        return arabic
          ? `إليك تصنيف جميع الحالات:\n\n${allResultsTable}`
          : `Here is the classification of all cases:\n\n${allResultsTable}`;
      }
    }

    // ── CURRENT PATIENT INFO ──
    if (q.includes("اسم المريض") || q.includes("اسم") || q.includes("patient name") || q.includes("name")) {
      return arabic
        ? `اسم المريض الحالي هو: **${data?.patient_name || "غير معروف"}**`
        : `The current patient's name is: **${data?.patient_name || "Unknown"}**`;
    }
    if (q.includes("الرقم التعريفي") || q.includes("رقم المريض") || q.includes("patient id") || (q.includes("id") && !q.includes("idea"))) {
      return arabic
        ? `الرقم التعريفي للمريض هو: **${data?.patient_id || "غير معروف"}**`
        : `The patient ID is: **${data?.patient_id || "Unknown"}**`;
    }
    if (q.includes("تاريخ الفحص") || q.includes("التاريخ") || q.includes("scan date") || q.includes("date")) {
      return arabic
        ? `تاريخ الفحص الحالي هو: **${data?.scan_date || "غير معروف"}**`
        : `The scan date is: **${data?.scan_date || "Unknown"}**`;
    }
    if (q.includes("نوع الفحص") || q.includes("نوع") || q.includes("scan type")) {
      return arabic
        ? `نوع الفحص هو: **${data?.scan_type || "MRI"}**`
        : `The scan type is: **${data?.scan_type || "MRI"}**`;
    }
    if (q.includes("حساسية") || q.includes("sensitivity")) {
      return arabic
        ? `حساسية النموذج (Sensitivity): **${data?.sensitivity || "غير متوفرة"}**`
        : `Model Sensitivity: **${data?.sensitivity || "N/A"}**`;
    }
    if (q.includes("خصوصية") || q.includes("specificity")) {
      return arabic
        ? `خصوصية النموذج (Specificity): **${data?.specificity || "غير متوفرة"}**`
        : `Model Specificity: **${data?.specificity || "N/A"}**`;
    }
    if (
      q.includes("ملاحظات") ||
      q.includes("clinical notes") ||
      q.includes("notes") ||
      q.includes("تقرير") ||
      q.includes("التقرير") ||
      q.includes("كتبت") ||
      q.includes("كتبته") ||
      q.includes("valida") ||
      q.includes("فاليديشن")
    ) {
      // Common English/Arabic name translation dictionary
      const nameTranslations = {
        "salma": ["salma", "سلمى", "سلمي"],
        "ali": ["ali", "علي", "على"],
        "hassan": ["hassan", "حسن"],
        "ahmed": ["ahmed", "أحمد", "احمد"],
        "sara": ["sara", "سارة", "ساره"],
        "fatma": ["fatma", "فاطمة", "فاطمه"],
        "omar": ["omar", "عمر"],
        "youssef": ["youssef", "يوسف"],
        "kareem": ["kareem", "karim", "كريم"],
        "khaled": ["khaled", "خالد"],
        "mohamed": ["mohamed", "muhammad", "mouhamed", "محمد"],
        "haneen": ["haneen", "حنين"],
        "mona": ["mona", "منى", "مني"]
      };

      // Search in savedReports for any patient whose name is mentioned in the query
      let matchedReport = null;
      try {
        const savedReportsRaw = localStorage.getItem("savedReports");
        const savedReports = savedReportsRaw ? JSON.parse(savedReportsRaw) : [];
        for (const r of savedReports) {
          const pName = (r.patientName || "").toLowerCase().trim();
          if (!pName) continue;

          // 1. Direct match
          if (q.includes(pName)) {
            matchedReport = r;
            break;
          }

          // 2. Transliteration / Translation match
          let isMatch = false;
          for (const key of Object.keys(nameTranslations)) {
            const aliases = nameTranslations[key];
            const pNameMatchesAlias = aliases.some(alias => pName.includes(alias) || alias.includes(pName));
            const queryMatchesAlias = aliases.some(alias => q.includes(alias));
            if (pNameMatchesAlias && queryMatchesAlias) {
              isMatch = true;
              break;
            }
          }
          if (isMatch) {
            matchedReport = r;
            break;
          }
        }
      } catch (err) {
        console.error("Error reading savedReports in fallback", err);
      }

      if (matchedReport) {
        return arabic
          ? `التقرير الطبي / الملاحظات المدونة للمريض **${matchedReport.patientName}**: "${matchedReport.notes || "لا توجد ملاحظات مكتوبة بعد لهذا المريض."}"`
          : `Doctor's Clinical Notes / Report for patient **${matchedReport.patientName}**: "${matchedReport.notes || "No clinical validation notes written yet for this patient."}"`;
      }

      return arabic
        ? `التقرير الطبي / الملاحظات السريرية للمريض الحالي (**${data?.patient_name || "غير معروف"}**): "${clinicalNotes || "لا توجد ملاحظات مكتوبة بعد في قسم الدكتور فاليديشن."}"`
        : `Doctor's Clinical Notes / Report for the current patient (**${data?.patient_name || "Unknown"}**): "${clinicalNotes || "No clinical validation notes written yet."}"`;
    }
    if (q.includes("نسبة") || q.includes("دقة") || q.includes("confidence") || q.includes("probability") || q.includes("accuracy")) {
      return arabic
        ? `نسبة دقة التأكيد: **${data?.detectionProbability || data?.probability || 0}%**`
        : `Detection confidence: **${data?.detectionProbability || data?.probability || 0}%**`;
    }
    if (q.includes("تشخيص") || q.includes("نتيجة") || q.includes("diagnosis") || q.includes("result")) {
      const isT = data?.result === "tumor";
      const diagAr = isT ? ("تم اكتشاف ورم (" + (data?.tumor_type || "غير محدد") + ") - " + (data?.classification || "")) : "سليم - لا يوجد ورم";
      const diagEn = isT ? ("Tumor Detected (" + (data?.tumor_type || "N/A") + ") - " + (data?.classification || "")) : "No Tumor Detected - Healthy";
      return arabic
        ? ("التشخيص الحالي: **" + diagAr + "**\nدقة التأكيد: " + (data?.detectionProbability || 0) + "%")
        : ("Current Diagnosis: **" + diagEn + "**\nConfidence: " + (data?.detectionProbability || 0) + "%");
    }
    if (q.includes("تصنيف") || q.includes("classif") || q.includes("benign") || q.includes("malignant") || q.includes("حميد") || q.includes("خبيث")) {
      return arabic
        ? `تصنيف الورم: **${data?.classification || "غير محدد"}**`
        : `Tumor Classification: **${data?.classification || "N/A"}**`;
    }

    // ── MEDICAL KNOWLEDGE ──
    const replies = {
      meningioma: {
        ar: "الورم السحائي (Meningioma) ينشأ من الأغشية المحيطة بالمخ، وفي الغالب يكون حميداً وبطيء النمو. العلاج يعتمد على الجراحة أو الإشعاع حسب الحجم والموقع.",
        en: "Meningioma is a tumor arising from the meninges surrounding the brain. It is typically benign and slow-growing. Treatment includes surgical resection or radiation therapy depending on size and location."
      },
      glioma: {
        ar: "الورم الدبقي (Glioma) ينشأ من الخلايا الدبقية ويتدرج من الدرجة الأولى (بطيء) إلى الرابعة (عدواني). يحتاج إلى فريق طبي متخصص لتحديد خطة العلاج.",
        en: "Glioma originates from glial cells and ranges from Grade I (slow-growing) to Grade IV (aggressive). A multidisciplinary neuro-oncology team should evaluate the appropriate treatment strategy."
      },
      pituitary: {
        ar: "أورام الغدة النخامية تنشأ في قاع المخ وتؤثر على الهرمونات. معظمها حميدة ويمكن علاجها بالأدوية أو الجراحة بالمنظار أو الإشعاع.",
        en: "Pituitary tumors develop at the base of the brain and can disrupt hormone regulation. Most are benign and treatable with medication, endoscopic surgery, or radiation."
      },
      treatment: {
        ar: `خيارات علاج ${data?.tumor_type || "الورم"} تشمل: الجراحة، والعلاج الإشعاعي، والعلاج الكيميائي. يُنصح باستشارة فريق طبي متخصص لتحديد الخطة المثلى.`,
        en: `Treatment for ${data?.tumor_type || "this tumor"} typically includes surgical resection, radiation therapy, and chemotherapy. A specialized neuro-oncology team should determine the optimal plan.`
      },
      symptom: {
        ar: "أعراض أورام المخ تشمل: الصداع المتكرر، النوبات التشنجية، اضطرابات الرؤية، وضعف الذاكرة. تختلف الأعراض حسب موقع الورم وحجمه.",
        en: "Brain tumor symptoms include persistent headaches, seizures, visual disturbances, and memory loss. Symptoms vary by tumor location, size, and grade."
      },
    };

    if (q.includes("meningioma") || tumor.includes("meningioma")) return replies.meningioma[lang];
    if (q.includes("glioma") || tumor.includes("glioma")) return replies.glioma[lang];
    if (q.includes("pituitary") || tumor.includes("pituitary")) return replies.pituitary[lang];
    if (q.includes("علاج") || q.includes("treatment") || q.includes("therapy")) return replies.treatment[lang];
    if (q.includes("أعراض") || q.includes("symptom") || q.includes("sign")) return replies.symptom[lang];

    // ── DEFAULT: comprehensive response for any unrecognized question ──
    const defDiagAr = data?.result === "tumor" ? ("ورم - " + (data?.tumor_type || "")) : "لا يوجد ورم";
    const defDiagEn = data?.result === "tumor" ? ("Tumor Detected - " + (data?.tumor_type || "N/A")) : "No Tumor Detected";

    if (arabic) {
      return "إليك ملخص كامل للحالة الحالية:\n\n" +
        "👤 **المريض:** " + (data?.patient_name || "غير معروف") + "\n" +
        "🪪 **الرقم التعريفي:** " + (data?.patient_id || "غير معروف") + "\n" +
        "📅 **تاريخ الفحص:** " + (data?.scan_date || "غير معروف") + "\n" +
        "🧠 **التشخيص:** " + defDiagAr + "\n" +
        "🔬 **التصنيف:** " + (data?.classification || "غير محدد") + "\n" +
        "📊 **دقة التأكيد:** " + (data?.detectionProbability || 0) + "%\n" +
        "📈 **الحساسية:** " + (data?.sensitivity || "غير متوفرة") + "\n" +
        "📉 **الخصوصية:** " + (data?.specificity || "غير متوفرة") + "\n\n" +
        "يمكنك سؤالي عن: العلاج، الأعراض، التصنيف، نسبة الدقة، جدول كل النتائج، أو أي سؤال طبي آخر.";
    } else {
      return "Here is a full summary of the current case:\n\n" +
        "👤 **Patient:** " + (data?.patient_name || "Unknown") + "\n" +
        "🪪 **Patient ID:** " + (data?.patient_id || "Unknown") + "\n" +
        "📅 **Scan Date:** " + (data?.scan_date || "Unknown") + "\n" +
        "🧠 **Diagnosis:** " + defDiagEn + "\n" +
        "🔬 **Classification:** " + (data?.classification || "N/A") + "\n" +
        "📊 **Confidence:** " + (data?.detectionProbability || 0) + "%\n" +
        "📈 **Sensitivity:** " + (data?.sensitivity || "N/A") + "\n" +
        "📉 **Specificity:** " + (data?.specificity || "N/A") + "\n\n" +
        "You can ask me about: treatment options, symptoms, classifications, all results table, or any other medical question.";
    }
  };

  // ================= SAVE REVIEW =================
  const handleSaveReview = async () => {
    if (!clinicalNotes.trim()) {
      Swal.fire({
        icon: "warning",
        title: "Missing Notes",
        text: "Please enter clinical notes before saving",
      });
      return;
    }

    try {
      setIsLoading(true);

      const savedReports = JSON.parse(
        localStorage.getItem("savedReports") || "[]"
      );

      savedReports.push({
        analysisId,
        patientId,
        patientName,
        scanDate: resultData?.scan_date,
        tumorType: resultData?.tumor_type,
        classification: resultData?.classification,
        confidence: resultData?.detectionProbability,
        notes: clinicalNotes,
        savedAt: new Date().toISOString(),
      });

      localStorage.setItem("savedReports", JSON.stringify(savedReports));

      Swal.fire({
        icon: "success",
        title: "Saved!",
        text: "Report saved successfully",
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: "Failed to save report",
      });
    } finally {
      setIsLoading(false);
    }
  };

  // ================= EXPORT PDF =================
  const handleExportPDF = () => {
    Swal.fire({
      icon: "info",
      title: "Exporting PDF",
      text: "Your report is being prepared...",
      timer: 1500,
      showConfirmButton: false,
    });

    window.print();
  };
  return (
    <div className="bg-[#F8FAFC] min-h-screen text-gray-900 flex flex-col">

      {/* NAVBAR */}
      <nav className="bg-white shadow-sm py-5 sticky top-0 z-50 transition-all duration-300">
        <div className="container mx-auto flex flex-col md:flex-row justify-between items-center px-6 space-y-3 md:space-y-0">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigate("/")}>
            <img src="/images/logo.svg" alt="Brainalyze Logo" className="w-10 h-10" />
            <h1 className="text-xl font-bold text-gray-900">Brainalyze</h1>
          </div>

          <ul className="hidden md:flex space-x-10 text-gray-800 font-semibold text-lg mx-auto">
            <li><Link to="/" className="hover:text-blue-700">Home</Link></li>
            <li><Link to="/about" className="hover:text-blue-700">About</Link></li>
            <li><Link to="/diagnosis" className="hover:text-blue-700">Diagnosis</Link></li>
            <li><Link to="/results" className="text-blue-700">Results</Link></li>
            <li><Link to="/contact" className="hover:text-blue-700">Contact Us</Link></li>
          </ul>

          <div className="md:hidden">
            <button onClick={() => setIsOpen(!isOpen)} className="text-gray-800 text-2xl focus:outline-none">
              {isOpen ? "✖" : "☰"}
            </button>
          </div>
        </div>

        <div className={`md:hidden transition-all duration-300 ${isOpen ? "block" : "hidden"}`}>
          <ul className="flex flex-col items-center bg-white w-full space-y-2 py-4">
            <li><Link to="/" className="hover:text-blue-700 py-2 block">Home</Link></li>
            <li><Link to="/about" className="hover:text-blue-700 py-2 block">About</Link></li>
            <li><Link to="/diagnosis" className="hover:text-blue-700 py-2 block">Diagnosis</Link></li>
            <li><Link to="/results" className="text-blue-700 py-2 block">Results</Link></li>
            <li><Link to="/contact" className="hover:text-blue-700 py-2 block">Contact Us</Link></li>
          </ul>
        </div>
      </nav>

      {/* MAIN CONTENT */}
      <main className="flex-grow container mx-auto px-6 py-8">

        {/* NO TUMOR SECTION */}
        {status === "no_tumor" && (
          <div className="max-w-7xl mx-auto px-12 xl:px-20 py-14 bg-[#f8fafc] min-h-screen font-['Rubik']">
            <div className="mb-12">
              <h1 className="text-3xl font-bold text-gray-900">Analysis Results</h1>
              <p className="text-gray-500 mt-2 text-base">Comprehensive brain scan analysis completed</p>
            </div>

            <div className="grid lg:grid-cols-12 gap-8 mb-8 items-stretch">
              <div className="lg:col-span-6 bg-white p-8 rounded-xl border border-gray-200 shadow-sm flex flex-col justify-center h-full">
                <h2 className="text-base font-semibold text-gray-800 mb-6">Patient Information</h2>
                <div className="space-y-4 text-sm text-gray-600">
                  <div className="flex justify-between"><span>Name:</span><span className="font-medium text-gray-900">{resultData?.patient_name || "N/A"}</span></div>
                  <div className="flex justify-between"><span>Patient ID:</span><span className="font-medium text-gray-900">{resultData?.patient_id || "N/A"}</span></div>
                  <div className="flex justify-between"><span>Scan Date:</span><span className="font-medium text-gray-900">{resultData?.scan_date || "N/A"}</span></div>
                  <div className="flex justify-between"><span>Scan Type:</span><span className="font-medium text-gray-900">{resultData?.scan_type || "MRI"}</span></div>
                </div>
              </div>

              <div className="lg:col-span-6 bg-white p-10 rounded-xl border border-gray-200 shadow-sm relative text-center flex flex-col justify-center h-full">
                <span className="absolute top-6 right-6 bg-green-100 text-green-700 text-xs px-3 py-1 rounded-full font-medium">Scan Complete</span>
                <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
                    <path d="M20 6L9 17L4 12" stroke="#16A34A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <h2 className="text-xl font-semibold text-gray-900 mb-2">No Tumor Detected</h2>
                <p className="text-sm text-gray-500 mb-6">Negative: AI Preliminary Classification</p>
                <div className="bg-green-100 text-green-700 px-5 py-3 rounded-lg text-sm">
                  AI Confidence Score indicates high probability of healthy tissue. Clinical validation required.
                </div>
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-8 items-stretch">
              {/* Detection Probability */}
              <div className="lg:col-span-6 bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col gap-4">

                {/* Title */}
                <h2 className="text-sm font-semibold text-gray-700">Detection Probability</h2>

                {/* Percentage + label */}
                <div>
                  <p className="text-3xl font-bold text-green-500 leading-none">
                    {resultData?.detectionProbability || 0}%
                  </p>
                  <p className="text-xs text-gray-400 mt-1">Probability of tumor presence</p>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden">
                  <div
                    className="bg-green-400 h-full rounded-full transition-all duration-1000 ease-out"
                    style={{ width: `${resultData?.detectionProbability || 0}%` }}
                  />
                </div>

                {/* Confidence Level */}
                <div className="flex justify-between items-center">
                  <span className="text-xs text-gray-400">Confidence Level</span>
                  <span className="text-xs font-semibold text-green-500">
                    {Number(resultData?.detectionProbability || 0) >= 70 ? "High" : "Low"}
                  </span>
                </div>

                {/* Separator */}
                <hr className="border-gray-100" />

                {/* Analysis Metrics */}
                {(resultData?.sensitivity || resultData?.specificity) && (
                  <div>
                    <div className="flex items-center gap-1.5 mb-3">
                      <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                      </svg>
                      <span className="text-xs font-semibold text-gray-500">Analysis Metrics</span>
                    </div>
                    <div className="flex justify-between text-xs text-gray-500">
                      <span>Sensitivity: <span className="font-semibold text-gray-700">{resultData?.sensitivity}</span></span>
                      <span>Specificity: <span className="font-semibold text-gray-700">{resultData?.specificity}</span></span>
                    </div>
                  </div>
                )}
              </div>

              {/* Doctor's Clinical Validation */}
              <div className="lg:col-span-6 bg-white p-8 rounded-xl border border-gray-200 shadow-sm flex flex-col h-full min-h-[450px]">
                <h2 className="text-base font-semibold text-gray-800 mb-6">Doctor's Clinical Validation</h2>
                <textarea
                  value={clinicalNotes}
                  onChange={(e) => setClinicalNotes(e.target.value)}
                  className="w-full flex-grow border border-gray-200 rounded-lg p-4 text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none font-normal"
                  placeholder="Enter clinical observations..."
                />
                <div className="flex justify-end gap-4 mt-8">
                  <button onClick={handleExportPDF} className="px-6 py-2.5 border border-blue-600 text-blue-600 rounded-lg text-sm font-medium hover:bg-blue-50 transition-colors">Export as PDF</button>
                  <button
                    onClick={handleSaveReview}
                    disabled={isLoading}
                    className="px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 shadow-md transition-all disabled:opacity-50"
                  >
                    {isLoading ? "Saving..." : "Save & Finalize Report"}
                  </button>
                </div>
              </div>
            </div>

            {/* AI Chatbot – below Doctor's Clinical Validation */}
            <div className="mt-8 bg-white rounded-xl border border-gray-200 shadow-sm p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714a2.25 2.25 0 001.357 2.059l.614.279M5 14.5v5.25m0-5.25l3.5-3.5" />
                  </svg>
                </div>
                <h2 className="text-base font-semibold text-gray-800">AI Medical Assistant</h2>
                <span className="ml-auto text-[10px] bg-green-100 text-green-600 px-2 py-0.5 rounded-full font-medium">Online</span>
              </div>
              <div className="overflow-y-auto space-y-3 mb-4 pr-1" style={{maxHeight: '220px'}}>
                {chatMessages.map((msg, i) => (
                  <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[75%] px-4 py-2.5 rounded-xl text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-blue-600 text-white rounded-br-sm'
                        : 'bg-gray-100 text-gray-700 rounded-bl-sm'
                    }`}>
                      {msg.text}
                    </div>
                  </div>
                ))}
                {isChatLoading && (
                  <div className="flex justify-start">
                    <div className="bg-gray-100 px-4 py-2.5 rounded-xl rounded-bl-sm">
                      <div className="flex gap-1">
                        <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{animationDelay:'0ms'}}></span>
                        <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{animationDelay:'150ms'}}></span>
                        <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{animationDelay:'300ms'}}></span>
                      </div>
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
                  placeholder="Ask about the case, tumor type, treatment options..."
                  className="flex-grow border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
                <button
                  onClick={handleSendChat}
                  disabled={isChatLoading || !chatInput.trim()}
                  className="px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50 flex items-center gap-2 text-sm font-medium"
                >
                  Send
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TUMOR SECTION */}
        {status === "tumor" && (
          <div className="max-w-7xl mx-auto px-12 xl:px-20 py-14 bg-[#f8fafc] min-h-screen font-['Rubik']">
            <div className="mb-12">
              <h1 className="text-3xl font-bold text-gray-900">Analysis Results</h1>
              <p className="text-gray-500 mt-2 text-base font-normal">Comprehensive brain scan analysis completed</p>
            </div>

            {/* ROW 1: Patient Info & Analysis Outcome */}
            <div className="grid lg:grid-cols-12 gap-8 mb-8 items-stretch">
              {/* Patient Information */}
              <div className="lg:col-span-4 bg-white p-8 rounded-xl border border-gray-200 shadow-sm flex flex-col justify-center min-h-[300px]">
                <h2 className="text-base font-semibold text-gray-800 mb-6">Patient Information</h2>
                <div className="space-y-4 text-sm text-gray-600 font-normal">
                  <div className="flex justify-between border-b border-gray-50 pb-2"><span>Name:</span><span className="font-medium text-gray-900">{resultData?.patient_name || "N/A"}</span></div>
                  <div className="flex justify-between border-b border-gray-50 pb-2"><span>Patient ID:</span><span className="font-medium text-gray-900">{resultData?.patient_id || "N/A"}</span></div>
                  <div className="flex justify-between border-b border-gray-50 pb-2"><span>Scan Date:</span><span className="font-medium text-gray-900">{resultData?.scan_date || "N/A"}</span></div>
                  <div className="flex justify-between"><span>Scan Type:</span><span className="font-medium text-gray-900">{resultData?.scan_type || "MRI"}</span></div>
                </div>
              </div>

              {/* Analysis Outcome Banner */}
              <div className="lg:col-span-8 bg-white rounded-xl shadow-sm border border-gray-200 py-10 px-6 text-center relative flex flex-col justify-center h-full">
                <span className="absolute top-6 left-8 text-sm text-gray-400 font-normal">Analysis Outcome</span>
                <span className="absolute top-6 right-8 bg-red-50 text-red-600 text-xs px-3 py-1 rounded-full font-medium uppercase tracking-wider">High Priority</span>
                <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-6">
                  <span className="text-red-600 text-3xl">⚠️</span>
                </div>
                <h2 className="text-2xl font-semibold text-[#ef4444] mb-3">Tumor Detected</h2>
                <div className="text-base text-gray-600 mb-6 space-y-1 font-normal">
                  <p>Tumor Type: <span className="text-gray-800 font-medium">{resultData?.tumor_type || "Brain Tumor"}</span></p>
                  <p>Classification:
                    <span className={`font-semibold uppercase ml-1 ${resultData?.classification?.toLowerCase().includes('malignant') ? 'text-red-600' : 'text-[#f59e0b]'}`}>
                      {resultData?.classification || "Not Specified"}
                    </span>
                  </p>
                </div>
                <div className="bg-[#fff1f1] text-[#d93025] px-6 py-3 rounded-lg text-sm border border-[#fbd5d5] inline-flex items-center gap-2 font-normal justify-center max-w-xl mx-auto">
                  <span className="bg-red-600 text-white w-4 h-4 rounded-full flex items-center justify-center text-[10px] shrink-0">i</span>
                  Immediate consultation with a neurologist is recommended. AI Preliminary Classification.
                </div>
              </div>
            </div>

            {/* ROW 2: Detection Probability & Doctor's Validation */}
            <div className="grid lg:grid-cols-12 gap-8 items-stretch">
              {/* Detection Probability */}
              <div className="lg:col-span-6">
                {resultData?.classification && (
                  <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col gap-4 h-full">

                    {/* Title */}
                    <h2 className="text-sm font-semibold text-gray-700">Detection Probability</h2>

                    {/* Percentage + label */}
                    <div>
                      <p className={`text-3xl font-bold leading-none ${
                        resultData?.classification?.toLowerCase().includes('malignant') ? 'text-red-500' : 'text-amber-500'
                      }`}>
                        {resultData?.probability || resultData?.detectionProbability || 0}%
                      </p>
                      <p className="text-xs text-gray-400 mt-1">Probability of tumor presence</p>
                    </div>

                    {/* Progress bar */}
                    <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-1000 ease-out ${
                          resultData?.classification?.toLowerCase().includes('malignant') ? 'bg-red-400' : 'bg-amber-400'
                        }`}
                        style={{ width: `${resultData?.probability || resultData?.detectionProbability || 0}%` }}
                      />
                    </div>

                    {/* Confidence Level */}
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-gray-400">Confidence Level</span>
                      <span className={`text-xs font-semibold ${
                        resultData?.classification?.toLowerCase().includes('malignant') ? 'text-red-500' : 'text-amber-500'
                      }`}>
                        {Number(resultData?.probability || resultData?.detectionProbability || 0) >= 70 ? "High" : "Low"}
                      </span>
                    </div>

                    {/* Separator */}
                    <hr className="border-gray-100" />

                    {/* Analysis Metrics */}
                    {(resultData?.sensitivity || resultData?.specificity) && (
                      <div>
                        <div className="flex items-center gap-1.5 mb-3">
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                          </svg>
                          <span className="text-xs font-semibold text-gray-500">Analysis Metrics</span>
                        </div>
                        <div className="flex justify-between text-xs text-gray-500">
                          <span>Sensitivity: <span className="font-semibold text-gray-700">{resultData?.sensitivity}</span></span>
                          <span>Specificity: <span className="font-semibold text-gray-700">{resultData?.specificity}</span></span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Doctor's Clinical Validation */}
              <div className="lg:col-span-6 bg-white p-8 rounded-xl border border-gray-200 shadow-sm flex flex-col h-full justify-between">
                <div>
                  <h2 className="text-base font-semibold text-gray-800 mb-6">Doctor's Clinical Validation</h2>
                  <textarea
                    className="w-full h-40 border border-gray-200 rounded-lg p-4 text-sm bg-[#fafafa] outline-none resize-none text-gray-600 font-normal focus:bg-white focus:ring-2 focus:ring-blue-500"
                    placeholder="Enter clinical observations..."
                    value={clinicalNotes}
                    onChange={(e) => setClinicalNotes(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-4 mt-6">
                  <button onClick={handleExportPDF} className="px-6 py-2.5 border border-blue-600 text-blue-600 rounded-lg text-sm font-medium hover:bg-blue-50">Export as PDF</button>
                  <button
                    onClick={handleSaveReview}
                    disabled={isLoading}
                    className="px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 shadow-md transition-all disabled:opacity-50"
                  >
                    {isLoading ? "Saving..." : "Save & Finalize Report"}
                  </button>
                </div>
              </div>
            </div>

            {/* AI Chatbot – below Doctor's Clinical Validation */}
            <div className="mt-8 bg-white rounded-xl border border-gray-200 shadow-sm p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 bg-red-100 rounded-full flex items-center justify-center">
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714a2.25 2.25 0 001.357 2.059l.614.279M5 14.5v5.25m0-5.25l3.5-3.5" />
                  </svg>
                </div>
                <h2 className="text-base font-semibold text-gray-800">AI Medical Assistant</h2>
                <span className="ml-auto text-[10px] bg-green-100 text-green-600 px-2 py-0.5 rounded-full font-medium">Online</span>
              </div>
              <div className="overflow-y-auto space-y-3 mb-4 pr-1" style={{maxHeight: '220px'}}>
                {chatMessages.map((msg, i) => (
                  <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[75%] px-4 py-2.5 rounded-xl text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-blue-600 text-white rounded-br-sm'
                        : 'bg-gray-100 text-gray-700 rounded-bl-sm'
                    }`}>
                      {msg.text}
                    </div>
                  </div>
                ))}
                {isChatLoading && (
                  <div className="flex justify-start">
                    <div className="bg-gray-100 px-4 py-2.5 rounded-xl rounded-bl-sm">
                      <div className="flex gap-1">
                        <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{animationDelay:'0ms'}}></span>
                        <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{animationDelay:'150ms'}}></span>
                        <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{animationDelay:'300ms'}}></span>
                      </div>
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
                  placeholder="Ask about the case, tumor type, treatment options..."
                  className="flex-grow border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
                <button
                  onClick={handleSendChat}
                  disabled={isChatLoading || !chatInput.trim()}
                  className="px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50 flex items-center gap-2 text-sm font-medium"
                >
                  Send
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* FAILED SECTION */}
        {status === "failed" && (
          <div className="flex justify-center mt-10">
            <div className="bg-white p-10 rounded-2xl shadow-xl w-full max-w-4xl text-center">
              <img src="/images/result.svg" alt="Analysis Failed Icon" className="w-48 h-48 mx-auto mb-6" />
              <h2 className="text-4xl font-extrabold text-red-600 mb-4">Analysis Failed</h2>
              <p className="text-lg text-gray-600 mb-8 max-w-xl mx-auto">
                We encountered an issue while processing your MRI scan.
                Please check your file format and try again.
              </p>
              <div className="bg-red-100 border border-red-300 text-red-700 px-6 py-3 rounded-lg mb-10 w-full max-w-md flex items-center justify-center mx-auto">
                <span className="font-medium text-sm">Error Code: 502 – Server Timeout</span>
              </div>
              <div className="flex flex-col sm:flex-row space-y-4 sm:space-y-0 sm:space-x-6 mb-8 w-full justify-center">
                <button onClick={() => navigate("/processing")} className="px-8 py-3 rounded-xl text-white font-semibold transition bg-gradient-to-r from-blue-600 to-blue-400 hover:from-blue-700 hover:to-blue-500 shadow-lg">
                  Retry Analysis
                </button>
                <Link to="/diagnosis" className="px-8 py-3 rounded-xl text-blue-600 font-semibold border-2 border-blue-600 hover:bg-blue-50 transition">
                  Go Back to Diagnosis
                </Link>
              </div>
              <p className="text-sm text-gray-500">
                If the issue persists, contact our support team at{" "}
                <a href="mailto:contact.brainalyze@gmail.com" className="text-blue-600 hover:underline">contact.brainalyze@gmail.com</a>
              </p>
            </div>
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="bg-gray-900 text-gray-200 py-10 mt-12">
        <div className="container mx-auto px-6 grid md:grid-cols-4 gap-8">
          <div className="md:col-span-2">
            <div className="flex items-center mb-4">
              <img src="/images/logo.svg" alt="Brainalyze Logo" className="w-8 h-8 mr-2" />
              <h3 className="text-xl font-bold">Brainalyze</h3>
            </div>
            <p className="text-sm text-gray-300 max-w-md">
              Revolutionizing medical diagnostics with AI-powered brain tumor detection.
              Empowering healthcare professionals worldwide with accurate, fast, and reliable analysis.
            </p>
          </div>

          <div>
            <h4 className="font-semibold mb-4 text-white">Quick Links</h4>
            <ul className="space-y-2 text-sm">
              <li><Link to="/" className="hover:text-white transition-colors">Home</Link></li>
              <li><Link to="/about" className="hover:text-white transition-colors">About</Link></li>
              <li><Link to="/diagnosis" className="hover:text-white transition-colors">Diagnosis</Link></li>
              <li><Link to="/results" className="hover:text-white transition-colors">Results</Link></li>
              <li><Link to="/contact" className="hover:text-white transition-colors">Contact Us</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold mb-4 text-white">Contact</h4>
            <div className="space-y-4 text-sm">
              <div className="flex items-center gap-3">
                <Mail size={16} className="text-blue-500" />
                <span className="text-gray-300">contact.brainalyze@gmail.com</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone size={16} className="text-blue-500" />
                <span className="text-gray-300">+1 (555) 123-4567</span>
              </div>
              <div className="flex items-center gap-3">
                <MapPin size={16} className="text-blue-500" />
                <span className="text-gray-300">Cairo, Egypt</span>
              </div>
            </div>
          </div>
        </div>

        <div className="container mx-auto px-6 mt-8 pt-6 border-t border-gray-700">
          <div className="flex flex-col md:flex-row justify-between items-center">
            <div className="text-sm text-gray-400 mb-4 md:mb-0">© 2025 Brainalyze. All rights reserved.</div>
            <div className="text-sm text-gray-400">Made with <span className="text-red-500">❤</span> for better healthcare</div>
          </div>
        </div>
      </footer>
    </div>
  );
}