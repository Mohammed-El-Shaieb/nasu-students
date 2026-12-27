import Wordmark from "./Wordmark.jsx";

/** Sign-in and registration layout. `aside` is the tinted half, which drops below on phones. */
export default function AuthShell({ audience = "student", aside, children }) {
  if (audience === "admin") {
    return (
      <div className="flex min-h-screen flex-col gap-8 bg-brand-600 px-5 py-8 sm:px-10">
        <Wordmark variant="light" />
        <main className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-[480px] rounded-2xl bg-white p-6 sm:p-11">{children}</div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-white lg:flex-row">
      <main className="flex flex-col gap-10 px-5 py-8 sm:px-10 lg:w-[46%] lg:px-16">
        <Wordmark />
        <div className="flex flex-1 flex-col justify-center">
          <div className="mx-auto w-full max-w-[420px]">{children}</div>
        </div>
      </main>
      <div className="flex flex-1 flex-col items-center justify-center bg-brand-50 px-5 py-8 sm:p-16">
        {aside}
      </div>
    </div>
  );
}
