# subitizing-trainer
# Subitizing Space Station

A lightweight, classroom-ready web app for practicing **subitizing**—the ability to instantly recognize small quantities without counting—using **spaced repetition (SM-2)** and motivating game mechanics. Built with vanilla HTML, CSS, and JavaScript, hosted on **GitHub Pages**, and backed by **Supabase**.

---

## Pedagogical Purpose & Learning Science

Subitizing is a foundational numeracy skill that bridges visual quantity recognition and early arithmetic fluency. Rather than drilling endlessly, this app pairs four classic classroom representations with evidence-based learning mechanics:

| Representation | Range | Pedagogical Role |
| :--- | :--- | :--- |
| **Ten Frames** | 1–10 | Anchors quantities to benchmarks of 5 and 10, supporting mental addition and subtraction. |
| **Rekenrek** | 1–10 | Reinforces 5-plus grouping (5 red beads on top, remaining white beads below). |
| **Dice** | 1–6 | Builds instant pattern recognition using familiar spatial layouts. |
| **Random Dots** | 1–9 | Encourages flexible *conceptual subitizing* (mentally grouping dots) beyond memorized patterns. |

### How the Game Mechanics Reflect Learning Science
* **1.5-Second Flash Timer:** Visuals disappear after 1.5 seconds so students rely on rapid perceptual grouping rather than one-by-one counting. A **Flash Again** button supports learners who need another look.
* **SM-2 Spaced Repetition:** Each student's recall interval adapts to both **accuracy** and **response speed**:
  * **Instant & correct (< 2.5s):** Highest quality score (`5`), longer interval before next review, **+15 XP**.
  * **Slower & correct (≥ 2.5s):** Moderate quality score (`3`), **+10 XP**.
  * **Incorrect:** Quality score (`1`), resets the item's interval to 1 day for sooner review.
* **12-Item Mission Cap & Progress Bar:** Short, finite sessions prevent perceptual fatigue and mindless guessing while preserving the spacing effect across the 35-item deck.
* **Gamification & Motivation:** XP, levels (every 100 XP), streaks, confetti bursts, and a **Mission Complete** summary screen highlight accuracy, instant subitizes, and XP earned—with a **Play Another Mission** option for students who want extra practice.

---

## Project Structure

```text
subitizing-trainer/
├── index.html   # Layout, Supabase SDK, confetti library, and mission screens
├── style.css    # Responsive styling, progress bar, and victory screen cards
├── app.js       # Supabase sync, SM-2 algorithm, gamification, and SVG generators
└── README.md    # Project documentation

## Supabase Setup

This app uses [Supabase](https://supabase.com) to store student profiles, gamification stats (XP, level, streak), and SM-2 spaced repetition progress.

### 1. Create the Project
1. Sign up or log in at [supabase.com](https://supabase.com) and create a new **free project**.
2. Wait for the database to finish provisioning.

### 2. Initialize the Database Schema
1. In the left sidebar, open **SQL Editor**.
2. Click **New Query**, paste the SQL script below, and click **Run**:

```sql
-- 1. Student profiles & gamification
create table students ( 
  id uuid default gen_random_uuid() primary key,
  name text not null unique,
  xp integer default 0,
  level integer default 1,
  streak integer default 0,
  last_practiced timestamp with time zone default now()
);

-- 2. Spaced repetition (SM-2) tracking per item
create table progress (
  id uuid default gen_random_uuid() primary key,
  student_id uuid references students(id) on delete cascade,
  item_key text not null, -- e.g., "tenframe_7" or "dice_5"
  repetition integer default 0,
  interval integer default 1, -- days until next review
  ease_factor float default 2.5,
  next_review timestamp with time zone default now(),
  unique(student_id, item_key)
);

-- 3. Enable Row Level Security (RLS) with public classroom policies
alter table students enable row level security;
alter table progress enable row level security;

drop policy if exists "Allow public access to students" on students;
drop policy if exists "Allow public access to progress" on progress;

create policy "Allow public access to students"
  on students for all
  to anon, authenticated
  using (true)
  with check (true);

create policy "Allow public access to progress"
  on progress for all
  to anon, authenticated
  using (true)
  with check (true);

-- 4. Grant table-level privileges to anon and authenticated roles
grant usage on schema public to anon, authenticated;
grant all on table public.students to anon, authenticated;
grant all on table public.progress to anon, authenticated;

### 3. Connect the App
1. Go to Project Settings → API Keys.
2. Copy your Project URL and public/anon key into the top of app.js:

const SUPABASE_URL = "[https://YOUR-PROJECT-ID.supabase.co](https://YOUR-PROJECT-ID.supabase.co)";
const SUPABASE_ANON_KEY = "YOUR_PUBLIC_OR_ANON_KEY";