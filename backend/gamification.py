from models import db, Student, Achievement, Badge, ActivityLog, Notification, Result
from datetime import datetime, date, timedelta
import numpy as np

class GamificationEngine:
    XP_PER_QUIZ = 50
    XP_PER_CORRECT = 10
    XP_STREAK_BONUS = 20
    COINS_PER_QUIZ = 10
    COINS_PER_CORRECT = 2

    def __init__(self):
        self.badges = {
            'first_quiz': {'name': 'First Steps', 'xp': 50, 'coins': 10, 'icon': 'bi-star'},
            'score_100': {'name': 'Perfect Score', 'xp': 100, 'coins': 25, 'icon': 'bi-trophy'},
            'five_quizzes': {'name': 'Quiz Machine', 'xp': 200, 'coins': 50, 'icon': 'bi-lightning'},
            'ten_quizzes': {'name': 'Dedicated Learner', 'xp': 500, 'coins': 100, 'icon': 'bi-award'},
            'streak_3': {'name': '3-Day Streak', 'xp': 75, 'coins': 20, 'icon': 'bi-fire'},
            'streak_7': {'name': 'One Week Strong', 'xp': 200, 'coins': 50, 'icon': 'bi-fire'},
            'streak_30': {'name': 'Monthly Warrior', 'xp': 1000, 'coins': 200, 'icon': 'bi-fire'},
            'advanced': {'name': 'Advanced Learner', 'xp': 300, 'coins': 75, 'icon': 'bi-graph-up-arrow'},
            'speed_demon': {'name': 'Speed Demon', 'xp': 150, 'coins': 40, 'icon': 'bi-clock'},
            'consistent': {'name': 'Consistent Performer', 'xp': 250, 'coins': 60, 'icon': 'bi-bar-chart-line'},
            'improver': {'name': 'Most Improved', 'xp': 200, 'coins': 50, 'icon': 'bi-arrow-up-circle'},
            'topic_master': {'name': 'Topic Master', 'xp': 300, 'coins': 75, 'icon': 'bi-book'}
        }

    def process_quiz_result(self, student_id, result):
        student = Student.query.get(student_id)
        if not student:
            return

        xp_earned = self.XP_PER_QUIZ + (result.correct_answers * self.XP_PER_CORRECT)
        coins_earned = self.COINS_PER_QUIZ + (result.correct_answers * self.COINS_PER_CORRECT)

        today = date.today()
        if student.last_active_date:
            if student.last_active_date == today - timedelta(days=1):
                student.streak_days += 1
                if student.streak_days >= 3:
                    xp_earned += self.XP_STREAK_BONUS * min(student.streak_days // 3, 3)
            elif student.last_active_date != today:
                student.streak_days = 1
        else:
            student.streak_days = 1

        student.last_active_date = today
        student.xp_points = (student.xp_points or 0) + xp_earned
        student.coins = (student.coins or 0) + coins_earned
        student.level = max(1, (student.xp_points or 0) // 500 + 1)

        activity = ActivityLog(
            student_id=student_id,
            activity_type='quiz_completed',
            description=f'Completed quiz with score {result.score:.1f}%',
            xp_earned=xp_earned,
            coins_earned=coins_earned
        )
        db.session.add(activity)
        self._check_badges(student, result)
        db.session.commit()

    def _check_badges(self, student, result):
        all_results = Result.query.filter_by(student_id=student.id).filter(Result.is_malpractice.is_not(True)).all()
        existing_badges = [a.badge_name for a in Achievement.query.filter_by(student_id=student.id).all()]

        checks = {
            'first_quiz': len(all_results) >= 1,
            'score_100': result.score >= 99.9,
            'five_quizzes': len(all_results) >= 5,
            'ten_quizzes': len(all_results) >= 10,
            'streak_3': (student.streak_days or 0) >= 3,
            'streak_7': (student.streak_days or 0) >= 7,
            'streak_30': (student.streak_days or 0) >= 30,
            'advanced': len([r for r in all_results if r.score >= 80]) >= 3,
            'speed_demon': result.response_time and result.response_time < 60 and result.score >= 80,
            'consistent': self._check_consistency(student.id),
            'improver': self._check_improvement(student.id),
            'topic_master': self._check_topic_mastery(student.id),
        }

        for badge_key, earned in checks.items():
            if earned and badge_key not in existing_badges:
                badge_info = self.badges[badge_key]
                achievement = Achievement(
                    student_id=student.id,
                    badge_name=badge_info['name'],
                    badge_type=badge_key,
                    description=f'Earned for: {badge_info["name"]}',
                    xp_rewarded=badge_info['xp'],
                    coins_rewarded=badge_info['coins']
                )
                db.session.add(achievement)
                student.xp_points = (student.xp_points or 0) + badge_info['xp']
                student.coins = (student.coins or 0) + badge_info['coins']

                notification = Notification(
                    student_id=student.id,
                    title='Achievement Unlocked!',
                    message=f'Congratulations! You earned the "{badge_info["name"]}" badge! +{badge_info["xp"]} XP',
                    notification_type='achievement'
                )
                db.session.add(notification)

    def _check_consistency(self, student_id):
        results = Result.query.filter_by(student_id=student_id).filter(Result.is_malpractice.is_not(True)).order_by(Result.attempted_at).all()
        if len(results) < 3:
            return False
        scores = [r.score for r in results]
        std_dev = np.std(scores)
        return std_dev < 15

    def _check_improvement(self, student_id):
        results = Result.query.filter_by(student_id=student_id).filter(Result.is_malpractice.is_not(True)).order_by(Result.attempted_at).all()
        if len(results) < 3:
            return False
        first_half = np.mean([r.score for r in results[:len(results)//2]])
        second_half = np.mean([r.score for r in results[len(results)//2:]])
        return (second_half - first_half) > 15

    def _check_topic_mastery(self, student_id):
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
        mastered = sum(1 for t in topic_stats.values() if t['total'] >= 5 and (t['correct']/t['total']) >= 0.8)
        return mastered >= 3

    def get_student_stats(self, student_id):
        student = Student.query.get(student_id)
        if not student:
            return None
        achievements = Achievement.query.filter_by(student_id=student_id).all()
        activity = ActivityLog.query.filter_by(student_id=student_id).order_by(ActivityLog.created_at.desc()).limit(20).all()
        return {
            'xp': student.xp_points or 0,
            'coins': student.coins or 0,
            'level': student.level or 1,
            'streak_days': student.streak_days or 0,
            'badges': len(achievements),
            'badge_list': [{'name': a.badge_name, 'type': a.badge_type, 'unlocked_at': a.unlocked_at.isoformat()} for a in achievements],
            'recent_activity': [{
                'type': a.activity_type,
                'description': a.description,
                'xp': a.xp_earned,
                'coins': a.coins_earned,
                'time': a.created_at.isoformat()
            } for a in activity],
            'next_level_xp': ((student.level or 1) * 500),
            'current_level_xp': ((student.level or 1) - 1) * 500,
            'xp_progress': ((student.xp_points or 0) - ((student.level or 1) - 1) * 500) / 500 * 100
        }

gamification_engine = GamificationEngine()
