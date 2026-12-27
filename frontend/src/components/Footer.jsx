const CREATORS = [
  { name: "Mohamed El-Shaieb", url: "https://github.com/Mohammed-El-Shaieb" },
  { name: "Omar Ayman Ali", url: "https://github.com/Omar-Ayman-Ali" },
];

/** Credits the people who made the site. */
export default function Footer({ className = "" }) {
  return (
    <footer className={className}>
      <p className="border-t border-slate-200 py-5 text-[15px] leading-loose text-slate-500">
        Made by{" "}
        {CREATORS.map(({ name, url }, index) => (
          <span key={url}>
            {index > 0 ? " and " : ""}
            <a href={url} target="_blank" rel="noreferrer" className="whitespace-nowrap rounded text-brand-600 underline underline-offset-2 hover:text-brand-700 focus:outline-none focus-visible:outline-3 focus-visible:outline-navy-900">
              {name}
            </a>
          </span>
        ))}
      </p>
    </footer>
  );
}
