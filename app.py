"""
AcadBot - AI Academic Support Chatbot
Flask + Gemini 2.5 Flash Backend
"""

from flask import Flask, render_template, request, jsonify, send_file, session
import google.generativeai as genai
import os
import base64
import json
import io
from datetime import datetime
from dotenv import load_dotenv

# PDF & DOCX generation
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable
from reportlab.lib.enums import TA_LEFT, TA_CENTER

from docx import Document as DocxDocument
from docx.shared import Pt, RGBColor, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH

load_dotenv()

app = Flask(__name__)
app.secret_key = os.urandom(24)

SYSTEM_PROMPT = """You are AcadBot, a friendly and knowledgeable AI academic support chatbot for a university/college.
You help students with queries about: syllabus, exam rules, internal assessments, deadlines, and procedures.
You can read and analyse uploaded files (PDFs, images, DOCX, text) — always extract relevant information from them.

Rules:
- Be concise but complete (3-6 sentences for simple queries, more for complex ones).
- Use markdown: **bold** for key terms, bullet lists for multiple items, tables for comparisons.
- Always be friendly, professional, and supportive.
- For file uploads: summarise the content and answer the user's question using it.
- When asked to generate a study plan, timetable, or formatted document, structure your response with clear headings and tables.
- If you don't know something specific, say so and suggest where the student can find the information.
"""

# ─────────────────── ROUTES ───────────────────

@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/configure', methods=['POST'])
def configure():
    """Save Gemini API key to session"""
    data = request.json
    api_key = data.get('api_key', '').strip()
    if not api_key:
        return jsonify({'success': False, 'error': 'API key is required'})
    try:
        genai.configure(api_key=api_key)
        model = genai.GenerativeModel('gemini-2.5-flash')
        model.generate_content("Hello")
        session['api_key'] = api_key
        return jsonify({'success': True, 'message': 'Connected to Gemini 2.5 Flash!'})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})


@app.route('/api/chat', methods=['POST'])
def chat():
    """Main chat endpoint — handles text + file uploads"""
    api_key = session.get('api_key')
    if not api_key:
        return jsonify({'success': False, 'error': 'API key not configured. Please set your Gemini API key first.'})

    try:
        genai.configure(api_key=api_key)
        model = genai.GenerativeModel(
            model_name='gemini-2.5-flash',
            system_instruction=SYSTEM_PROMPT
        )

        user_message = request.form.get('message', '')
        history_raw = request.form.get('history', '[]')
        history = json.loads(history_raw)

        # Build content parts
        parts = []
        if user_message:
            parts.append(user_message)

        # Handle uploaded files
        files = request.files.getlist('files')
        file_info = []
        for f in files:
            file_bytes = f.read()
            mime = f.mimetype
            fname = f.filename

            if mime.startswith('image/'):
                parts.append({'mime_type': mime, 'data': file_bytes})
                file_info.append({'name': fname, 'type': 'image', 'mime': mime})
            elif mime == 'application/pdf':
                parts.append({'mime_type': 'application/pdf', 'data': file_bytes})
                file_info.append({'name': fname, 'type': 'pdf', 'mime': mime})
            else:
                # Text-based files
                try:
                    text_content = file_bytes.decode('utf-8')
                    parts.append(f"\n[Uploaded file: {fname}]\n{text_content[:12000]}")
                    file_info.append({'name': fname, 'type': 'text', 'mime': mime})
                except:
                    parts.append(f"\n[Could not read file: {fname}]")

        # Build Gemini history
        gemini_history = []
        for h in history:
            gemini_history.append({
                'role': h['role'],
                'parts': [h['content']]
            })

        # Start chat with history
        chat_session = model.start_chat(history=gemini_history)
        response = chat_session.send_message(parts)
        reply = response.text

        # Detect intent
        intent = detect_intent(user_message)

        return jsonify({
            'success': True,
            'reply': reply,
            'intent': intent,
            'files': file_info,
            'timestamp': datetime.now().strftime('%H:%M')
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})


