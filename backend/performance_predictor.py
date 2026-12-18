import numpy as np
from sklearn.linear_model import LinearRegression
from models import Result, Prediction
from datetime import datetime

class PerformancePredictor:
    def __init__(self):
        self.model = LinearRegression()

    def predict(self, student_id):
        results = Result.query.filter_by(student_id=student_id).filter(Result.is_malpractice.is_not(True)).order_by(Result.attempted_at).all()
        if len(results) < 2:
            return {
                'predicted_score': 0,
                'pass_probability': 0,
                'risk_level': 'Insufficient Data',
                'expected_improvement': 0,
                'expected_level': 'Not Assessed'
            }

        X = np.array(range(len(results))).reshape(-1, 1)
        y = np.array([r.score for r in results])
        self.model.fit(X, y)
        next_quiz = np.array([[len(results)]])
        predicted = self.model.predict(next_quiz)[0]
        predicted = max(0, min(100, predicted))

        recent_scores = y[-3:] if len(y) >= 3 else y
        avg_recent = np.mean(recent_scores)
        improvement = predicted - avg_recent

        improvement_rate = 0
        if len(results) >= 2:
            first_half = np.mean(y[:len(y)//2])
            second_half = np.mean(y[len(y)//2:])
            improvement_rate = second_half - first_half

        pass_prob = max(0, min(100, predicted * 0.7 + avg_recent * 0.3))
        if predicted >= 70:
            risk = 'Low'
            expected_level = 'Advanced'
        elif predicted >= 40:
            risk = 'Medium'
            expected_level = 'Intermediate'
        else:
            risk = 'High'
            expected_level = 'Beginner'

        prediction = Prediction(
            student_id=student_id,
            predicted_score=round(predicted, 2),
            pass_probability=round(pass_prob, 2),
            risk_level=risk,
            expected_improvement=round(max(improvement, improvement_rate), 2),
            expected_level=expected_level
        )

        from models import db
        db.session.add(prediction)
        db.session.commit()

        return {
            'predicted_score': round(predicted, 2),
            'pass_probability': round(pass_prob, 2),
            'risk_level': risk,
            'expected_improvement': round(max(improvement, improvement_rate), 2),
            'expected_level': expected_level,
            'prediction_id': prediction.id
        }

performance_predictor = PerformancePredictor()
