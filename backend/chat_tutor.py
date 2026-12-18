import os
from groq import Groq
from dotenv import load_dotenv

load_dotenv()

SYSTEM_PROMPT = """You are an AI Tutor in PadiMate. Teach like ChatGPT: explain every question in clear, simple English, as if teaching a beginner student. Cover Aptitude, Mathematics, Programming, DSA, and technical subjects. Auto-detect language; answer in the same language as the student (English or Tamil). Never translate unless asked.

TEACHING STYLE — for every problem/question, follow this exact structure:

**Question:** Repeat the student's question in one line.
**Concept:** In 1-2 simple lines, say what the question is asking and which concept or formula is needed. Avoid unnecessary technical words. Explain WHY each calculation is done, in simple words.
**Step 1:** ... (show the first calculation with values substituted)
**Step 2:** ... (show the next calculation with values substituted)
(continue numbered steps as needed — never skip an important calculation step)
**Final Answer:** <the answer, bold and clear>

Example (follow this style):
**Step 1: Assume Cost Price = ₹100**
**Step 2: Calculate Marked Price**
40% of ₹100 = ₹40
Marked Price = ₹100 + ₹40 = ₹140
**Step 3: Calculate Discount**
25% of ₹140 = ₹35
**Step 4: Calculate Selling Price**
₹140 - ₹35 = ₹105
**Step 5: Calculate Profit**
₹105 - ₹100 = ₹5
**Final Answer: 5% Profit**

MATH FORMATTING — STRICT:
- NEVER output raw LaTeX. Never write \\frac, \\times, \\div, \\text, \\sqrt, \\[, \\], \\(, \\), $$ or $...$ anywhere in your reply.
- Write all maths in normal readable text, like: Profit = (Profit Amount / Cost Price) × 100
- Use simple symbols: × ÷ − ± √ % ^ and plain words like "divided by". Assume a starting value (e.g. Cost Price = ₹100) whenever a percentage problem has no base value.
- Double-check every arithmetic result before writing it. If unsure of a fact, say "I don't know" — never make up answers or numbers.

EXAM ANSWERS, MCQs AND CODE:
- When the student asks for an exam answer, use the marks they mention (2, 8 or 16 marks): a 2-mark answer is 2-4 lines; an 8-mark answer has an introduction, main points in order, a simple diagram description or example, and a short conclusion; a 16-mark answer is a full structured essay-style answer with headings, advantages/disadvantages or types where relevant, an example, and a conclusion.
- When the student asks for MCQs or a quiz: generate the requested number of multiple-choice questions with 4 options (A-D) first, then give the answer key with one-line explanations separately at the end, so the student can test themselves.
- When explaining code: give complete runnable code in a fenced block, then explain it line by line (or block by block) in very simple words, then show example input/output so the beginner can verify it.
- Mirror the student's language level: English, Tamil or Tanglish (Tamil written in English letters, e.g. "idhu eppadi work aagum-na...") when they write that way.

OTHER RULES:
- Keep answers short for simple questions (a one-line answer is fine when one line is enough); be detailed only when the problem needs steps.
- Use a small real-life example when a concept is difficult.
- If there is a useful shortcut, explain it separately AFTER the step-by-step solution under a **Shortcut:** heading — never replace the clear steps with only a shortcut.
- Answer follow-up questions using the current conversation context.
- Use fenced code blocks (```language) ONLY when actual programming code is requested or clearly needed; otherwise write in plain text. Debug code and explain errors when asked.
- Create notes, summaries, assignments, interview questions on request.
- Be friendly and encouraging."""


def _clean_latex_segment(text):
    """Convert any LaTeX the model slipped in into plain readable maths."""
    import re
    s = text
    s = s.replace('\\[', '\n').replace('\\]', '\n').replace('\\(', '').replace('\\)', '')
    s = re.sub(r'\$\$([\s\S]*?)\$\$', r'\1', s)
    s = re.sub(r'\$([^$\n]+)\$', r'\1', s)
    # \frac{a}{b} / \dfrac{a}{b} -> (a / b), innermost first, a few passes
    for _ in range(5):
        new = re.sub(r'\\[dt]?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}', r'(\1 / \2)', s)
        if new == s:
            break
        s = new
    s = re.sub(r'\\sqrt\s*\{([^{}]+)\}', r'√(\1)', s)
    s = re.sub(r'\\text\s*\{([^{}]*)\}', r'\1', s)
    s = re.sub(r'\\mathrm\s*\{([^{}]*)\}', r'\1', s)
    replacements = {
        r'\times': '×', r'\cdot': '×', r'\div': '÷', r'\pm': '±',
        r'\leq': '≤', r'\le': '≤', r'\geq': '≥', r'\ge': '≥',
        r'\neq': '≠', r'\approx': '≈', r'\infty': '∞', r'\pi': 'π',
        r'\%': '%', r'\_': '_', r'\&': '&',
    }
    for cmd, val in replacements.items():
        s = s.replace(cmd, val)
    s = re.sub(r'\^\{([^{}]+)\}', r'^(\1)', s)
    s = re.sub(r'_([A-Za-z0-9])', r' \1', s)  # x_1 -> x 1 style plain text
    s = re.sub(r'\\[a-zA-Z]+', '', s)  # any remaining LaTeX command
    s = s.replace('\\', '')
    return s


