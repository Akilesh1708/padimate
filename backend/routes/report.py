import ast
from flask import Blueprint, request, jsonify, send_file
from models import db, Student, Result, Recommendation
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.graphics.shapes import Drawing
from reportlab.graphics.charts.barcharts import VerticalBarChart
import tempfile
from datetime import datetime

report_bp = Blueprint('report', __name__)

def generate_pdf_report(student_id):
    student = Student.query.get_or_404(student_id)
    all_results = Result.query.filter_by(student_id=student_id).order_by(Result.attempted_at).all()
    # Summary calculations use valid attempts only; disqualified attempts are
    # still listed in the history below with their MALPRACTICE status.
    results = [r for r in all_results if not r.is_malpractice]
    disqualified = [r for r in all_results if r.is_malpractice]
    recommendation = Recommendation.query.filter_by(student_id=student_id).order_by(Recommendation.created_at.desc()).first()

    temp_file = tempfile.NamedTemporaryFile(delete=False, suffix='.pdf', mode='wb')
    doc = SimpleDocTemplate(temp_file.name, pagesize=A4)
    styles = getSampleStyleSheet()
    elements = []

    elements.append(Paragraph(f"Learning Performance Report", styles['Title']))
    elements.append(Spacer(1, 20))
    elements.append(Paragraph(f"Student: {student.name}", styles['Heading2']))
    elements.append(Paragraph(f"Email: {student.email}", styles['Normal']))
    elements.append(Paragraph(f"Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')}", styles['Normal']))
    elements.append(Spacer(1, 20))

    if results:
        avg_score = sum(r.score for r in results) / len(results)
        total_correct = sum(r.correct_answers for r in results)
        total_questions = sum(r.total_questions for r in results)
        accuracy = (total_correct / total_questions * 100) if total_questions > 0 else 0

        elements.append(Paragraph("Performance Summary", styles['Heading2']))
        summary_data = [
            ['Metric', 'Value'],
            ['Total Quizzes Taken', str(len(results))],
            ['Disqualified Attempts (Malpractice)', str(len(disqualified))],
            ['Average Score', f"{avg_score:.2f}%"],
            ['Overall Accuracy', f"{accuracy:.2f}%"],
            ['Total Questions Answered', str(total_questions)],
            ['Correct Answers', str(total_correct)],
            ['Incorrect Answers', str(total_questions - total_correct)]
        ]
        summary_table = Table(summary_data, colWidths=[200, 200])
        summary_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#4CAF50')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, -1), 12),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 12),
            ('GRID', (0, 0), (-1, -1), 1, colors.black)
        ]))
        elements.append(summary_table)
        elements.append(Spacer(1, 20))

        elements.append(Paragraph("Quiz History", styles['Heading2']))
        history_data = [['Quiz', 'Status', 'Score', 'Correct', 'Incorrect', 'Date']]
        for r in all_results:
            if r.is_malpractice:
                history_data.append([
                    r.quiz.title[:30],
                    'MALPRACTICE - DISQUALIFIED',
                    '-',
                    '-',
                    '-',
                    r.attempted_at.strftime('%Y-%m-%d') if r.attempted_at else ''
                ])
            else:
                history_data.append([
                    r.quiz.title[:30],
                    'COMPLETED',
                    f"{r.score:.1f}%" if r.score is not None else '-',
                    str(r.correct_answers),
                    str(r.incorrect_answers),
                    r.attempted_at.strftime('%Y-%m-%d') if r.attempted_at else ''
                ])
        history_table = Table(history_data, colWidths=[110, 130, 60, 60, 70, 80])
        history_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#2196F3')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, -1), 10),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
            ('GRID', (0, 0), (-1, -1), 1, colors.black)
        ]))
        elements.append(history_table)
        elements.append(Spacer(1, 20))

    if not results and disqualified:
        # Only disqualified attempts exist: still show them in the history.
        elements.append(Paragraph("Quiz History", styles['Heading2']))
        dq_data = [['Quiz', 'Status', 'Date']]
        for r in disqualified:
            dq_data.append([
                r.quiz.title[:30],
                'MALPRACTICE - DISQUALIFIED',
                r.attempted_at.strftime('%Y-%m-%d') if r.attempted_at else ''
            ])
        dq_table = Table(dq_data, colWidths=[180, 180, 120])
        dq_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#2196F3')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, -1), 10),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
            ('GRID', (0, 0), (-1, -1), 1, colors.black)
        ]))
        elements.append(dq_table)
        elements.append(Spacer(1, 20))

    if recommendation:
        elements.append(Paragraph("Learning Assessment", styles['Heading2']))
        elements.append(Paragraph(f"Current Level: <b>{recommendation.learning_level}</b>", styles['Normal']))
        elements.append(Spacer(1, 10))

        if recommendation.weak_topics:
            elements.append(Paragraph("Areas for Improvement:", styles['Heading3']))
            for topic in recommendation.weak_topics.split(','):
                elements.append(Paragraph(f"• {topic.strip()}", styles['Normal']))
            elements.append(Spacer(1, 10))

        if recommendation.recommended_resources:
            elements.append(Paragraph("Recommended Resources:", styles['Heading3']))
            try:
                resources = ast.literal_eval(recommendation.recommended_resources)
                for resource in resources:
                    elements.append(Paragraph(f"• {resource}", styles['Normal']))
            except:
                elements.append(Paragraph(recommendation.recommended_resources, styles['Normal']))

    elements.append(Spacer(1, 30))
    elements.append(Paragraph("--- End of Report ---", styles['Normal']))

    doc.build(elements)
    return temp_file.name

@report_bp.route('/<int:student_id>', methods=['GET'])
def download_report(student_id):
    try:
        pdf_path = generate_pdf_report(student_id)
        return send_file(
            pdf_path,
            as_attachment=True,
            download_name=f'learning_report_{student_id}.pdf',
            mimetype='application/pdf'
        )
    except Exception as e:
        return jsonify({'error': f'Failed to generate report: {str(e)}'}), 500
