export default function Wordmark({ variant = "dark" }) {
  return (
    <span
      className={`select-none whitespace-nowrap text-[22px] font-semibold leading-[44px] tracking-[-0.01em] ${
        variant === "light" ? "text-on-chrome" : "text-brand-600"
      }`}
    >
      NASU Students
    </span>
  );
}
