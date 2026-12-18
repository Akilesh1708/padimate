from models import db, Quiz, Question, Result
import numpy as np
from random import sample, shuffle

class AdaptiveQuizEngine:
    def get_adaptive_questions(self, student_id, quiz_id, count=5):
        quiz = Quiz.query.get(quiz_id)
        if not quiz or not quiz.is_adaptive:
            return [], 'medium'

        results = Result.query.filter_by(student_id=student_id).filter(Result.is_malpractice.is_not(True)).order_by(Result.attempted_at.desc()).first()
        if not results:
            difficulty = 'easy'
        elif results.score >= 80:
            difficulty = 'hard'
        elif results.score >= 50:
            difficulty = 'medium'
        else:
            difficulty = 'easy'

        weak_topics = self._get_weak_topics(student_id)

        available = Question.query.filter_by(quiz_id=quiz_id, difficulty=difficulty).all()

        if weak_topics and len(available) < count:
            weak_qs = Question.query.filter(Question.quiz_id == quiz_id, Question.topic.in_(weak_topics)).all()
            available = list(set(available + weak_qs))

        if len(available) > count:
            selected = sample(available, count)
        else:
            selected = available

        shuffle(selected)
        return [{
            'id': q.id,
            'question_text': q.question_text,
            'options': {'A': q.option_a, 'B': q.option_b, 'C': q.option_c, 'D': q.option_d},
            'topic': q.topic,
            'difficulty': q.difficulty
        } for q in selected], difficulty

    def get_next_difficulty(self, student_id):
        results = Result.query.filter_by(student_id=student_id).filter(Result.is_malpractice.is_not(True)).order_by(Result.attempted_at.desc()).limit(3).all()
        if len(results) < 2:
            return 'medium'
        recent_scores = [r.score for r in results]
        avg = np.mean(recent_scores)
        if avg >= 80:
            return 'hard'
        elif avg >= 50:
            return 'medium'
        else:
            return 'easy'

    def generate_personalized_quiz(self, student_id):
        results = Result.query.filter_by(student_id=student_id).filter(Result.is_malpractice.is_not(True)).all()
        weak_topics = self._get_weak_topics(student_id)
        difficulty = self.get_next_difficulty(student_id)

        if not weak_topics:
            available = Question.query.filter_by(difficulty=difficulty).all()
        else:
            available = Question.query.filter(Question.topic.in_(weak_topics), Question.difficulty == difficulty).all()
            if len(available) < 5:
                extra = Question.query.filter_by(difficulty=difficulty).all()
                available = list(set(available + extra))

        count = min(10, len(available))
        if count > 0:
            selected = sample(available, count)
        else:
            selected = []

        shuffle(selected)
        return [{
            'id': q.id,
            'question_text': q.question_text,
            'options': {'A': q.option_a, 'B': q.option_b, 'C': q.option_c, 'D': q.option_d},
            'topic': q.topic,
            'difficulty': q.difficulty
        } for q in selected], difficulty

    def _get_weak_topics(self, student_id):
        results = Result.query.filter_by(student_id=student_id).filter(Result.is_malpractice.is_not(True)).all()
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
            if score < 50:
                weak.append(topic)
        return weak

adaptive_quiz_engine = AdaptiveQuizEngine()
