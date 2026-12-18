from models import db, Result, Recommendation

class RecommendationEngine:
    def __init__(self):
        self.resources = {
            'Arrays': {'youtube': 'https://www.youtube.com/results?search_query=arrays+data+structure+tutorial', 'article': 'https://www.geeksforgeeks.org/array-data-structure/', 'practice': 'https://leetcode.com/tag/array/'},
            'Strings': {'youtube': 'https://www.youtube.com/results?search_query=strings+programming+tutorial', 'article': 'https://www.geeksforgeeks.org/string-data-structure/', 'practice': 'https://leetcode.com/tag/string/'},
            'Loops': {'youtube': 'https://www.youtube.com/results?search_query=loops+programming+tutorial', 'article': 'https://www.w3schools.com/python/python_while_loops.asp', 'practice': 'https://www.hackerrank.com/domains/python/py-loops'},
            'Functions': {'youtube': 'https://www.youtube.com/results?search_query=functions+programming+tutorial', 'article': 'https://www.geeksforgeeks.org/functions-in-python/', 'practice': 'https://www.hackerrank.com/domains/python/py-functions'},
            'OOP': {'youtube': 'https://www.youtube.com/results?search_query=object+oriented+programming+tutorial', 'article': 'https://www.geeksforgeeks.org/python-oops-concepts/', 'practice': 'https://www.hackerrank.com/domains/python/oop'},
            'Recursion': {'youtube': 'https://www.youtube.com/results?search_query=recursion+programming+tutorial', 'article': 'https://www.geeksforgeeks.org/recursion/', 'practice': 'https://leetcode.com/tag/recursion/'},
            'Sorting': {'youtube': 'https://www.youtube.com/results?search_query=sorting+algorithms+tutorial', 'article': 'https://www.geeksforgeeks.org/sorting-algorithms/', 'practice': 'https://leetcode.com/tag/sorting/'},
            'Searching': {'youtube': 'https://www.youtube.com/results?search_query=searching+algorithms+tutorial', 'article': 'https://www.geeksforgeeks.org/searching-algorithms/', 'practice': 'https://leetcode.com/tag/binary-search/'},
            'Linked Lists': {'youtube': 'https://www.youtube.com/results?search_query=linked+list+data+structure', 'article': 'https://www.geeksforgeeks.org/data-structures/linked-list/', 'practice': 'https://leetcode.com/tag/linked-list/'},
            'Trees': {'youtube': 'https://www.youtube.com/results?search_query=tree+data+structure+tutorial', 'article': 'https://www.geeksforgeeks.org/tree-data-structure/', 'practice': 'https://leetcode.com/tag/tree/'},
            'Graphs': {'youtube': 'https://www.youtube.com/results?search_query=graph+data+structure+tutorial', 'article': 'https://www.geeksforgeeks.org/graph-data-structure-and-algorithms/', 'practice': 'https://leetcode.com/tag/graph/'},
            'Dynamic Programming': {'youtube': 'https://www.youtube.com/results?search_query=dynamic+programming+tutorial', 'article': 'https://www.geeksforgeeks.org/dynamic-programming/', 'practice': 'https://leetcode.com/tag/dynamic-programming/'}
        }

    def generate(self, student_id):
        results = Result.query.filter_by(student_id=student_id).filter(Result.is_malpractice.is_not(True)).order_by(Result.attempted_at).all()
        if not results:
            return None

        latest = results[-1]
        topic_stats = {}
        for r in results:
            if r.answers_detail:
                for detail in r.answers_detail:
                    topic = detail.get('topic', 'General')
                    if topic not in topic_stats:
                        topic_stats[topic] = {'correct': 0, 'total': 0, 'wrong_topics': []}
                    topic_stats[topic]['total'] += 1
                    if detail.get('is_correct'):
                        topic_stats[topic]['correct'] += 1
                    else:
                        topic_stats[topic]['wrong_topics'].append(topic)

        weak_topics = []
        strong_topics = []
        for topic, stats in topic_stats.items():
            pct = (stats['correct'] / stats['total'] * 100) if stats['total'] > 0 else 0
            if pct < 50:
                weak_topics.append(topic)
            elif pct >= 80:
                strong_topics.append(topic)

        recommendations = []
        for topic in weak_topics:
            res = self.resources.get(topic, {})
            recommendations.append({
                'topic': topic,
                'mastery': topic_stats[topic]['correct'] / topic_stats[topic]['total'] * 100 if topic_stats[topic]['total'] > 0 else 0,
                'resources': {
                    'youtube': res.get('youtube', 'https://www.youtube.com/results?search_query=' + topic.replace(' ', '+')),
                    'article': res.get('article', 'https://www.google.com/search?q=' + topic.replace(' ', '+')),
                    'practice': res.get('practice', 'https://leetcode.com/problemset/all/'),
                    'pdf': f'https://www.google.com/search?q={topic.replace(" ", "+")}+pdf+notes',
                    'mcq': f'https://www.google.com/search?q={topic.replace(" ", "+")}+mcq+practice'
                }
            })

        avg_score = sum(r.score for r in results) / len(results)
        if avg_score >= 70:
            level = 'Advanced'
        elif avg_score >= 40:
            level = 'Intermediate'
        else:
            level = 'Beginner'

        existing = Recommendation.query.filter_by(student_id=student_id).order_by(Recommendation.created_at.desc()).first()
        if existing:
            existing.learning_level = level
            existing.weak_topics = ','.join(weak_topics) if weak_topics else 'General'
            existing.strong_topics = ','.join(strong_topics) if strong_topics else ''
            existing.recommended_resources = str(recommendations)
        else:
            rec = Recommendation(
                student_id=student_id,
                quiz_id=latest.quiz_id,
                learning_level=level,
                weak_topics=','.join(weak_topics) if weak_topics else 'General',
                strong_topics=','.join(strong_topics) if strong_topics else '',
                recommended_resources=str(recommendations)
            )
            db.session.add(rec)
        db.session.commit()

        return {
            'learning_level': level,
            'weak_topics': weak_topics,
            'strong_topics': strong_topics,
            'recommendations': recommendations
        }

recommendation_engine = RecommendationEngine()
