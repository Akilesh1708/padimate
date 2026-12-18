import numpy as np
from models import Result


class ExplainableAI:
    def __init__(self):
        self.feature_names = ['score', 'response_time', 'retry_count', 'mistake_frequency',
                              'accuracy', 'learning_speed', 'consistency', 'confidence']

    def explain_level(self, student_id):
        results = Result.query.filter_by(student_id=student_id).filter(Result.is_malpractice.is_not(True)).order_by(Result.attempted_at.desc()).all()
        if not results:
            return None

        latest = results[0]
        all_results = results

        avg_score = np.mean([r.score for r in all_results])
        avg_response = np.mean([r.response_time for r in all_results if r.response_time])
        avg_mistakes = np.mean([r.mistake_frequency for r in all_results])
        total_retries = sum(r.retry_count for r in all_results)
        total_correct = sum(r.correct_answers for r in all_results)
        total_q = sum(r.total_questions for r in all_results)
        accuracy = (total_correct / total_q * 100) if total_q else 0
        consistency = self._calc_consistency(all_results)
        confidence = self._calc_confidence(all_results)

        features = {
            'score': avg_score,
            'response_time': avg_response,
            'retry_count': total_retries,
            'mistake_frequency': avg_mistakes,
            'accuracy': accuracy,
            'consistency': consistency,
            'confidence': confidence
        }

        reasons = []
        weights = {}

        if avg_score < 40:
            reasons.append({'factor': 'Low Score', 'impact': 'high', 'detail': f'Average score {avg_score:.1f}% is below 40%'})
            weights['score'] = -0.3
        elif avg_score < 70:
            reasons.append({'factor': 'Moderate Score', 'impact': 'medium', 'detail': f'Average score {avg_score:.1f}% is between 40-70%'})
            weights['score'] = -0.1
        else:
            reasons.append({'factor': 'Good Score', 'impact': 'positive', 'detail': f'Average score {avg_score:.1f}% is above 70%'})
            weights['score'] = 0.3

        if avg_mistakes > 50:
            reasons.append({'factor': 'High Mistake Frequency', 'impact': 'high', 'detail': f'Average mistake rate {avg_mistakes:.1f}% is very high'})
            weights['mistakes'] = -0.25
        elif avg_mistakes > 25:
            reasons.append({'factor': 'Moderate Mistakes', 'impact': 'medium', 'detail': f'Average mistake rate {avg_mistakes:.1f}% needs improvement'})
            weights['mistakes'] = -0.1
        else:
            reasons.append({'factor': 'Low Mistakes', 'impact': 'positive', 'detail': f'Average mistake rate {avg_mistakes:.1f}% is low'})
            weights['mistakes'] = 0.2

        if avg_response > 300:
            reasons.append({'factor': 'High Response Time', 'impact': 'medium', 'detail': f'Average response time {avg_response:.0f}s indicates hesitation'})
            weights['time'] = -0.15
        elif avg_response > 120:
            reasons.append({'factor': 'Moderate Response Time', 'impact': 'low', 'detail': f'Average response time {avg_response:.0f}s is acceptable'})
            weights['time'] = -0.05
        else:
            reasons.append({'factor': 'Fast Response', 'impact': 'positive', 'detail': f'Average response time {avg_response:.0f}s shows quick thinking'})
            weights['time'] = 0.15

        if accuracy < 40:
            reasons.append({'factor': 'Low Accuracy', 'impact': 'high', 'detail': f'Overall accuracy {accuracy:.1f}% is critically low'})
            weights['accuracy'] = -0.2
        elif accuracy < 70:
            reasons.append({'factor': 'Moderate Accuracy', 'impact': 'medium', 'detail': f'Overall accuracy {accuracy:.1f}% needs improvement'})
            weights['accuracy'] = -0.1
        else:
            reasons.append({'factor': 'High Accuracy', 'impact': 'positive', 'detail': f'Overall accuracy {accuracy:.1f}% is excellent'})
            weights['accuracy'] = 0.25

        if consistency < 40:
            reasons.append({'factor': 'Poor Consistency', 'impact': 'high', 'detail': 'Performance varies significantly between quizzes'})
            weights['consistency'] = -0.2
        elif consistency < 70:
            reasons.append({'factor': 'Inconsistent', 'impact': 'medium', 'detail': 'Performance shows some variation'})
            weights['consistency'] = -0.1
        else:
            reasons.append({'factor': 'Consistent Performer', 'impact': 'positive', 'detail': 'Steady performance across quizzes'})
            weights['consistency'] = 0.2

        if total_retries > 3:
            reasons.append({'factor': 'Frequent Retries', 'impact': 'medium', 'detail': f'High retry count ({total_retries}) suggests difficulty grasping concepts'})
            weights['retries'] = -0.15
        else:
            reasons.append({'factor': 'Few Retries', 'impact': 'positive', 'detail': f'Low retry count ({total_retries}) shows good first-attempt performance'})
            weights['retries'] = 0.1

        total_weight = sum(weights.values())
        if total_weight >= 0.5:
            level = 'Advanced'
        elif total_weight >= -0.1:
            level = 'Intermediate'
        else:
            level = 'Beginner'

        importances = {k: abs(v) for k, v in weights.items()}
        sorted_features = sorted(importances.items(), key=lambda x: x[1], reverse=True)
        feature_importance = [{'feature': k, 'importance': v} for k, v in sorted_features]

        return {
            'learning_level': level,
            'reasons': reasons,
            'feature_importance': feature_importance,
            'metrics': features,
            'total_weight': round(total_weight, 2),
            'color': '#4CAF50' if level == 'Advanced' else '#FF9800' if level == 'Intermediate' else '#f44336'
        }

    def _calc_consistency(self, results):
        if len(results) < 3:
            return 100.0
        scores = [r.score for r in results]
        std_dev = np.std(scores)
        return max(0, min(100, 100 - (std_dev * 2)))

    def _calc_confidence(self, results):
        if not results:
            return 0
        avg_score = np.mean([r.score for r in results])
        avg_time = np.mean([r.response_time for r in results if r.response_time])
        time_factor = max(0, 100 - (avg_time / 10))
        return max(0, min(100, avg_score * 0.6 + time_factor * 0.4))

explainable_ai = ExplainableAI()
