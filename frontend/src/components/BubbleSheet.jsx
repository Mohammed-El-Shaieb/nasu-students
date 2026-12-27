// Student IDs have 10 digits.
const COLUMNS = 10;
const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/** Decorative exam answer sheet that fills in as the Student ID is typed. */
export default function BubbleSheet({ value }) {
  return (
    <div aria-hidden="true" className="flex w-full max-w-[540px] flex-col gap-3">
      <span className="font-medium text-brand-600">Student ID</span>
      <div className="grid grid-cols-10 border-2 border-brand-600 bg-white">
        {Array.from({ length: COLUMNS }, (_, column) => (
          <div
            key={column}
            className="flex min-w-0 flex-col items-center gap-2 border-brand-300 border-r pb-3.5 last:border-r-transparent"
          >
            <span className="flex h-[52px] w-full items-center justify-center border-b-2 border-brand-600 text-2xl font-semibold">
              <span key={value[column] || ""} className="animate-mark">
                {value[column] || ""}
              </span>
            </span>
            {DIGITS.map((digit) => (
              <span
                key={digit}
                className={`relative flex aspect-square w-[calc(100%-4px)] max-w-[30px] items-center justify-center rounded-full border-[1.5px] text-sm transition-colors duration-200 ${
                  value[column] === digit
                    ? "border-brand-600 text-white"
                    : "border-brand-300 text-brand-600"
                }`}
              >
                <span
                  className={`absolute -inset-px rounded-full bg-brand-600 transition-transform duration-300 ease-mark ${
                    value[column] === digit ? "scale-100" : "scale-0"
                  }`}
                />
                <span className="relative">{digit}</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
