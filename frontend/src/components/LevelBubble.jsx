/** The level's number in an answer-sheet bubble. Decorative: the name is always next to it. */
export default function LevelBubble({ filled = false, small = false, children }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full border-2 font-semibold transition-colors duration-200 ${
        small ? "size-6 text-sm" : "size-7 text-[15px]"
      } ${
        filled
          ? "border-brand-600 bg-brand-600 text-white"
          : "border-brand-400 bg-white text-navy-900"
      }`}
    >
      {children}
    </span>
  );
}
