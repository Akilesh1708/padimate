from models import db, Notification
from datetime import datetime

class NotificationService:
    def create_notification(self, student_id, title, message, notification_type='general'):
        notification = Notification(
            student_id=student_id,
            title=title,
            message=message,
            notification_type=notification_type
        )
        db.session.add(notification)
        db.session.commit()
        return notification

    def get_notifications(self, student_id, unread_only=False):
        query = Notification.query.filter_by(student_id=student_id)
        if unread_only:
            query = query.filter_by(is_read=False)
        notifications = query.order_by(Notification.created_at.desc()).limit(50).all()
        return [{
            'id': n.id,
            'title': n.title,
            'message': n.message,
            'type': n.notification_type,
            'is_read': n.is_read,
            'created_at': n.created_at.isoformat()
        } for n in notifications]

    def mark_as_read(self, notification_id):
        notification = Notification.query.get(notification_id)
        if notification:
            notification.is_read = True
            db.session.commit()
            return True
        return False

    def mark_all_read(self, student_id):
        Notification.query.filter_by(student_id=student_id, is_read=False).update({'is_read': True})
        db.session.commit()
        return True

    def get_unread_count(self, student_id):
        return Notification.query.filter_by(student_id=student_id, is_read=False).count()

    def get_weekly_report(self, student_id):
        from models import Result
        week_ago = datetime.utcnow() - __import__('datetime').timedelta(days=7)
        results = Result.query.filter(Result.student_id == student_id, Result.attempted_at >= week_ago, Result.is_malpractice.is_not(True)).all()
        if results:
            avg_score = sum(r.score for r in results) / len(results)
            total_quizzes = len(results)
            message = f'This week: {total_quizzes} quizzes, average score {avg_score:.1f}%'
        else:
            message = 'No quizzes taken this week. Keep learning!'
        self.create_notification(student_id, 'Weekly Report', message, 'weekly_report')

notification_service = NotificationService()
