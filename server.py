"""EDUVERSE: сервер на Flask + SQLite.
Запуск:  py -m pip install flask   затем   py server.py
Сайт откроется на http://localhost:5000 (сервер сам отдаёт и сайт, и API).
Файл базы eduverse.db создаётся автоматически рядом с server.py.
"""
import os, sqlite3, secrets, re
from flask import Flask, request, jsonify, g, send_from_directory, abort
from lessons import LESSONS, BY_ID, public as public_lessons
from werkzeug.security import generate_password_hash, check_password_hash

BASE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(BASE, 'eduverse.db')
XP_PER_TOPIC = 10
XP_PER_LESSON = 20
PASS_SCORE = 2  # из 3 вопросов
app = Flask(__name__, static_folder=None)

# ---------- уровни ----------
# Уровень n открывается при 25*n*n + 75*n XP: 100, 250, 450, 700, 1000 ...
# Каждый следующий уровень требует на 50 XP больше предыдущего.
def need(n):
    return 25 * n * n + 75 * n

def level_info(xp):
    lvl = 0
    while need(lvl + 1) <= xp:
        lvl += 1
    low, high = (need(lvl) if lvl else 0), need(lvl + 1)
    return {'level': lvl, 'xp': xp, 'from': low, 'to': high, 'left': high - xp}

# ---------- база ----------
def db():
    if 'db' not in g:
        g.db = sqlite3.connect(DB)
        g.db.row_factory = sqlite3.Row
        g.db.execute('PRAGMA foreign_keys = ON')
    return g.db

@app.teardown_appcontext
def close_db(_):
    d = g.pop('db', None)
    if d:
        d.close()

def init_db():
    c = sqlite3.connect(DB)
    c.executescript('''
    CREATE TABLE IF NOT EXISTS users(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        pass_hash TEXT NOT NULL,
        grade INTEGER NOT NULL,
        direction TEXT NOT NULL,
        lang TEXT NOT NULL DEFAULT 'ru',
        public_rating INTEGER NOT NULL DEFAULT 0,
        xp INTEGER NOT NULL DEFAULT 0,
        created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS sessions(
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS results(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        subject_id TEXT NOT NULL,
        correct INTEGER NOT NULL,
        created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS lesson_progress(
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        lesson_id TEXT NOT NULL,
        status TEXT NOT NULL,
        created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY(user_id, lesson_id));
    CREATE INDEX IF NOT EXISTS idx_results_user ON results(user_id);
    ''')
    c.commit(); c.close()

# ---------- помощники ----------
EMAIL = re.compile(r'^[^\s@]+@[^\s@]+\.[^\s@]{2,}$')
def err(msg, code=400):
    return jsonify(error=msg), code

def current_user():
    h = request.headers.get('Authorization', '')
    token = h[7:] if h.startswith('Bearer ') else ''
    if not token:
        return None
    return db().execute('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?', (token,)).fetchone()

def profile(u):
    return {'name': u['name'], 'email': u['email'], 'grade': u['grade'], 'direction': u['direction'],
            'lang': u['lang'], 'publicRating': bool(u['public_rating']), **level_info(u['xp'])}

def new_session(uid):
    t = secrets.token_hex(24)
    db().execute('INSERT INTO sessions(token,user_id) VALUES(?,?)', (t, uid))
    db().commit()
    return t

# ---------- API ----------
@app.post('/api/register')
def register():
    d = request.get_json(silent=True) or {}
    name, email, pw = (d.get('name') or '').strip(), (d.get('email') or '').strip().lower(), d.get('password') or ''
    try: grade = int(d.get('grade'))
    except (TypeError, ValueError): grade = 0
    direction = d.get('direction') or ''
    if len(name) < 2: return err('Имя слишком короткое')
    if not EMAIL.match(email): return err('Некорректная почта')
    if len(pw) < 6: return err('Пароль короче 6 символов')
    if not 3 <= grade <= 11: return err('Класс должен быть от 3 до 11')
    if direction not in ('polyglot', 'techno', 'physmath', 'natural', 'history'): return err('Неизвестное направление')
    try:
        cur = db().execute('INSERT INTO users(name,email,pass_hash,grade,direction,lang,public_rating) VALUES(?,?,?,?,?,?,?)',
            (name, email, generate_password_hash(pw), grade, direction, d.get('lang') if d.get('lang') in ('ru', 'ky', 'en') else 'ru', 1 if d.get('publicRating') else 0))
        db().commit()
    except sqlite3.IntegrityError:
        return err('Эта почта уже зарегистрирована', 409)
    return jsonify(token=new_session(cur.lastrowid)), 201

@app.post('/api/login')
def login():
    d = request.get_json(silent=True) or {}
    u = db().execute('SELECT * FROM users WHERE email=?', ((d.get('email') or '').strip().lower(),)).fetchone()
    if not u or not check_password_hash(u['pass_hash'], d.get('password') or ''):
        return err('Неверная почта или пароль', 401)
    return jsonify(token=new_session(u['id']))

