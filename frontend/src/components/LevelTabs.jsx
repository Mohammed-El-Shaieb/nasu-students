import { useRef } from "react";

/** Tabs on the tinted band of a page. The content below has id="level-panel". */
export default function LevelTabs({ labels, selected, onSelect }) {
  const refs = useRef([]);
  const onKeyDown = (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (selected + step + labels.length) % labels.length;
    onSelect(next);
    refs.current[next].focus();
  };
  return (
    <div
      role="tablist"
      aria-label="Levels"
      onKeyDown={onKeyDown}
      className="-mb-px mt-3 flex gap-1.5 overflow-x-auto"
    >
      {labels.map((label, index) => (
        <button
          key={label}
          ref={(node) => {
            refs.current[index] = node;
          }}
          type="button"
          role="tab"
          id={`level-tab-${index}`}
          aria-selected={index === selected}
          aria-controls="level-panel"
          tabIndex={index === selected ? 0 : -1}
          onClick={() => onSelect(index)}
          className={`min-h-[54px] shrink-0 whitespace-nowrap rounded-t-xl px-7 font-medium max-sm:px-4 focus:outline-none focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-navy-900 ${
            index === selected ? "bg-white text-navy-900" : "bg-brand-200/60 text-brand-600"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
