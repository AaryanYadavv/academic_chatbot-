# 🎓 AcadBot — AI Academic Support Chatbot

A Python Flask + Gemini 2.5 Flash powered academic support chatbot that helps students with syllabus queries, exam rules, assessments, deadlines, and procedures.

---

## 📁 Project Structure

```
acadbot/
├── app.py                  ← Flask backend (main server)
├── requirements.txt        ← Python dependencies
├── .env.example            ← Environment variables template
├── templates/
│   └── index.html          ← Main HTML page (Jinja2 template)
└── static/
    ├── css/
    │   └── style.css       ← All styles
    └── js/
        ├── app.js          ← Main chat logic
        ├── fileHandler.js  ← File upload & preview
        ├── docGen.js       ← PDF/DOCX download trigger
        └── analytics.js    ← Session analytics
```

---

## ⚙️ Setup Instructions

### 1. Install Python dependencies

```bash
pip install -r requirements.txt
```

### 2. Get a free Gemini API Key

1. Go to [aistudio.google.com](https://aistudio.google.com)
2. Sign in with your Google account
3. Click **"Get API key"** → **"Create API key"**
4. Copy the key (starts with `AIza...`)

### 3. (Optional) Set API key in .env

```bash
cp .env.example .env
# Edit .env and add your key:
# GEMINI_API_KEY=AIza...
```

### 4. Run the app

```bash
python app.py
```

### 5. Open in browser

```
http://localhost:5000
```

---

## 🚀 Features

| Feature | Description |
|---|---|
| 💬 Chat Interface | Multi-turn conversation with Gemini 2.5 Flash |
| 📁 File Upload | Upload PDF, images, DOCX, TXT, CSV |
| 🖼️ Image Reading | Gemini reads and understands images of syllabus |
| 📄 PDF Generation | Generate study plans, schedules as PDF |
| 📃 DOCX Generation | Generate formatted Word documents |
| 📊 Analytics | Session stats — queries, files, docs generated |
| 🗂️ Topic Sidebar | Filter by Syllabus, Exams, Assessments, etc. |
| 💾 Chat History | Saved in browser localStorage |

---

## 📦 Deliverables Covered

- ✅ Chatbot User Interface
- ✅ NLP-based Intent Classification (Gemini 2.5 Flash)
- ✅ Knowledge Base (via system prompt + file upload)
- ✅ Chat History & Analytics Module
- ✅ Accuracy and Response Evaluation (intent tagging)
- ✅ PDF & DOCX Export

---

## 🔧 Tech Stack

- **Backend**: Python, Flask
- **AI/LLM**: Google Gemini 2.5 Flash (`google-generativeai`)
- **PDF Generation**: ReportLab
- **DOCX Generation**: python-docx
- **Frontend**: HTML, CSS, Vanilla JavaScript
