import { BookOpen, FileSpreadsheet, Users } from "lucide-react";
import Wordmark from "./Wordmark.jsx";

function StudentAsideContent() {
  return (
    <>
      <p className="eyebrow text-brand-300">Student grades portal</p>
      <h1 className="mt-4 font-display text-4xl font-bold leading-[1.12] tracking-tight text-white xl:text-[2.75rem]">
        Your grades,
        <br />
        clearly in one place.
      </h1>
      <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-slate-300">
        Sign in with your Student ID to view your published grades for every subject.
      </p>

      <div className="relative mt-10 max-w-sm rounded-2xl border border-white/10 bg-white/[0.06] p-5 shadow-2xl backdrop-blur-sm">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-200">
            Your subjects
          </span>
          <BookOpen size={16} className="text-brand-200" />
        </div>
        <div className="mt-4 space-y-2.5" aria-hidden="true">
          <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.09] px-4 py-3 ring-1 ring-inset ring-white/5">
            <span className="truncate text-sm font-medium text-white">
              Database Management Systems
            </span>
            <span className="shrink-0 rounded-full bg-brand-500/25 px-2.5 py-1 text-[11px] font-semibold text-brand-100">
              5 activities
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.05] px-4 py-3">
            <span className="truncate text-sm font-medium text-slate-200">
              Object-Oriented Programming
            </span>
            <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-300">
              3 activities
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.04] px-4 py-3 opacity-80">
            <span className="truncate text-sm font-medium text-slate-300">
              Discrete Mathematics
            </span>
            <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-400">
              4 activities
            </span>
          </div>
        </div>
      </div>
    </>
  );
}

function AdminAsideContent() {
  return (
    <>
      <p className="eyebrow text-brand-300">Administration</p>
      <h1 className="mt-4 font-display text-4xl font-bold leading-[1.12] tracking-tight text-white xl:text-[2.75rem]">
        Everything you need
        <br />
        to publish grades.
      </h1>
      <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-slate-300">
        Manage authorized students, organize subjects and activities, and publish grades from
        Excel files.
      </p>

      <div className="relative mt-10 max-w-sm space-y-3" aria-hidden="true">
        <div className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-white/[0.06] p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/20 text-brand-200">
            <Users size={19} />
          </span>
          <div>
            <p className="text-sm font-semibold text-white">Students</p>
            <p className="mt-0.5 text-xs text-slate-400">Authorize IDs and manage accounts</p>
          </div>
        </div>
        <div className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-white/[0.05] p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/20 text-brand-200">
            <BookOpen size={19} />
          </span>
          <div>
            <p className="text-sm font-semibold text-white">Subjects &amp; activities</p>
            <p className="mt-0.5 text-xs text-slate-400">Create subjects and their graded activities</p>
          </div>
        </div>
        <div className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-white/[0.05] p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/20 text-brand-200">
            <FileSpreadsheet size={19} />
          </span>
          <div>
            <p className="text-sm font-semibold text-white">Excel grade uploads</p>
            <p className="mt-0.5 text-xs text-slate-400">Preview, validate, then publish</p>
          </div>
        </div>
      </div>
    </>
  );
}

export default function AuthShell({ audience = "student", children }) {
  const isAdmin = audience === "admin";

  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)]">
      <aside className="relative hidden overflow-hidden bg-navy-950 p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div className="absolute inset-0 bg-grid-soft opacity-70" aria-hidden="true" />
        <div
          className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-brand-600/40 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-32 -right-20 h-[28rem] w-[28rem] rounded-full bg-brand-500/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="absolute right-14 top-1/3 h-44 w-44 rounded-full border border-white/10"
          aria-hidden="true"
        />
        <div
          className="absolute right-24 top-[38%] h-24 w-24 rounded-full border border-white/10"
          aria-hidden="true"
        />

        <div className="relative">
          <Wordmark variant="light" />
        </div>

        <div className="relative">
          {isAdmin ? <AdminAsideContent /> : <StudentAsideContent />}
        </div>

        <p className="relative text-xs font-medium text-slate-400">
          NASU Students · Student Grades Portal
        </p>
      </aside>

      <div className="flex min-h-screen flex-col bg-white px-5 py-7 sm:px-8 lg:px-12 xl:px-20">
        <div className="lg:hidden">
          <Wordmark />
        </div>
        <div className="mx-auto flex w-full max-w-[26rem] flex-1 flex-col justify-center py-8 sm:py-10">
          {children}
        </div>
        <p className="text-center text-xs text-slate-500">
          Protected by secure sessions · NASU Students
        </p>
      </div>
    </div>
  );
}
