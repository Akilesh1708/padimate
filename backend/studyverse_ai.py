"""AI helpers for the StudyVerse tools.

Uses the same Groq API key/configuration as the existing AI Tutor.
All model names are configurable through environment variables.
"""
import base64
import json
import os
import re

from dotenv import load_dotenv
from groq import Groq

load_dotenv()

TEXT_MODEL = os.getenv('STUDYVERSE_TEXT_MODEL', 'openai/gpt-oss-120b')
VISION_MODEL = os.getenv('STUDYVERSE_VISION_MODEL', 'qwen/qwen3.8-27b')

_ai = None


def get_ai():
    global _ai
    if _ai is None:
        api_key = os.getenv('GROQ_API_KEY')
        if not api_key:
            raise RuntimeError('GROQ_API_KEY is not configured. Add it to backend/.env')
        _ai = StudyVerseAI(api_key)
    return _ai


def parse_json(text):
    """Best-effort extraction of a JSON object/array from an AI response."""
    if not text:
        raise ValueError('AI returned an empty response')
    cleaned = text.strip()
    cleaned = re.sub(r'^```(?:json)?', '', cleaned).strip()
    cleaned = re.sub(r'```$', '', cleaned).strip()
    # Tolerate trailing commas (some fallback models emit them).
    cleaned = re.sub(r',(\s*[}\]])', r'\1', cleaned)
    try:
        return json.loads(cleaned)
    except Exception:
        start = min([i for i in (cleaned.find('{'), cleaned.find('[')) if i >= 0] or [-1])
        if start < 0:
            raise ValueError('AI response was not valid JSON')
        end = max(cleaned.rfind('}'), cleaned.rfind(']'))
        if end <= start:
            raise ValueError('AI response was not valid JSON')
        return json.loads(cleaned[start:end + 1])


class StudyVerseAI:
    def __init__(self, api_key):
        self.client = Groq(api_key=api_key)

    def complete(self, system, prompt, json_mode=False, max_tokens=2500):
        messages = [
            {'role': 'system', 'content': system},
            {'role': 'user', 'content': prompt},
        ]
        kwargs = {
            'model': TEXT_MODEL,
            'messages': messages,
            'temperature': 0.4,
            'max_tokens': max_tokens,
        }
        if json_mode:
            kwargs['response_format'] = {'type': 'json_object'}
        response = self.client.chat.completions.create(**kwargs)
        return response.choices[0].message.content or ''

    def complete_json(self, system, prompt, max_tokens=2500):
        return parse_json(self.complete(system, prompt, json_mode=True, max_tokens=max_tokens))

    def answer_image(self, image_bytes, mime_type, question):
        data_url = f'data:{mime_type};base64,{base64.b64encode(image_bytes).decode("utf-8")}'
        response = self.client.chat.completions.create(
            model=VISION_MODEL,
            messages=[{
                'role': 'user',
                'content': [
                    {'type': 'text', 'text': (
                        'You are a helpful study assistant. Answer the question about this '
                        'image clearly and accurately. If the image is unclear, say so.'
                    )},
                    {'type': 'text', 'text': question or 'Describe this image and explain it.'},
                    {'type': 'image_url', 'image_url': {'url': data_url}},
                ],
            }],
            temperature=0.3,
            max_tokens=1800,
        )
        return response.choices[0].message.content or ''