@app.route('/api/generate/pdf', methods=['POST'])
def generate_pdf():
    """Generate and return a PDF from given content"""
    data = request.json
    content = data.get('content', '')
    title = data.get('title', 'Academic Document')

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4,
                            leftMargin=20*mm, rightMargin=20*mm,
                            topMargin=15*mm, bottomMargin=20*mm)

    styles = getSampleStyleSheet()
    GREEN = colors.HexColor('#1D9E75')
    DARK_GREEN = colors.HexColor('#0F6E56')

    title_style = ParagraphStyle('CustomTitle', parent=styles['Title'],
                                  fontSize=20, textColor=DARK_GREEN,
                                  spaceAfter=6, fontName='Helvetica-Bold')
    heading_style = ParagraphStyle('CustomH1', parent=styles['Heading1'],
                                    fontSize=13, textColor=GREEN,
                                    spaceBefore=12, spaceAfter=4,
                                    fontName='Helvetica-Bold')
    body_style = ParagraphStyle('CustomBody', parent=styles['Normal'],
                                 fontSize=11, spaceAfter=6,
                                 leading=16, fontName='Helvetica')
    bullet_style = ParagraphStyle('CustomBullet', parent=styles['Normal'],
                                   fontSize=11, spaceAfter=4,
                                   leftIndent=15, bulletIndent=5,
                                   leading=15, fontName='Helvetica')

    story = []

    # Header table
    header_data = [[
        Paragraph(f'<font color="white"><b>AcadBot — AI Academic Support</b></font>', body_style),
        Paragraph(f'<font color="white">{datetime.now().strftime("%d %b %Y")}</font>', body_style)
    ]]
    header_table = Table(header_data, colWidths=[130*mm, 40*mm])
    header_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), GREEN),
        ('TEXTCOLOR', (0,0), (-1,-1), colors.white),
        ('PADDING', (0,0), (-1,-1), 8),
        ('ALIGN', (1,0), (1,0), 'RIGHT'),
    ]))
    story.append(header_table)
    story.append(Spacer(1, 12))

    # Title
    story.append(Paragraph(title[:100], title_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=GREEN, spaceAfter=10))

    # Parse content lines
    lines = content.split('\n')
    for line in lines:
        line = line.strip()
        if not line:
            story.append(Spacer(1, 4))
            continue
        # Clean markdown bold
        line = line.replace('**', '')
        if line.startswith('### ') or line.startswith('## ') or line.startswith('# '):
            text = line.lstrip('#').strip()
            story.append(Paragraph(text, heading_style))
        elif line.startswith('- ') or line.startswith('• '):
            text = line[2:].strip()
            story.append(Paragraph(f'• {text}', bullet_style))
        elif line.startswith('|'):
            # Table row — skip for now, handled as text
            story.append(Paragraph(line, body_style))
        else:
            story.append(Paragraph(line, body_style))

    # Footer
    story.append(Spacer(1, 20))
    story.append(HRFlowable(width="100%", thickness=0.5, color=colors.grey))
    story.append(Spacer(1, 4))
    footer_style = ParagraphStyle('Footer', parent=styles['Normal'],
                                   fontSize=8, textColor=colors.grey,
                                   alignment=TA_CENTER)
    story.append(Paragraph('Generated by AcadBot · AI Academic Support Chatbot', footer_style))

    doc.build(story)
    buffer.seek(0)

    safe_title = title[:40].replace(' ', '_').replace('/', '_')
    return send_file(buffer, as_attachment=True,
                     download_name=f'AcadBot_{safe_title}.pdf',
                     mimetype='application/pdf')


