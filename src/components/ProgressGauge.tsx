import { useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";

export function ProgressGauge({ progress }: { progress: number }) {
  const target = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  const value = useRef({ progress: target });
  const [displayed, setDisplayed] = useState(target);
  const [reduced, setReduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(preference.matches);
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useLayoutEffect(() => {
    if (reduced) {
      value.current.progress = target;
      setDisplayed(target);
      return;
    }

    const tween = gsap.to(value.current, {
      progress: target,
      duration: 0.36,
      ease: "power2.out",
      onUpdate: () => setDisplayed(value.current.progress),
    });
    return () => { tween.kill(); };
  }, [target, reduced]);

  const percent = Math.round(displayed * 100);
  return (
    <div className="mhdl-header__progress" role="progressbar" aria-label="탐색 진행률" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <span className="mhdl-header__progress-track" aria-hidden="true">
        <span className="mhdl-header__progress-fill" style={{ transform: `scaleX(${displayed})` }} />
      </span>
      <span className="mhdl-header__progress-label" aria-hidden="true">{percent}%</span>
    </div>
  );
}