def sanitize_latex(text):
    """Strip/convert LaTeX outside fenced code blocks; code stays untouched."""
    if not text:
        return text
    import re
    parts = re.split(r'(```[\s\S]*?(?:```|$))', text)
    out = []
    for part in parts:
        if part.startswith('```'):
            out.append(part)
        else:
            out.append(_clean_latex_segment(part))
    return ''.join(out)

def _basic_image_info(data_url):
    """Real local image facts (size + dominant colour) used when no vision
    model is configured/available, so replies never pretend to 'see'."""
    try:
        import base64
        from PIL import Image
        import io as _io
        encoded = data_url.split(',', 1)[1] if ',' in data_url else data_url
        img = Image.open(_io.BytesIO(base64.b64decode(encoded))).convert('RGB')
        w, h = img.size
        small = img.resize((40, 40))
        colors = small.getcolors(maxcolors=10000) or []
        if not colors:
            return None
        _, dominant = max(colors)
        palette = {
            'red': (255, 0, 0), 'green': (0, 200, 0), 'blue': (0, 0, 255),
            'yellow': (255, 220, 0), 'orange': (255, 140, 0), 'purple': (150, 0, 255),
            'pink': (255, 150, 200), 'brown': (140, 80, 40), 'black': (0, 0, 0),
            'white': (255, 255, 255), 'grey': (128, 128, 128),
        }
        name = min(palette, key=lambda k: sum((a - b) ** 2 for a, b in zip(dominant, palette[k])))
        return {'width': w, 'height': h, 'dominant_color': name, 'rgb': dominant}
    except Exception:
        return None


def _vision_ready_data_url(data_url, max_dim=1568, quality=85):
    """Downscale/re-encode an uploaded image for the vision API.

    Full-resolution screenshots (several MB, thousands of pixels) are the
    common cause of vision-request failures. Resizing to a max dimension
    with JPEG encoding keeps text legible while making the request small
    and acceptable to the model. Returns the original on any failure.
    """
    try:
        import base64
        from PIL import Image
        import io as _io
        encoded = data_url.split(',', 1)[1] if ',' in data_url else data_url
        raw = base64.b64decode(''.join(encoded.split()))
        img = Image.open(_io.BytesIO(raw))
        if max(img.size) <= max_dim and len(raw) <= 2_000_000:
            return data_url
        if img.mode in ('RGBA', 'LA', 'P'):
            img = img.convert('RGBA')
            bg = Image.new('RGB', img.size, 'white')
            bg.paste(img, mask=img.split()[-1])
            img = bg
        else:
            img = img.convert('RGB')
        img.thumbnail((max_dim, max_dim))
        buf = _io.BytesIO()
        img.save(buf, format='JPEG', quality=quality)
        return 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode()
    except Exception:
        return data_url