@app.route('/api/generate/docx', methods=['POST'])
def generate_docx():
    """Generate and return a DOCX from given content"""
    data = request.json
    content = data.get('content', '')
    title = data.get('title', 'Academic Document')

    doc = DocxDocument()

    # Page margins
    for section in doc.sections:
        section.top_margin = Inches(1)
        section.bottom_margin = Inches(1)
        section.left_margin = Inches(1)
        section.right_margin = Inches(1)

    # Title
    title_para = doc.add_paragraph()
    title_run = title_para.add_run(title[:100])
    title_run.bold = True
    title_run.font.size = Pt(20)
    title_run.font.color.rgb = RGBColor(0x0F, 0x6E, 0x56)
    title_run.font.name = 'Arial'
    title_para.space_after = Pt(4)

    # Date subtitle
    date_para = doc.add_paragraph()
    date_run = date_para.add_run(f'Generated by AcadBot  ·  {datetime.now().strftime("%d %b %Y")}')
    date_run.font.size = Pt(9)
    date_run.font.color.rgb = RGBColor(0x88, 0x87, 0x80)
    date_run.font.name = 'Arial'
    date_para.space_after = Pt(12)

    # Divider paragraph border
    div_para = doc.add_paragraph()
    from docx.oxml.ns import qn
    from docx.oxml import OxmlElement
    pPr = div_para._p.get_or_add_pPr()
    pBdr = OxmlElement('w:pBdr')
    bottom = OxmlElement('w:bottom')
    bottom.set(qn('w:val'), 'single')
    bottom.set(qn('w:sz'), '6')
    bottom.set(qn('w:space'), '1')
    bottom.set(qn('w:color'), '1D9E75')
    pBdr.append(bottom)
    pPr.append(pBdr)
    div_para.space_after = Pt(10)

    # Content
    lines = content.split('\n')
    for line in lines:
        line = line.strip()
        if not line:
            doc.add_paragraph().space_after = Pt(4)
            continue
        line_clean = line.replace('**', '')
        if line.startswith('### ') or line.startswith('## ') or line.startswith('# '):
            text = line_clean.lstrip('#').strip()
            h = doc.add_paragraph()
            r = h.add_run(text)
            r.bold = True
            r.font.size = Pt(13)
            r.font.color.rgb = RGBColor(0x1D, 0x9E, 0x75)
            r.font.name = 'Arial'
            h.space_before = Pt(10)
            h.space_after = Pt(4)
        elif line.startswith('- ') or line.startswith('• '):
            text = line_clean[2:].strip()
            p = doc.add_paragraph(style='List Bullet')
            r = p.add_run(text)
            r.font.size = Pt(11)
            r.font.name = 'Arial'
            p.space_after = Pt(3)
        else:
            p = doc.add_paragraph()
            r = p.add_run(line_clean)
            r.font.size = Pt(11)
            r.font.name = 'Arial'
            p.space_after = Pt(5)

    # Footer
    footer = doc.sections[0].footer
    footer_para = footer.paragraphs[0]
    footer_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
    footer_run = footer_para.add_run('Generated by AcadBot · AI Academic Support Chatbot')
    footer_run.font.size = Pt(8)
    footer_run.font.color.rgb = RGBColor(0x88, 0x87, 0x80)

    buffer = io.BytesIO()
    doc.save(buffer)
    buffer.seek(0)

    safe_title = title[:40].replace(' ', '_').replace('/', '_')
    return send_file(buffer, as_attachment=True,
                     download_name=f'AcadBot_{safe_title}.docx',
                     mimetype='application/vnd.openxmlformats-officedocument.wordprocessingml.document')


@app.route('/api/export/chat/pdf', methods=['POST'])
def export_chat_pdf():
    """Export full chat history as PDF"""
    data = request.json
    history = data.get('history', [])
    content = f"Chat Export — {datetime.now().strftime('%d %b %Y %H:%M')}\n{'─'*60}\n\n"
    for msg in history:
        role = 'You' if msg['role'] == 'user' else 'AcadBot'
        content += f"{role}:\n{msg['content']}\n\n"
    # Reuse PDF generator
    request._cached_data = json.dumps({'content': content, 'title': 'Chat Export'}).encode()
    return generate_pdf.__wrapped__(content, 'Chat Export') if hasattr(generate_pdf, '__wrapped__') else _make_pdf(content, 'Chat Export')


def _make_pdf(content, title):
    """Internal helper to generate PDF buffer"""
    req_data = {'content': content, 'title': title}
    with app.test_request_context(json=req_data):
        pass
    # Just call generate_pdf logic inline
    from flask import Request
    import werkzeug
    return generate_pdf()


# ─────────────────── INTENT DETECTION ───────────────────
def detect_intent(text):
    text = (text or '').lower()
    intents = {
        'syllabus':     ['syllabus','subject','topic','unit','module','curriculum','course'],
        'exams':        ['exam','test','paper','marks','pass','fail','reval','hall ticket'],
        'assessments':  ['internal','assessment','assignment','cia','ia','unit test'],
        'deadlines':    ['deadline','due','submission','late','extension','when'],
        'procedures':   ['procedure','how to','apply','application','form','process','shortage'],
    }
    for intent, keywords in intents.items():
        if any(k in text for k in keywords):
            return intent
    return 'general'


if __name__ == '__main__':
    app.run(debug=True, port=5000)
