# Brainalyze - An AI-Driven Intelligent Healthcare Framework for Brain Tumor Detection 🧠

Brainalyze is a comprehensive, doctor-centric healthcare platform bridging the gap between AI diagnosis and medical treatment. It serves as a Clinical Decision Support System (CDSS) that automates the analysis of brain MRI scans, providing real-time tumor classification with high confidence scores.

---

## 📁 Full Project Resources (Google Drive)
Due to the large file sizes of the trained Deep Learning weights (`.h5` files) and system artifacts, all official assets have been hosted in a single organized Google Drive folder:

* 🚀 **[Click Here to Access the Full Project Mapped Directory](https://drive.google.com/drive/folders/1uO97LhWrDe2TDcl64gI6bttVLx0qVXWD?usp=sharing)**

### What's Inside the Drive Folder:
1. 💻 **Full Source Code & Core Models:** Includes the final trained `model.h5` and `mymodel3.h5` engines.
2. 📊 **Graduation Presentation:** The official project defense slides.
3. 📄 **Project Documentation:** The final comprehensive multi-chapter thesis.
4. 🎬 **System Run Video:** A step-by-step video demonstration showcasing the platform interface and real-time MRI processing.

---

## 🧠 AI Model Capabilities & Performance
* **Core Architecture:** Built on top of **EfficientNetB3** (Convolutional Neural Network) utilizing ImageNet pre-trained weights for advanced feature extraction (tumor shape, texture, boundaries).
* **Dataset:** 3,264 manually labeled brain MRI scans classified into 4 categories: *Glioma, Meningioma, Pituitary Tumor, and No Tumor*.
* **Classification Accuracy:** Achieved a peak overall evaluation accuracy of **98.50%** with stable validation convergence and minimal overfitting.
* **Integrated Assistant:** Powered by an advanced AI Chatbot to assist clinicians with system workflows and medical result interpretation.

---

## 💻 Technical Stack
* **Frontend UI:** React.js, HTML5, CSS3, Bootstrap, Figma (UI/UX Design)
* **Backend API & AI Core:** Python, TensorFlow/Keras, EfficientNetB3, Integration via RESTful APIs.
