export default function Wordmark({ variant = "dark", size = "md" }) {
  const light = variant === "light";
  const textSize = size === "sm" ? "text-[17px]" : "text-[19px]";

  return (
    <span
      className={`select-none whitespace-nowrap font-display ${textSize} font-bold leading-none tracking-tight`}
    >
      <span className={light ? "text-white" : "text-navy-900"}>NASU</span>{" "}
      <span className={light ? "text-brand-300" : "text-brand-600"}>Students</span>
    </span>
  );
}
