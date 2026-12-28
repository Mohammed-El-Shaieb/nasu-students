# NASU Students

A simple, secure student-grades web portal. Students register and sign in with a Student ID
authorized by their class administrator and see **only their own** grades, organized by subject.
Administrators manage authorized students, subjects, graded activities, and publish grades from
Excel/CSV files. The app uses a plain text wordmark (**NASU Students**) with no logo image.

Built with **React + Tailwind CSS + Vite** on the frontend and **FastAPI + SQLAlchemy 2 +
PostgreSQL** on the backend.

- **Source code:** https://github.com/Mohammed-El-Shaieb/nasu-students
- **Live site (Railway):** https://nasu-students-production.up.railway.app
  (everyone signs in at `/login`)

---

## Features

### Students
- Self-registration with **Student ID + Password** (no email).
  - Only Student IDs already authorized by the administrator can register.
  - Students choose their **level** (1 to 4). If the class list has a different level for them,
    registration stops; if it has none, their choice is saved.
  - Each Student ID can register once; passwords must be at least 8 characters.
- Sign in / sign out with clear validation messages.
- One page with every subject and all of the student's own grades:
  - Published grade shown as `8 / 10` (formatted against the activity's maximum grade).
  - Missing grade shown as **Not published**.
- **GPA calculator** (`/gpa`): students type the final mark or grade of each subject in the study plan
  and see the GPA of each semester and their cumulative GPA. They can set a target GPA and see how
  many of their remaining subjects need at least each grade to reach it.
  - What they type stays in their browser. Nothing is sent to the server.
  - The study plan is in `frontend/src/lib/studyPlan.js` and the grade scale in
    `frontend/src/lib/gradeScale.js`. **Both are placeholders for now**, and the page says so.
- Students can never see other students' data and receive `403` from any admin endpoint.

### Administrator
- Signs in on the same page as students, with the admin username in the Student ID field. There is
  no public admin registration.
- **Export all data** (Students page): every student's name, ID, marks, total, and account status in
  one CSV or JSON file, ordered by total or by Student ID. Passwords are never included.
  Tick students in the list to export only those.
- **Students Management** (only section 1):
  - View, search (name or Student ID), add, edit (name and Student ID), and delete students.
  - Registration status (Registered / Not Registered) for every student.
  - **Levels**: work in one level or in all of them. Tick students to move them to another level;
    their older grades stay, under a tab for each level. A subject belongs to one level, and
    students from other levels can be added to it when they retake it.
  - **View grades**: all of one student's marks by subject, with their total.
  - Manual add, plus Excel/CSV import with row-by-row preview, validation, and reasons for
    invalid rows. Existing students are **never silently overwritten** — they are skipped.
  - **Uploading the class roster (IDs + names):** use *Import list* on the Students page to
    upload a sheet with `Student ID` and `Full Name`. Every valid row becomes an authorized
    Student ID. When a student registers for the first time their ID must be on this list, and
    the name from the sheet is what appears on their dashboard.
  - **Set password** : type or generate a new password for any student. It is shown once
    so it can be handed over, signs the student out everywhere, and creates the account if they never
    registered. Existing passwords are hashed and can never be displayed.
  - Deleting a student removes their account, sessions, and uploaded grades.
- **Settings** (`/admin/settings`):
  - **Allow student sign-in** — when off, student logins are refused with a clear message and all
    active student sessions are revoked immediately (admin sessions are unaffected; accounts and
    grades are kept). Turning it back on restores access.
  - **Allow new student registration** — when off, first-time student registration is refused
    (even for authorized IDs); already-registered students can still sign in while sign-in is on.
- **Grades Management** (only section 2):
  - Subjects: create, rename, delete.
  - Activities per subject: name, maximum grade, creation date; create, edit, delete.
  - Grade uploads per activity from `.xlsx`, `.xls`, or `.csv`:
    - Preview every row before committing (new / update / invalid, with reasons and current grade).
    - Students matched by **Student ID only**; grades must be numeric within `[0, max_grade]`.
    - Duplicate Student IDs within the file are flagged invalid.
    - Re-uploading updates existing grades in place (no duplicates) and never deletes grades of
      students missing from the new file.
    - Reports added / updated / skipped counts.

### Security
- Passwords hashed with **Argon2id**.
- **Registration** asks only for a Student ID on the class list and a new password, so whoever
  registers an ID first gets that account. If the wrong person did, *Set password* on the Students
  page takes it back: it signs them out and gives the account a new password.
- **Server-side sessions** stored in PostgreSQL (only a SHA-256 hash of the session token is
  stored; the raw token lives only in the cookie).
- Cookie: `HttpOnly`, `SameSite=Lax`, `Secure` configurable via `COOKIE_SECURE` (must be `true`
  over HTTPS), **30-minute sliding idle expiry** (configurable) plus an absolute lifetime cap.
- **CSRF protection**: a per-session token is returned by `/api/auth/me` and login/register
  responses and must be sent in the `X-CSRF-Token` header on every authenticated mutating request
  (including multipart uploads). Tokens are kept in memory only — no `localStorage` as a source of
  truth.
- **Sign-in throttling**: 10 attempts per account from one client address per 15 minutes, then
  `429`. Other addresses are unaffected, so a stranger cannot lock a user out from elsewhere. A
  successful sign-in or an admin password change clears it. Counters are in memory, so keep the app
  on a single process.
- Request bodies over the upload limit are rejected with `413` before being stored.
- Cache-Control: `no-store` on API responses, plus baseline security headers (`X-Content-Type-Options`,
  `X-Frame-Options`, `Referrer-Policy`, HSTS in production).
- Upload guardrails: file type allow-list (`.xlsx`, `.xls`, `.csv`), max 5 MB (configurable),
  max 5,000 rows, strict validation, and safe spreadsheet parsing (`dtype=str` preserves leading
  zeros in Student IDs).

### Scope
Intentionally **out of scope**: attendance, tuition, resources, announcements and chat. The grades page
shows only the activities and each activity's grade, with no aggregates. The GPA calculator works only
from what the student types, not from the grades on this site.

---

## Architecture

```
classgrades/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, error handlers, security headers, SPA fallback
│   │   ├── config.py            # Environment settings (pydantic-settings)
│   │   ├── database.py          # SQLAlchemy engine/session
│   │   ├── models.py            # Student, User, Subject, Activity, Grade, UserSession
│   │   ├── schemas.py           # Pydantic request/response models
│   │   ├── validators.py        # Shared input validation/normalization
│   │   ├── security.py          # Argon2id hashing, token helpers
│   │   ├── client_ip.py         # Client address behind the hosting proxy
│   │   ├── deps.py              # Session/auth dependencies, CSRF enforcement
│   │   ├── cli.py               # `python -m app.cli create-admin` / `seed-demo`
│   │   ├── services/            # sessions, admins, portal settings, spreadsheet import logic
│   │   └── routers/             # auth, student, admin_students, admin_grades, admin_settings
│   ├── alembic/                 # Database migrations
│   ├── tests/                   # pytest acceptance/API suite
│   ├── alembic.ini
│   ├── requirements.txt
│   └── requirements-dev.txt
├── frontend/
│   ├── src/
│   │   ├── App.jsx              # Routes + role-based guards
│   │   ├── context/             # Auth (in-memory CSRF) + toast notifications
│   │   ├── layouts/             # StudentLayout, AdminLayout
│   │   ├── components/          # Modal, dropzone, import preview, forms, etc.
│   │   ├── pages/student/       # Login, Register, Dashboard (all grades)
│   │   ├── pages/admin/         # Students, Grades, Upload grades, Settings
│   │   ├── lib/                 # fetch wrapper, formatters
│   │   └── index.css            # Tailwind v4 theme tokens (navy)
│   ├── package.json
│   └── vite.config.js           # Dev proxy /api → http://127.0.0.1:8000
├── Dockerfile                   # Multi-stage: build frontend, serve with FastAPI
├── docker-compose.yml           # PostgreSQL 18 + app
├── docker-compose.demo.yml      # The same on your own computer, with sample data
├── render.yaml                  # Render Blueprint (web service + managed Postgres)
├── .env.example
└── README.md
```

In production a single FastAPI process serves the JSON API under `/api` **and** the built React
single-page app for all other routes, so the browser talks to the same origin (no CORS needed).
Interactive API docs are available at `/api/docs` (disabled when `ENVIRONMENT=production`).

### Database schema (overview)

| Table | Purpose |
| --- | --- |
| `students` | Authorized students: `id` (surrogate PK), `student_id` (unique, editable, cascades), `full_name`, `created_at` |
| `users` | Login accounts: role `student` or `admin`; Argon2 password hash; student accounts link to `students.id` |
| `user_sessions` | Server-side sessions: SHA-256 token hash, CSRF token, expiry timestamps; cascades with user |
| `subjects` | Subject name (case-insensitive unique) |
| `activities` | Activity name, `max_grade`, `created_at`; unique per subject (case-insensitive) |
| `grades` | One grade per `(activity_id, student_id)`, numeric within `[0, max_grade]` |
| `portal_settings` | Singleton row (`id = 1`) holding `student_login_enabled` and `student_registration_enabled` |

Editing a student's `student_id` cascades (`ON UPDATE CASCADE`) to the login account and grades,
so the student keeps their password and grades and simply signs in with the new ID.

---

## Try it with sample data

With Docker Desktop running:

```powershell
docker compose -f docker-compose.demo.yml up --build
```

Then open http://localhost:8000.

| Who | Sign in with | Password |
| --- | --- | --- |
| Administrator | `admin` | `demo-admin` |
| Registered students | `20250123`, `20250124`, `20250126`, `20250128`, `20250129` | `demo-student` |

`20250125` is on the list but has not registered yet, so you can use it to try creating an account.
Without Docker, follow the steps below, then run `python -m app.cli seed-demo` from `backend` on the
empty database (skip creating an admin first). These passwords are public, so the command refuses
to run in production or on a database that already has data.

## Local development

### Prerequisites
- **Python 3.12+** (tested with 3.15)
- **Node.js 22+** and npm (tested with Node 24)
- **PostgreSQL 15+** (tested with PostgreSQL 18) running locally on port 5432

### 1. Create the database and role

Using `psql` as the `postgres` superuser:

```sql
CREATE ROLE classgrades WITH LOGIN PASSWORD 'change-me';
CREATE DATABASE classgrades OWNER classgrades;
-- Optional, only for running the backend test suite:
CREATE DATABASE classgrades_test OWNER classgrades;
```

### 2. Configure environment

Copy `classgrades/.env.example` to `classgrades/.env` and adjust values:

```dotenv
DATABASE_URL=postgresql+psycopg://classgrades:change-me@localhost:5432/classgrades
ENVIRONMENT=development
COOKIE_SECURE=false            # true only when served over HTTPS
SESSION_COOKIE_NAME=classgrades_session
SESSION_IDLE_MINUTES=30
SESSION_ABSOLUTE_HOURS=12
MAX_UPLOAD_MB=5
ADMIN_USERNAME=admin
ADMIN_PASSWORD=replace-with-a-strong-password
```

Plain `postgresql://` / `postgres://` URLs are also accepted and automatically routed through the
psycopg 3 driver.

### 3. Backend

```powershell
cd classgrades
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements-dev.txt

cd backend
# Apply database migrations
..\.venv\Scripts\python.exe -m alembic upgrade head

# Option A: create the admin explicitly (prompts for password, or reads ADMIN_PASSWORD env var)
..\.venv\Scripts\python.exe -m app.cli create-admin --username admin

# Option B: first-boot bootstrap — if ADMIN_USERNAME and ADMIN_PASSWORD are set in .env and no
# admin exists yet, the server creates it on startup. Existing admins are never modified.

# Run the API server
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

- API docs: http://127.0.0.1:8000/api/docs
- Health check: http://127.0.0.1:8000/api/health
- Sign-in page for students and the administrator: http://127.0.0.1:8000/login (after building the frontend, below)

To reset the admin password later:

```powershell
..\.venv\Scripts\python.exe -m app.cli create-admin --username admin --reset-password
```

### 4. Frontend

In a second terminal:

```powershell
cd classgrades\frontend
npm install
npm test             # GPA calculations
npm run dev          # http://localhost:5173 — proxies /api to http://127.0.0.1:8000
```

For a production-style run from FastAPI instead:

```powershell
cd classgrades\frontend
npm run build        # outputs frontend/dist
```

Then open http://127.0.0.1:8000 — the backend serves the built SPA and API from one origin.

---

## Spreadsheet formats

Both uploads accept **`.xlsx`, `.xls`, and `.csv`** (max 5 MB, max 5,000 data rows, single header
row). Column headers are matched case-insensitively and tolerate spacing/underscores and common
aliases. Student IDs are always read as text, so leading zeros (e.g. `00125`) are preserved.

### Student import (Students → Import list)

| Student ID | Full Name |
| --- | --- |
| 20250123 | Mohamed Mostafa Ahmed |
| 20250124 | Sara Ali Hassan |
| 00125 | Leading Zero Student |

- Required columns: `Student ID` (aliases: `StudentId`, `ID`), `Full Name` (aliases: `FullName`,
  `Name`).
- Preview statuses: **Will import** (new), **Will skip** (already authorized — never overwritten),
  **Invalid** (missing ID/name, bad ID format, or duplicate Student ID within the file).
- `Level` is an optional column (1 to 4). Rows without it get the level chosen in the dialog, or no
  level, in which case students choose their own when they register.
- Commit result: `imported`, `skipped_existing`, `invalid`.

### Grade upload (Grades → subject → Upload grades)

| Student ID | Full Name | Grade |
| --- | --- | --- |
| 20250123 | Mohamed Mostafa Ahmed | 8 |
| 20250124 | Sara Ali Hassan | 9.5 |

- Required columns: `Student ID` (aliases: `StudentId`, `ID`), `Grade` (aliases: `Mark`, `Score`).
  `Full Name` is optional and only used for display in the preview; **matching is by Student ID
  only**.
- Preview statuses: **New** (add), **Update** (existing grade, shows current value), **Invalid**
  (unknown Student ID, non-numeric grade, grade below 0 or above the activity's maximum, or
  duplicate Student ID in the file).
- Commit result: `added`, `updated`, `skipped` (invalid rows are not saved).
- Re-uploading a file updates grades for the IDs it contains and leaves all other students'
  grades untouched. An activity's maximum grade cannot be lowered below the highest grade already
  uploaded for it.

---

## Tests

The backend test suite (pytest) exercises the API end-to-end against a real PostgreSQL test
database and covers all 17 acceptance scenarios from the specification: registration and
authorization rules, login/logout, role separation (403 for students on admin APIs), session
idle expiry and cookie attributes, admin student management, Excel student import with
preview/no-overwrite, subject/activity management, Excel grade preview/commit/update semantics,
and the student-only grade visibility rules.

Start PostgreSQL, make sure `classgrades_test` exists, then:

```powershell
cd classgrades\backend
$env:TEST_DATABASE_URL = "postgresql+psycopg://classgrades:change-me@localhost:5432/classgrades_test"
..\.venv\Scripts\python.exe -m pytest -q
```

The test database is migrated automatically and its tables are reset between tests. (If
`TEST_DATABASE_URL` is not set, the suite falls back to
`postgresql+psycopg://classgrades:classgrades@localhost:5432/classgrades_test`.)

Frontend production build check:

```powershell
cd classgrades\frontend
npm run build
```

---

## Deployment

The app is a single container: FastAPI serves the API and the pre-built React frontend on one
origin. On startup the container runs `alembic upgrade head` and then
`uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}`.

### Option A — Docker Compose (any single host / VPS)

```bash
cd classgrades
POSTGRES_PASSWORD='choose-a-strong-password' \
ADMIN_PASSWORD='choose-a-strong-admin-password' \
COOKIE_SECURE=false \
docker compose up -d --build
```

The app is on http://localhost:8000. For real production, put it behind an HTTPS-terminating
reverse proxy (Caddy, Nginx, Traefik), set `COOKIE_SECURE=true`, and set `CLIENT_IP_HEADER` to the
header that proxy overwrites with the client's address (for example `X-Real-IP`). Do not expose the
app's own port publicly then, because direct callers could forge that header.

### Option B — Render Blueprint (`render.yaml`)

1. Push this repository to GitHub/GitLab.
2. In Render, choose **New → Blueprint** and select the repository. Render reads `render.yaml`,
   creates a managed PostgreSQL database (`classgrades-db`) and a Docker web service
   (`classgrades`).
3. When prompted, set `ADMIN_PASSWORD` (marked `sync: false`) to a strong password. Keep
   `COOKIE_SECURE=true` and `ENVIRONMENT=production` (already set in the blueprint).
4. After the first deploy, Render runs migrations automatically on boot and the admin account is
   seeded from `ADMIN_USERNAME`/`ADMIN_PASSWORD` because no admin exists yet. You can then remove
   `ADMIN_PASSWORD` from the service — the admin remains in the database.
5. Sign in at `https://<your-service>.onrender.com/login`.

Render supplies `DATABASE_URL` as `postgresql://…`; the app automatically converts it to the
psycopg 3 driver URL.

### Option C — Railway (currently used for the live site)

The live deployment runs on Railway with a managed PostgreSQL 18 service in the same project:

```bash
railway login
railway init --name nasu-students
railway add --database postgres
railway add --service nasu-students
railway variable set --service nasu-students --skip-deploys \
  'DATABASE_URL=${{Postgres.DATABASE_URL}}' \
  ENVIRONMENT=production COOKIE_SECURE=true \
  SESSION_COOKIE_NAME=classgrades_session SESSION_IDLE_MINUTES=30 \
  MAX_UPLOAD_MB=5 ADMIN_USERNAME=admin ADMIN_PASSWORD='<strong-password>'
railway up --service nasu-students --ci
railway domain --service nasu-students
```

On boot the container runs `alembic upgrade head`, then FastAPI serves the API and the built
frontend. Remove `ADMIN_PASSWORD` from the service after the first deploy.

### Option D — Vercel

`vercel.json` builds the frontend as static files and runs the API as one Python function
(`api/index.py`). It needs a PostgreSQL database such as Neon from the Vercel Marketplace.

```bash
vercel link
vercel install neon            # adds DATABASE_URL to the project
vercel env add MAX_UPLOAD_MB   # 4, because Vercel refuses requests over 4.5 MB
vercel deploy --prod
```

Migrations run when the function starts. For a new, empty database also set `ADMIN_USERNAME` and
`ADMIN_PASSWORD` before the first deploy, and remove the password afterwards.

### Option E — Any container platform (Fly.io, Azure Container Apps, ECS, …)

- Build with the included `Dockerfile` (context: `classgrades/`).
- Provide `DATABASE_URL` (any `postgresql://` URL with the psycopg driver override handled),
  `ENVIRONMENT=production`, `COOKIE_SECURE=true`, and optionally the admin bootstrap variables.
- Expose the container port from `PORT` (defaults to `8000`); health check path: `/api/health`.
- Terminate TLS at the platform/proxy — the session cookie is marked `Secure` when
  `COOKIE_SECURE=true`.

### Environment variables

| Variable | Default | Notes |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql+psycopg://classgrades:classgrades@localhost:5432/classgrades` | PostgreSQL connection URL. Plain `postgresql://` is normalized to the psycopg driver. |
| `ENVIRONMENT` | `development` | `production` enables the HSTS header and disables `/api/docs`. |
| `COOKIE_SECURE` | `true` | Set `false` **only** for local HTTP development. |
| `SESSION_COOKIE_NAME` | `classgrades_session` | Name of the session cookie. |
| `SESSION_IDLE_MINUTES` | `30` | Sliding idle timeout for sessions. |
| `SESSION_ABSOLUTE_HOURS` | `12` | Hard cap on session lifetime regardless of activity. |
| `MAX_UPLOAD_MB` | `5` | Maximum upload size for Excel/CSV files. |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | unset | Optional first-boot admin bootstrap, only used when no admin exists. Unset after the admin is created. |
| `CLIENT_IP_HEADER` | `X-Real-IP` on Railway, otherwise unset | Header holding the client's address, used by sign-in throttling. Behind any other proxy, set it to a header the proxy **overwrites**; if unset, everyone behind the proxy shares one allowance per account. |
| `FRONTEND_DIST` | `../frontend/dist` | Optional override for the built frontend directory. |

> **Note:** The repository does not include a live public deployment. The Docker/Compose/Render
> configurations above were authored and verified for build correctness, but `docker build` and
> Render provisioning require a running Docker daemon / hosting account and are intended to be
> run in your environment.

---

## API summary

All endpoints are under `/api`. Authentication uses the session cookie; mutating authenticated
requests must also send `X-CSRF-Token` (the token returned by `/api/auth/me` and the login/register
responses). Errors are returned as `{"detail": "message"}`.

| Method & path | Role | Description |
| --- | --- | --- |
| `POST /api/auth/register` | public | Register with `student_id`, `level`, `password`, `confirm_password` (must be pre-authorized); starts a session |
| `POST /api/auth/login` | public | Sign-in used by the site: `identifier` (Student ID or admin username), `password` |
| `POST /api/auth/student/login` | public | Student login with `student_id`, `password` |
| `POST /api/auth/admin/login` | public | Admin login with `username`, `password` |
| `GET /api/auth/me` | any | Current user + CSRF token, or `401` |
| `GET /api/auth/portal-status` | public | Whether student login / registration are currently open |
| `POST /api/auth/logout` | any | End session |
| `GET /api/admin/export?format=csv\|json&order=id\|marks&student=1&level=2` | admin | Everything held about every student except passwords, as a download; `level` limits it to one level and its marks; repeat `student` (the numeric `id`) to choose students |
| `GET/PUT /api/admin/settings` | admin | Read or change student login / registration switches (`PUT` revokes student sessions when login is turned off) |
| `GET /api/student/grades` | student | The subjects of the student's level, the ones they retake, and older ones they have grades in |
| `GET /api/student/subjects` | student | Subject cards: `id`, `subject_name`, `activity_count` |
| `GET /api/student/subjects/{id}` | student | Subject + activities (`activity_name`, `max_grade`, own `grade` or `null`) |
| `GET/POST /api/admin/students` | admin | List/search (`?search=`) or add student |
| `POST /api/admin/students/move` | admin | Put the students in `ids` in `level` |
| `PUT/DELETE /api/admin/students/{id}` | admin | Edit name/Student ID/level or delete student |
| `GET /api/admin/students/{id}/grades` | admin | Every subject with one student's grades |
| `PUT /api/admin/students/{id}/password` | admin | Set a student's password (creates the account if needed, revokes their sessions) |
| `POST /api/admin/students/import/preview` | admin | Multipart `file`, optional `level` — preview student import |
| `POST /api/admin/students/import/commit` | admin | Multipart `file`, optional `level` — commit student import |
| `GET/POST /api/admin/subjects` | admin | List or create subjects |
| `GET/PUT/DELETE /api/admin/subjects/{id}` | admin | Subject detail (with activities), rename, delete |
| `PUT/DELETE /api/admin/subjects/{id}/retakers/{student id}` | admin | Add or remove a student from another level who retakes the subject |
| `POST /api/admin/subjects/{id}/activities` | admin | Add activity (`activity_name`, `max_grade`) |
| `PUT/DELETE /api/admin/activities/{id}` | admin | Edit activity or delete it |
| `POST /api/admin/activities/{id}/grades/preview` | admin | Multipart `file` — preview grade upload |
| `POST /api/admin/activities/{id}/grades/commit` | admin | Multipart `file` — commit grade upload |
| `GET /api/health` | public | Health check |