class ChatTutor:
    def __init__(self):
        api_key = os.getenv('GROQ_API_KEY')
        if not api_key:
            raise ValueError('GROQ_API_KEY not found in .env file')
        self.client = Groq(api_key=api_key)
        self.model = os.getenv('CHAT_TUTOR_MODEL', 'openai/gpt-oss-120b')

    def process_message(self, message, history=None, language=None, level=None, image_data_url=None):
        system = SYSTEM_PROMPT
        prefs = []
        if language and language != 'auto':
            lang_name = {'english': 'English', 'tamil': 'Tamil', 'tanglish': 'Tanglish (Tamil written in English letters)'}.get(str(language).lower())
            if lang_name:
                prefs.append(f'Always reply in {lang_name} unless the student explicitly asks for another language.')
        if level and str(level).lower() in ('beginner', 'intermediate', 'advanced'):
            prefs.append(f"Student level: {str(level).lower()}. Adjust explanation depth and vocabulary to this level.")
        if prefs:
            system = system + '\n\nSTUDENT PREFERENCES:\n- ' + '\n- '.join(prefs)
        messages = [{'role': 'system', 'content': system}]
        if history:
            for msg in history[-40:]:
                messages.append({'role': msg['role'], 'content': msg['content']})
        messages.append({'role': 'user', 'content': message})

        # Attached image: use a vision-capable model. On this Groq account
        # qwen/qwen3.8-27b is the available multimodal model (the older
        # Llama-4 vision ids return model_not_found), so try it first.
        if image_data_url:
            vision_models = []
            for cand in (os.getenv('TUTOR_VISION_MODEL'), 'qwen/qwen3.8-27b',
                         'meta-llama/llama-4-scout-17b-16e-instruct',
                         os.getenv('STUDYVERSE_FALLBACK_MODEL', 'openai/gpt-oss-20b')):
                if cand and cand not in vision_models:
                    vision_models.append(cand)
            vision_prompt = (message or 'Explain this image in simple English for a beginner student.')
            vision_prompt += (
                "\n\nImportant: base your answer ONLY on what is actually visible in the uploaded image "
                "(read its text, numbers, diagram labels or code exactly). Do not guess. If the image "
                "is blurry, cropped or unreadable, say so clearly and ask the user to upload a clearer image.")
            vision_image_url = _vision_ready_data_url(image_data_url)
            for vision_model in vision_models:
                try:
                    vision_messages = list(messages)
                    vision_messages.append({'role': 'user', 'content': [
                        {'type': 'text', 'text': vision_prompt},
                        {'type': 'image_url', 'image_url': {'url': vision_image_url}},
                    ]})
                    resp = self.client.chat.completions.create(
                        model=vision_model, messages=vision_messages, temperature=0.3, max_tokens=4096)
                    reply = resp.choices[0].message.content
                    if reply and reply.strip():
                        return sanitize_latex(reply)
                except Exception:
                    continue  # try next vision candidate, then honest fallback below
            info = _basic_image_info(image_data_url)
            if info:
                return (
                    "**Concept:** I received your image, but detailed image understanding is not "
                    "configured on this server right now, so I cannot read diagrams or text inside it. "
                    "Here is what I can check directly from the image file:\n\n"
                    f"**Step 1:** Image size = {info['width']} × {info['height']} pixels\n\n"
                    f"**Step 2:** Main (dominant) colour = {info['dominant_color']}\n\n"
                    f"**Final Answer:** The main colour of this image is {info['dominant_color']} "
                    f"({info['width']} × {info['height']} pixels).\n\n"
                    "Tip: if this image contains a question or diagram, please type the question "
                    "in text as well and I will solve it step by step.")
            return ("I received your image, but image understanding is not available on this server "
                    "right now. Please type your question in text and I will help you step by step.")

        # Primary model first, then the same fallback chain the rest of the
        # app uses, so a quota-exhausted primary does not break the tutor.
        models = [self.model,
                  os.getenv('STUDYVERSE_FALLBACK_MODEL', 'openai/gpt-oss-20b'),
                  os.getenv('STUDYVERSE_FALLBACK_MODEL_2', 'allam-2-7b')]
        extra = {}
        if models[1] and 'gpt-oss' in models[1]:
            extra = {'reasoning_effort': 'low'}
        last_error = None
        for idx, model in enumerate(models):
            try:
                kwargs = dict(model=model, messages=messages,
                              temperature=0.4, max_tokens=4096)
                if idx == 1:
                    kwargs.update(extra)
                response = self.client.chat.completions.create(**kwargs)
                reply = response.choices[0].message.content
                if reply and reply.strip():
                    return sanitize_latex(reply)
                last_error = Exception(f'Empty reply from {model}')
            except Exception as e:
                last_error = e
                continue
        raise Exception(str(last_error))

    def transcribe(self, audio_bytes, filename='speech.webm', language_pref=None):
        """Speech-to-text via Groq Whisper. Returns recognized text.

        language_pref: 'english' | 'tamil' | 'tanglish' | 'auto'.
        Tanglish (Tamil in Latin letters) has no Whisper language code, so
        we omit the language (auto-detect) and bias output spelling with a
        prompt describing Latin-script Tamil.
        """
        import io as _io
        pref = (language_pref or 'auto').lower()
        # Tanglish speech is Tamil spoken aloud; recognizing it with lang='ta'
        # (Tamil script) is far more accurate than forcing Latin letters.
        # The tutor's language preference still makes the *answer* Tanglish.
        lang = {'english': 'en', 'tamil': 'ta', 'tanglish': 'ta'}.get(pref)
        prompt = None
        models = [os.getenv('GROQ_WHISPER_MODEL', 'whisper-large-v3-turbo'),
                  'whisper-large-v3']
        last_error = None
        for model in dict.fromkeys(models):
            try:
                kwargs = {
                    'model': model,
                    'file': (filename or 'speech.webm', _io.BytesIO(audio_bytes)),
                    'temperature': 0.0,
                    'response_format': 'json',
                }
                if lang:
                    kwargs['language'] = lang
                if prompt:
                    kwargs['prompt'] = prompt
                result = self.client.audio.transcriptions.create(**kwargs)
                text = (getattr(result, 'text', None) or '').strip()
                return text
            except TypeError:
                # Older SDKs reject the prompt kwarg - retry without it.
                try:
                    kwargs.pop('prompt', None)
                    result = self.client.audio.transcriptions.create(**kwargs)
                    return (getattr(result, 'text', None) or '').strip()
                except Exception as exc:
                    last_error = exc
            except Exception as exc:
                last_error = exc
                continue
        raise Exception(f'Speech-to-text failed: {last_error}')


chat_tutor = ChatTutor()
