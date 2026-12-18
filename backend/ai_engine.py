import numpy as np
from datetime import datetime, timedelta
from models import Result, Quiz, Question

class CognitiveProfile:
    def __init__(self, student_id):
        self.student_id = student_id
        self.results = []
        self.profile = {}

    def analyze(self):
        results = Result.query.filter_by(student_id=self.student_id).filter(Result.is_malpractice.is_not(True)).order_by(Result.attempted_at).all()
        if not results:
            return None
        self.results = results
        self.profile = {
            'learning_speed': self._calc_learning_speed(),
            'accuracy': self._calc_accuracy(),
            'response_time_avg': self._calc_avg_response_time(),
            'retry_count': self._calc_retry_count(),
            'mistake_frequency': self._calc_mistake_frequency(),
            'topic_mastery': self._calc_topic_mastery(),
            'improvement_rate': self._calc_improvement_rate(),
            'quiz_consistency': self._calc_consistency(),
            'confidence_level': self._calc_confidence(),
            'guessing_behavior': self._calc_guessing_score(),
            'weak_topics': self._detect_weak_topics(),
            'strong_topics': self._detect_strong_topics(),
            'overall_score': self._calc_overall_score(),
        }
        return self.profile

    def _calc_learning_speed(self):
        if len(self.results) < 2:
            return 50.0
        score_changes = []
        for i in range(1, len(self.results)):
            diff = self.results[i].score - self.results[i-1].score
            score_changes.append(diff)
        avg_change = np.mean(score_changes)
        return max(0, min(100, 50 + avg_change))

    def _calc_accuracy(self):
        total_correct = sum(r.correct_answers for r in self.results)
        total = sum(r.total_questions for r in self.results)
        return (total_correct / total * 100) if total > 0 else 0

    def _calc_avg_response_time(self):
        times = [r.response_time for r in self.results if r.response_time]
        return np.mean(times) if times else 0

    def _calc_retry_count(self):
        return max(r.retry_count for r in self.results) if self.results else 0

    def _calc_mistake_frequency(self):
        return np.mean([r.mistake_frequency for r in self.results]) if self.results else 0

    def _calc_topic_mastery(self):
        topic_stats = {}
        for r in self.results:
            if r.answers_detail:
                for detail in r.answers_detail:
                    topic = detail.get('topic', 'General')
                    if topic not in topic_stats:
                        topic_stats[topic] = {'correct': 0, 'total': 0}
                    topic_stats[topic]['total'] += 1
                    if detail.get('is_correct'):
                        topic_stats[topic]['correct'] += 1
        mastery = {}
        for topic, stats in topic_stats.items():
            mastery[topic] = round((stats['correct'] / stats['total'] * 100), 2) if stats['total'] > 0 else 0
        return mastery

    def _calc_improvement_rate(self):
        if len(self.results) < 2:
            return 0
        first_score = self.results[0].score
        last_score = self.results[-1].score
        return round(last_score - first_score, 2)

    def _calc_consistency(self):
        if len(self.results) < 3:
            return 100.0
        scores = [r.score for r in self.results]
        std_dev = np.std(scores)
        max_consistency = 100 - (std_dev * 2)
        return max(0, min(100, max_consistency))

    def _calc_confidence(self):
        if not self.results:
            return 0
        avg_score = np.mean([r.score for r in self.results])
        avg_time = np.mean([r.response_time for r in self.results if r.response_time])
        time_factor = max(0, 100 - (avg_time / 10))
        confidence = (avg_score * 0.6 + time_factor * 0.4)
        return max(0, min(100, confidence))

    def _calc_guessing_score(self):
        if not self.results:
            return 0
        total_questions = sum(r.total_questions for r in self.results)
        incorrect = sum(r.incorrect_answers for r in self.results)
        if total_questions == 0:
            return 0
        incorrect_ratio = incorrect / total_questions
        avg_time = np.mean([r.response_time for r in self.results if r.response_time])
        fast_wrong_ratio = 0
        for r in self.results:
            if r.answers_detail and r.response_time:
                per_q_time = r.response_time / r.total_questions if r.total_questions else 0
                for detail in r.answers_detail:
                    if not detail.get('is_correct') and per_q_time < 5:
                        fast_wrong_ratio += 1
        total_answered = sum(r.total_questions for r in self.results)
        guessing = ((incorrect_ratio * 0.5) + (fast_wrong_ratio / max(total_answered, 1)) * 0.5) * 100
        return min(100, guessing)

    def _detect_weak_topics(self):
        mastery = self._calc_topic_mastery()
        return [topic for topic, score in mastery.items() if score < 50]

    def _detect_strong_topics(self):
        mastery = self._calc_topic_mastery()
        return [topic for topic, score in mastery.items() if score >= 80]

    def _calc_overall_score(self):
        if not self.profile:
            return 0
        weights = {'accuracy': 0.25, 'learning_speed': 0.15, 'quiz_consistency': 0.15,
                   'confidence_level': 0.15, 'mistake_frequency': 0.15, 'response_time_avg': 0.15}
        scores = {
            'accuracy': self.profile.get('accuracy', 0),
            'learning_speed': self.profile.get('learning_speed', 50),
            'quiz_consistency': self.profile.get('quiz_consistency', 50),
            'confidence_level': self.profile.get('confidence_level', 50),
            'mistake_frequency': 100 - self.profile.get('mistake_frequency', 50),
            'response_time_avg': max(0, 100 - (self.profile.get('response_time_avg', 300) / 10))
        }
        total = sum(scores[k] * weights[k] for k in weights)
        return round(total, 2)

    def get_weekly_progress(self):
        from models import db
        results = Result.query.filter_by(student_id=self.student_id).filter(Result.is_malpractice.is_not(True)).order_by(Result.attempted_at).all()
        weekly = {}
        for r in results:
            week = r.attempted_at.isocalendar()[1]
            year = r.attempted_at.year
            key = f"{year}-W{week:02d}"
            if key not in weekly:
                weekly[key] = {'scores': [], 'count': 0}
            weekly[key]['scores'].append(r.score)
            weekly[key]['count'] += 1
        progress = []
        for week, data in sorted(weekly.items()):
            progress.append({
                'week': week,
                'avg_score': round(np.mean(data['scores']), 2),
                'quiz_count': data['count']
            })
        return progress

    def get_monthly_progress(self):
        from models import db
        results = Result.query.filter_by(student_id=self.student_id).filter(Result.is_malpractice.is_not(True)).order_by(Result.attempted_at).all()
        monthly = {}
        for r in results:
            key = r.attempted_at.strftime('%Y-%m')
            if key not in monthly:
                monthly[key] = {'scores': [], 'count': 0}
            monthly[key]['scores'].append(r.score)
            monthly[key]['count'] += 1
        progress = []
        for month, data in sorted(monthly.items()):
            progress.append({
                'month': month,
                'avg_score': round(np.mean(data['scores']), 2),
                'quiz_count': data['count']
            })
        return progress
