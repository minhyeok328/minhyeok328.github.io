type BrandWordProps = {
  word: "MHDL" | "MHDN";
  className?: string;
};

export function BrandWord({ word, className = "" }: BrandWordProps) {
  return (
    <div className={`brand-word ${className}`} aria-hidden="true">
      {word.split("").map((letter, i) => (
        <span className={`letter letter-${i}`} key={letter}>
          <span className="letter-enter">
            <span className="glyph">{letter}</span>
          </span>
        </span>
      ))}
    </div>
  );
}
