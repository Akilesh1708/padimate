import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import StandardScaler
import pickle
import os

class CognitiveAnalyzer:
    def __init__(self):
        self.model = RandomForestClassifier(n_estimators=100, random_state=42)
        self.scaler = StandardScaler()
        self.is_trained = False
        self.model_path = os.path.join(os.path.dirname(__file__), 'cognitive_model.pkl')
        self.scaler_path = os.path.join(os.path.dirname(__file__), 'scaler.pkl')

    def _extract_features(self, score, response_time, retry_count, mistake_frequency):
        """Extract features for ML model"""
        features = np.array([[score, response_time, retry_count, mistake_frequency]])
        return features

    def train(self, data=None):
        """Train the model with synthetic data if no data provided"""
        if data is None:
            np.random.seed(42)
            n_samples = 300

            scores = np.random.uniform(0, 100, n_samples)
            response_times = np.random.uniform(10, 600, n_samples)
            retry_counts = np.random.randint(0, 5, n_samples)
            mistake_freqs = np.random.uniform(0, 100, n_samples)

            X = np.column_stack([scores, response_times, retry_counts, mistake_freqs])

            y = []
            for i in range(n_samples):
                s, rt, rc, mf = scores[i], response_times[i], retry_counts[i], mistake_freqs[i]
                score_weight = s * 0.4
                time_penalty = max(0, 50 - rt / 12)
                retry_penalty = max(0, 10 - rc * 3)
                mistake_penalty = max(0, 50 - mf * 0.5)
                total = score_weight + time_penalty + retry_penalty + mistake_penalty

                if total >= 70:
                    y.append('Advanced')
                elif total >= 40:
                    y.append('Intermediate')
                else:
                    y.append('Beginner')

            y = np.array(y)
        else:
            X = data[['score', 'response_time', 'retry_count', 'mistake_frequency']].values
            y = data['learning_level'].values

        X_scaled = self.scaler.fit_transform(X)
        self.model.fit(X_scaled, y)
        self.is_trained = True

        try:
            with open(self.model_path, 'wb') as f:
                pickle.dump(self.model, f)
            with open(self.scaler_path, 'wb') as f:
                pickle.dump(self.scaler, f)
        except:
            pass

        return True

    def load_model(self):
        """Load pre-trained model"""
        try:
            if os.path.exists(self.model_path) and os.path.exists(self.scaler_path):
                with open(self.model_path, 'rb') as f:
                    self.model = pickle.load(f)
                with open(self.scaler_path, 'rb') as f:
                    self.scaler = pickle.load(f)
                self.is_trained = True
                return True
        except:
            pass
        return False

    def predict_level(self, score, response_time, retry_count, mistake_frequency):
        """Predict learning level based on student performance"""
        if not self.is_trained:
            if not self.load_model():
                self.train()

        features = self._extract_features(score, response_time, retry_count, mistake_frequency)
        features_scaled = self.scaler.transform(features)
        prediction = self.model.predict(features_scaled)[0]
        probabilities = self.model.predict_proba(features_scaled)[0]

        return {
            'learning_level': prediction,
            'confidence': float(max(probabilities) * 100),
            'probabilities': {
                level: float(prob) * 100
                for level, prob in zip(self.model.classes_, probabilities)
            }
        }

    def get_recommendations(self, level, weak_topics):
        """Generate personalized learning recommendations"""
        recommendations = {
            'Beginner': {
                'resources': [
                    'Khan Academy - Foundational Mathematics',
                    'Coursera: Learning How to Learn',
                    'Basic concept videos and interactive tutorials',
                    'Practice worksheets with step-by-step solutions',
                    'One-on-one tutoring sessions recommended'
                ],
                'focus_areas': [
                    'Build strong fundamentals',
                    'Practice basic problem-solving',
                    'Develop consistent study habits',
                    'Focus on conceptual understanding'
                ]
            },
            'Intermediate': {
                'resources': [
                    'Coursera - Intermediate Subject Courses',
                    'Interactive coding platforms (LeetCode, HackerRank)',
                    'Online video tutorials with practical examples',
                    'Study group participation recommended',
                    'Regular practice tests for improvement'
                ],
                'focus_areas': [
                    'Strengthen weak areas identified',
                    'Practice time management',
                    'Tackle more complex problems',
                    'Apply concepts to real-world scenarios'
                ]
            },
            'Advanced': {
                'resources': [
                    'Advanced specialization courses on Coursera/edX',
                    'Research papers and advanced textbooks',
                    'Competitive programming platforms',
                    'Peer teaching and mentoring opportunities',
                    'Advanced project-based learning'
                ],
                'focus_areas': [
                    'Master advanced concepts',
                    'Explore interdisciplinary applications',
                    'Prepare for competitive examinations',
                    'Consider research opportunities'
                ]
            }
        }

        level_recs = recommendations.get(level, recommendations['Beginner'])

        topic_recommendations = []
        if weak_topics:
            for topic in weak_topics.split(','):
                topic = topic.strip()
                topic_recommendations.append(f"Focus on {topic}: Practice additional exercises and review related concepts")

        return {
            'level': level,
            'resources': level_recs['resources'],
            'focus_areas': level_recs['focus_areas'],
            'topic_recommendations': topic_recommendations,
            'summary': f"As a {level} learner, focus on {' and '.join(level_recs['focus_areas'][:2])}."
        }


cognitive_analyzer = CognitiveAnalyzer()
