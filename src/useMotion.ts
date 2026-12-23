import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

export function useMotion(
  root: RefObject<HTMLDivElement | null>,
  ready: boolean,
  enabled: boolean,
  animateHero: boolean,
) {
  const lenis = useRef<Lenis | null>(null);
  const refresh = useCallback(() => ScrollTrigger.refresh(), []);
  useLayoutEffect(() => {
    if (!ready || !root.current || !enabled) return;
    const mm = gsap.matchMedia();
    mm.add(
      "(prefers-reduced-motion: no-preference)",
      () => {
        if (animateHero) {
          gsap.from(".hero-title-line span", {
            yPercent: 110,
            duration: 0.85,
            stagger: 0.12,
            ease: "power3.out",
          });
          gsap.from(".hero .letter-enter", {
            y: 30,
            opacity: 0,
            duration: 0.7,
            stagger: 0.13,
            ease: "power2.out",
          });
        }
        gsap.from(".portrait-wrap", {
          y: 130,
          opacity: 0,
          scrollTrigger: {
            trigger: ".portrait-wrap",
            start: "top 90%",
            end: "top 52%",
            scrub: 0.8,
          },
        });
        gsap.from(".about-links > *", {
          x: (_index: number, target: HTMLElement) => {
            const panel = target.closest(".about-panel");
            const padding = panel ? parseFloat(getComputedStyle(panel).paddingRight) : 60;
            return Math.min(60, Math.max(0, padding));
          },
          opacity: 0,
          stagger: 0.12,
          scrollTrigger: {
            trigger: ".about-links",
            start: "top 95%",
            end: "top 78%",
            scrub: 0.5,
            invalidateOnRefresh: true,
          },
        });
      },
      root,
    );
    mm.add(
      "(min-width: 1081px) and (min-height: 680px) and (prefers-reduced-motion: no-preference)",
      () => {
        const smooth = new Lenis({
          duration: 1.2,
          smoothWheel: true,
          anchors: false,
        });
        lenis.current = smooth;
        const tick = (time: number) => smooth.raf(time * 1000);
        smooth.on("scroll", ScrollTrigger.update);
        gsap.ticker.add(tick);

        const skillSection = root.current?.querySelector<HTMLElement>(".skills");
        const skillStack = skillSection?.querySelector<HTMLElement>(".skills-stack");
        const developmentCard = skillStack?.querySelector<HTMLElement>(".skill-card--development");
        const dataCard = skillStack?.querySelector<HTMLElement>(".skill-card--data-ai");
        const dataLayer = skillStack?.querySelector<HTMLElement>(".skill-card-layer--data-ai");
        const updateSkillStack = () => {
          if (!skillSection || !developmentCard || !dataCard) return;
          const peek = parseFloat(getComputedStyle(skillSection).getPropertyValue("--skill-stack-peek"));
          const stackHeight = Math.max(developmentCard.offsetHeight, dataCard.offsetHeight + peek);
          skillSection.style.setProperty("--skill-stack-height", `${stackHeight}px`);
          skillSection.style.setProperty("--skill-development-spacer", `${stackHeight - developmentCard.offsetHeight}px`);
          skillSection.style.setProperty("--skill-data-spacer", `${stackHeight - dataCard.offsetHeight - peek}px`);
          // Leave room for the fixed header and keep taller cards fully readable.
          skillSection.toggleAttribute("data-stacked", stackHeight <= window.innerHeight - 108);
        };
        updateSkillStack();
        const skillObserver = new ResizeObserver(() => {
          updateSkillStack();
          ScrollTrigger.refresh();
        });
        if (developmentCard) skillObserver.observe(developmentCard);
        if (dataCard) skillObserver.observe(dataCard);
        window.addEventListener("resize", updateSkillStack);

        const scatter = [
          { x: -110, y: 240, rotation: 18 },
          { x: -25, y: 160, rotation: -12 },
          { x: 75, y: 220, rotation: -25 },
          { x: 60, y: 380, rotation: 18 },
        ];
        gsap.utils
          .toArray<HTMLElement>(".hero .letter")
          .forEach((letter, index) => {
            gsap.to(letter, {
              ...scatter[index],
              ease: "none",
              scrollTrigger: {
                trigger: ".hero",
                start: "top top",
                end: "bottom top",
                scrub: 0.3,
              },
            });
          });
        const stackEntry = gsap.timeline({
          defaults: { ease: "none", transformOrigin: "50% 0%" },
          scrollTrigger: {
            trigger: ".skill-card-layer--data-ai",
            start: "top 85%",
            end: () => {
              const top = dataLayer ? parseFloat(getComputedStyle(dataLayer).top) : NaN;
              return `top ${Number.isFinite(top) ? top : 206}px`;
            },
            scrub: 0.7,
          },
        });
        stackEntry.fromTo(".skill-card--development",
          { scale: 1, rotateX: 0, filter: "brightness(1)" },
          { scale: 0.9, rotateX: -10, filter: "brightness(.96)" },
          0,
        );
        stackEntry.fromTo(".skill-card--data-ai",
          { scale: 1, rotateX: 0, filter: "brightness(1)" },
          { scale: 0.96, rotateX: -5, filter: "brightness(.99)" },
          0,
        );

        gsap.utils
          .toArray<HTMLElement>(".footer-word .letter")
          .forEach((letter, index) => {
            gsap.fromTo(
              letter,
              { y: 70 + index * 14, rotation: [10, -7, 8, -10][index] },
              {
                y: -20,
                rotation: [0, 4, -4, 2][index],
                ease: "none",
                scrollTrigger: {
                  trigger: ".contact",
                  start: "top 80%",
                  end: "bottom bottom",
                  scrub: 1,
                },
              },
            );
          });
        return () => {
          skillObserver.disconnect();
          window.removeEventListener("resize", updateSkillStack);
          skillSection?.removeAttribute("data-stacked");
          skillSection?.style.removeProperty("--skill-stack-height");
          skillSection?.style.removeProperty("--skill-development-spacer");
          skillSection?.style.removeProperty("--skill-data-spacer");
          gsap.ticker.remove(tick);
          smooth.destroy();
          lenis.current = null;
        };
      },
      root,
    );
    let alive = true;
    void document.fonts.ready.then(() => {
      if (alive) ScrollTrigger.refresh();
    });
    return () => {
      alive = false;
      mm.revert();
    };
  }, [root, ready, enabled, animateHero]);
  return { lenis, refresh };
}
