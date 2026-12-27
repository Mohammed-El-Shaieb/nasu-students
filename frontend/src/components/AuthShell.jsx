import Footer from "./Footer.jsx";
import ThemeToggle from "./ThemeToggle.jsx";
import Wordmark from "./Wordmark.jsx";

/** Sign-in and registration layout. `aside` is the tinted half, which drops below on phones. */
export default function AuthShell({ aside, children }) {
  return (
    <div className="relative flex min-h-screen flex-col bg-white lg:grid lg:grid-cols-[46%_1fr] lg:grid-rows-[1fr_auto]">
      <main className="flex flex-col gap-10 px-5 py-8 sm:px-10 lg:px-16">
        <Wordmark />
        <ThemeToggle className="icon-button absolute right-4 top-8 sm:right-9 lg:right-4" />
        <div className="flex flex-1 flex-col justify-center">
          <div className="mx-auto w-full max-w-[420px]">{children}</div>
        </div>
      </main>
      <div className="flex flex-1 flex-col items-center justify-center bg-brand-50 px-5 py-8 sm:p-16 lg:row-span-2">
        {aside}
      </div>
      <Footer className="px-5 sm:px-10 lg:px-16 lg:pb-3" />
    </div>
  );
}
