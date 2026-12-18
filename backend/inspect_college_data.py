import sqlite3, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
con = sqlite3.connect(r"D:\Padimate\backend\instance\cognitive_analyzer.db")
cur = con.cursor()
print("== COLLEGES ==")
for r in cur.execute("SELECT id, name, code FROM colleges ORDER BY id"):
    print(r)
print("== ASSESSMENTS ==")
for r in cur.execute(
    "SELECT id, college_id, created_by, name, subject, department, year, section, duration_minutes, total_marks, passing_marks, start_at, end_at, result_visible FROM college_assessments ORDER BY id"
):
    print(r)
print("== ASSESSMENT QUESTIONS ==")
for r in cur.execute("SELECT assessment_id, kind, question_id, marks FROM college_assessment_questions ORDER BY assessment_id, id"):
    print(r)
print("== STUDENTS ==")
for r in cur.execute("SELECT id, name, email, college_id, department, year, section FROM students ORDER BY id"):
    print(r)
print("== ADMINS ==")
for r in cur.execute("SELECT id, username, email, role, college_id, department, can_create_assessments FROM admin ORDER BY id"):
    print(r)
con.close()