@app.get('/api/me')
def me():
    u = current_user()
    if not u: return err('Нужно войти', 401)
    rows = db().execute('SELECT subject_id, MAX(correct) ok FROM results WHERE user_id=? GROUP BY subject_id', (u['id'],)).fetchall()
    hist = db().execute('SELECT subject_id, correct, created FROM results WHERE user_id=? ORDER BY id DESC LIMIT 20', (u['id'],)).fetchall()
    prog = {r['lesson_id']: r['status'] for r in db().execute('SELECT lesson_id, status FROM lesson_progress WHERE user_id=?', (u['id'],))}
    return jsonify(profile=profile(u), done={r['subject_id']: bool(r['ok']) for r in rows}, history=[dict(h) for h in hist], progress=prog)

@app.post('/api/result')
def result():
    """XP начисляет сервер: +10 только за первый верный ответ по теме."""
    u = current_user()
    if not u: return err('Нужно войти', 401)
    d = request.get_json(silent=True) or {}
    sid, ok = str(d.get('subject_id') or '')[:40], bool(d.get('correct'))
    if not sid: return err('Не указана тема')
    already = db().execute('SELECT 1 FROM results WHERE user_id=? AND subject_id=? AND correct=1', (u['id'], sid)).fetchone()
    db().execute('INSERT INTO results(user_id,subject_id,correct) VALUES(?,?,?)', (u['id'], sid, int(ok)))
    gained = 0 if (already or not ok) else XP_PER_TOPIC
    if gained:
        db().execute('UPDATE users SET xp=xp+? WHERE id=?', (gained, u['id']))
    db().commit()
    fresh = db().execute('SELECT * FROM users WHERE id=?', (u['id'],)).fetchone()
    return jsonify(gained=gained, profile=profile(fresh))

@app.get('/api/leaderboard')
def leaderboard():
    """В открытый рейтинг попадают только те, кто дал согласие."""
    rows = db().execute('SELECT name, grade, direction, xp FROM users WHERE public_rating=1 ORDER BY xp DESC, id LIMIT 20').fetchall()
    return jsonify([{**dict(r), 'level': level_info(r['xp'])['level']} for r in rows])


@app.get('/api/lessons')
def lessons():
    return jsonify(public_lessons())

@app.post('/api/lesson')
def lesson_answer():
    """Проверка урока на сервере. mode='study' - обычный урок, mode='skip' - «Я уже знаю эту тему»."""
    u = current_user()
    if not u: return err('Нужно войти', 401)
    d = request.get_json(silent=True) or {}
    les = BY_ID.get(d.get('lesson_id'))
    ans = d.get('answers')
    mode = 'skip' if d.get('mode') == 'skip' else 'study'
    if not les: return err('Урок не найден', 404)
    if not isinstance(ans, list) or len(ans) != len(les['qs']): return err('Нужно ответить на все вопросы')
    rows = {r['lesson_id']: r['status'] for r in db().execute('SELECT lesson_id, status FROM lesson_progress WHERE user_id=?', (u['id'],))}
    same = [l for l in LESSONS if l['dir'] == les['dir'] and l.get('grade') == les.get('grade')]
    idx = same.index(les)
    if mode == 'study' and idx > 0 and rows.get(same[idx - 1]['id']) not in ('done', 'skipped'):
        return err('Сначала пройдите предыдущий урок', 403)
    correct = [a == q['a'] for a, q in zip(ans, les['qs'])]
    score = sum(correct)
    passed = score >= PASS_SCORE
    gained = 0
    db().execute('INSERT INTO results(user_id,subject_id,correct) VALUES(?,?,?)', (u['id'], les['id'], int(passed)))
    if passed and rows.get(les['id']) != 'done':
        db().execute('INSERT OR REPLACE INTO lesson_progress(user_id,lesson_id,status) VALUES(?,?,?)', (u['id'], les['id'], 'done'))
        if rows.get(les['id']) != 'skipped':
            gained = XP_PER_LESSON
        if mode == 'skip':
            for prev in same[:idx]:
                if prev['id'] not in rows:
                    db().execute('INSERT INTO lesson_progress(user_id,lesson_id,status) VALUES(?,?,?)', (u['id'], prev['id'], 'skipped'))
        if gained:
            db().execute('UPDATE users SET xp=xp+? WHERE id=?', (gained, u['id']))
    db().commit()
    fresh = db().execute('SELECT * FROM users WHERE id=?', (u['id'],)).fetchone()
    return jsonify(score=score, total=len(correct), passed=passed, correct=correct, gained=gained, profile=profile(fresh))

# ---------- сайт (отдаём только безопасные файлы) ----------
OK_EXT = {'.html', '.css', '.js', '.svg', '.png', '.jpg', '.jpeg', '.webp', '.ico', '.webmanifest', '.json'}
@app.get('/<path:p>')
def static_files(p):
    full = os.path.realpath(os.path.join(BASE, p))
    if not full.startswith(BASE + os.sep) or os.path.splitext(full)[1].lower() not in OK_EXT or not os.path.isfile(full):
        abort(404)
    return send_from_directory(BASE, p)

@app.get('/')
def index():
    return send_from_directory(BASE, 'index.html')

if __name__ == '__main__':
    init_db()
    print('EDUVERSE: http://localhost:5000')
    app.run(debug=True, port=5000)
