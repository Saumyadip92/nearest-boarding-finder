const variants = {
  confirmed: {
    active: "border-[#30d158] bg-[#0e2b1a]",
  },
  rac: {
    active: "border-[#64a8ff] bg-[#11233a]",
  },
  lowwl: {
    active: "border-[#f472b6] bg-[#351423]",
  },
};

export function StatusTile({ type, title, text, active }) {
  return (
    <div
      className={[
        "min-h-[74px] rounded-lg border border-[#30343d] bg-[#202329] p-2.5",
        active ? variants[type]?.active : "",
      ].join(" ")}
    >
      <strong className="block text-xs font-bold text-[#f1f3f5]">{title}</strong>
      <span className="mt-1.5 block text-xs leading-snug text-[#a6adba]">{text}</span>
    </div>
  );
}
