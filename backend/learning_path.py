from models import db, LearningPath, Result, Question, Topic
from datetime import datetime, timedelta
import numpy as np

class LearningPathGenerator:
    def generate(self, student_id):
        results = Result.query.filter_by(student_id=student_id).filter(Result.is_malpractice.is_not(True)).order_by(Result.attempted_at).all()
        existing_paths = LearningPath.query.filter_by(student_id=student_id).all()
        if existing_paths:
            db.session.query(LearningPath).filter_by(student_id=student_id).delete()

        weak_topics = self._get_weak_topics(results)
        all_topics = self._get_all_topics()
        strong_topics = self._get_strong_topics(results)

        sorted_topics = []
        for topic in weak_topics:
            if topic not in sorted_topics:
                sorted_topics.append(topic)
        for topic in all_topics:
            if topic not in sorted_topics:
                sorted_topics.append(topic)

        topic_difficulty = {}
        for r in results:
            if r.answers_detail:
                for detail in r.answers_detail:
                    t = detail.get('topic', 'General')
                    if t not in topic_difficulty:
                        topic_difficulty[t] = []
                    topic_difficulty[t].append(detail.get('is_correct', False))

        def topic_score(topic):
            if topic in topic_difficulty:
                correct = sum(topic_difficulty[topic])
                total = len(topic_difficulty[topic])
                return correct / total if total > 0 else 0.5
            return 0.5

        sorted_topics.sort(key=lambda t: topic_score(t))

        path = []
        for i, topic in enumerate(sorted_topics):
            week_num = (i // 2) + 1
            lp = LearningPath(
                student_id=student_id,
                week_number=week_num,
                topic=topic,
                status='completed' if topic in strong_topics else 'pending'
            )
            db.session.add(lp)
            path.append({
                'week': week_num,
                'topic': topic,
                'status': 'completed' if topic in strong_topics else 'pending'
            })

        db.session.commit()
        return path

    def _get_weak_topics(self, results):
        topic_stats = {}
        for r in results:
            if r.answers_detail:
                for detail in r.answers_detail:
                    topic = detail.get('topic', 'General')
                    if topic not in topic_stats:
                        topic_stats[topic] = {'correct': 0, 'total': 0}
                    topic_stats[topic]['total'] += 1
                    if detail.get('is_correct'):
                        topic_stats[topic]['correct'] += 1
        weak = []
        for topic, stats in topic_stats.items():
            score = (stats['correct'] / stats['total'] * 100) if stats['total'] > 0 else 0
            if score < 60:
                weak.append(topic)
        return list(set(weak))

    def _get_strong_topics(self, results):
        topic_stats = {}
        for r in results:
            if r.answers_detail:
                for detail in r.answers_detail:
                    topic = detail.get('topic', 'General')
                    if topic not in topic_stats:
                        topic_stats[topic] = {'correct': 0, 'total': 0}
                    topic_stats[topic]['total'] += 1
                    if detail.get('is_correct'):
                        topic_stats[topic]['correct'] += 1
        strong = []
        for topic, stats in topic_stats.items():
            score = (stats['correct'] / stats['total'] * 100) if stats['total'] > 0 else 0
            if score >= 80:
                strong.append(topic)
        return list(set(strong))

    def _get_all_topics(self):
        topics = Topic.query.all()
        if topics:
            return [t.name for t in topics]
        return ['Arrays', 'Strings', 'Loops', 'Functions', 'OOP', 'Recursion', 'Sorting', 'Searching', 'Linked Lists', 'Trees', 'Graphs', 'Dynamic Programming']

    def get_path(self, student_id):
        learning_paths = LearningPath.query.filter_by(student_id=student_id).order_by(LearningPath.week_number).all()
        if not learning_paths:
            return self.generate(student_id)

        path = {}
        for lp in learning_paths:
            week = f"Week {lp.week_number}"
            if week not in path:
                path[week] = []
            path[week].append({
                'topic': lp.topic,
                'status': lp.status,
                'score': lp.score,
                'completed_at': lp.completed_at.isoformat() if lp.completed_at else None
            })
        return path

    def update_progress(self, student_id, quiz_id, score):
        learning_paths = LearningPath.query.filter_by(student_id=student_id, status='pending').first()
        if learning_paths:
            learning_paths.status = 'completed'
            learning_paths.score = score
            learning_paths.completed_at = datetime.utcnow()
            db.session.commit()
        return self.generate(student_id)

learning_path_generator = LearningPathGenerator()
