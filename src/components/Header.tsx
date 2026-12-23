import { useEffect, useId, useRef, type MouseEvent } from "react";
import { ProgressGauge } from "./ProgressGauge";
import "./Header.css";

type HeaderProps = {
  mode?: "log" | "notes";
  noteDetail?: boolean;
  notesListHref?: string;
  active: string;
  progress: number;
  scrolled: boolean;
  menuOpen: boolean;
  onMenuChange: (open: boolean) => void;
  onNavigate: (id: string) => void;
};

const logNavigation = [
  { id: "home", label: "Home" },
  { id: "about", label: "About" },
  { id: "skills", label: "Skills" },
  { id: "projects", label: "Projects" },
  { id: "contact", label: "Contact" },
  { id: "notes", label: "Notes ↗", href: "/notes/" },
];

export function Header({
  mode = "log",
  noteDetail = false,
  notesListHref = "/notes/",
  active,
  progress,
  scrolled,
  menuOpen,
  onMenuChange,
  onNavigate,
}: HeaderProps) {
  const isNotes = mode === "notes";
  const navigation: { id: string; label: string; href?: string }[] = isNotes ? [
    { id: "categories", label: "Categories", href: `${notesListHref}#categories` },
    { id: "search", label: "Search", href: `${notesListHref}#search` },
    { id: "log", label: "Log ↗", href: "/" },
  ] : logNavigation;
  const switchHref = isNotes ? "/" : "/notes/";
  const brandLabel = isNotes ? "MHDN · 첫 페이지로 이동" : "MHDL · 맨 위로 이동";
  const pageUrl = `${window.location.pathname}${window.location.search}`;
  const brandHref = isNotes ? "/notes/" : pageUrl;
  const dialogId = useId();
  const dialogTitleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const logoRef = useRef<HTMLAnchorElement>(null);
  const desktopNavRef = useRef<HTMLElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const pendingNavigationRef = useRef<string | null>(null);
  const navigationFrameRef = useRef<number | null>(null);

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 1081px)");
    const closeOnDesktop = () => {
      if (desktopQuery.matches) onMenuChange(false);
    };

    closeOnDesktop();
    desktopQuery.addEventListener("change", closeOnDesktop);
    return () => desktopQuery.removeEventListener("change", closeOnDesktop);
  }, [onMenuChange]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (menuOpen && window.matchMedia("(max-width: 1080px)").matches) {
      if (!dialog.open) {
        returnFocusRef.current =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [menuOpen]);

  useEffect(
    () => () => {
      if (navigationFrameRef.current !== null) {
        window.cancelAnimationFrame(navigationFrameRef.current);
      }
    },
    [],
  );

  const navigate = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    event.preventDefault();
    if (dialogRef.current?.open) {
      pendingNavigationRef.current = id;
      onMenuChange(false);
      return;
    }

    onMenuChange(false);
    onNavigate(id);
  };

  const handleLink = (event: MouseEvent<HTMLAnchorElement>, id: string, href?: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const localNotesSection = isNotes && !noteDetail && (id === "search" || id === "categories");
    if (href && !localNotesSection) {
      onMenuChange(false);
      return;
    }
    navigate(event, id);
  };

  const brand = (
    <span className="mhdl-brand" aria-hidden="true">
      MHD<span className="mhdl-brand__end">
        <span>
          <span className="mhdl-brand__slot">{isNotes ? "N" : "L"}</span>
          <span className="mhdl-brand__dot">.</span>
        </span>
        <span className="mhdl-brand__measure">
          <span>{isNotes ? "L" : "N"}</span><span>.</span>
        </span>
      </span>
    </span>
  );

  const handleDialogClose = () => {
    // An earlier close event must not dismiss a dialog that has already reopened.
    if (dialogRef.current?.open) return;
    if (menuOpen) onMenuChange(false);

    const pendingId = pendingNavigationRef.current;
    if (pendingId !== null) {
      pendingNavigationRef.current = null;
      returnFocusRef.current = null;
      // Let the parent release its scroll lock before focusing and scrolling the section.
      navigationFrameRef.current = window.requestAnimationFrame(() => {
        navigationFrameRef.current = null;
        onNavigate(pendingId);
      });
      return;
    }

    const previousTarget = returnFocusRef.current;
    const desktopTarget = desktopNavRef.current?.querySelector<HTMLElement>(
      '[aria-current="location"]',
    );
    const focusTarget = window.matchMedia("(min-width: 1081px)").matches
      ? (desktopTarget ?? logoRef.current)
      : previousTarget?.isConnected &&
          previousTarget.getClientRects().length > 0
        ? previousTarget
        : menuButtonRef.current;

    focusTarget?.focus({ preventScroll: true });
    returnFocusRef.current = null;
  };

  return (
    <>
      <header
        className={`mhdl-header${scrolled ? " mhdl-header--scrolled" : ""}`}
      >
        <div className="mhdl-header__inner">
          <div className="mhdl-header__identity">
            <a
              ref={logoRef}
              className="mhdl-header__logo"
              href={brandHref}
              aria-label={brandLabel}
              title={brandLabel}
              onClick={(event) => handleLink(event, "home", isNotes ? brandHref : undefined)}
            >
              {brand}
            </a>
            <a className="mhdl-header__mobile-switch" href={switchHref}>{isNotes ? "Log" : "Notes"} ↗</a>
            <ProgressGauge progress={progress} />
          </div>

          <nav
            ref={desktopNavRef}
            className="mhdl-header__nav"
            aria-label="주요 메뉴"
          >
            {navigation.map(({ id, label, href }) => (
              <a
                key={id}
                href={href ?? pageUrl}
                className="mhdl-header__link"
                aria-current={active === id ? "location" : undefined}
                onClick={(event) => handleLink(event, id, href)}
              >
                {label}
              </a>
            ))}
          </nav>

          <button
            ref={menuButtonRef}
            className="mhdl-header__menu-button"
            type="button"
            aria-label="메뉴 열기"
            aria-controls={dialogId}
            aria-expanded={menuOpen}
            aria-haspopup="dialog"
            onClick={() => onMenuChange(true)}
          >
            <span className="mhdl-header__menu-icon" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
        </div>
      </header>

      <dialog
        ref={dialogRef}
        id={dialogId}
        className="mhdl-menu"
        aria-labelledby={dialogTitleId}
        onCancel={(event) => {
          event.preventDefault();
          onMenuChange(false);
        }}
        onClose={handleDialogClose}
      >
        <h2 id={dialogTitleId} className="mhdl-header__sr-only">
          사이트 메뉴
        </h2>
        <div className="mhdl-menu__top">
          <a
            className="mhdl-header__logo"
            href={brandHref}
            aria-label={brandLabel}
            title={brandLabel}
            onClick={(event) => handleLink(event, "home", isNotes ? brandHref : undefined)}
          >
            {brand}
          </a>
          <button
            className="mhdl-header__menu-button mhdl-header__menu-button--close"
            type="button"
            aria-label="메뉴 닫기"
            autoFocus
            onClick={() => onMenuChange(false)}
          >
            <span className="mhdl-header__menu-icon" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
        </div>

        <div className="mhdl-menu__body" data-lenis-prevent>
          <nav className="mhdl-menu__nav" aria-label="모바일 주요 메뉴">
            {navigation.map(({ id, label, href }) => (
              <a
                key={id}
                href={href ?? pageUrl}
                className="mhdl-menu__link"
                aria-current={active === id ? "location" : undefined}
                onClick={(event) => handleLink(event, id, href)}
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="mhdl-menu__footer">
            <span className="mhdl-menu__footer-label">Let’s connect</span>
            <a href="mailto:tjalsgur328@gmail.com">tjalsgur328@gmail.com</a>
            <a
              href="https://github.com/minhyeok328"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub <span aria-hidden="true">↗</span>
              <span className="mhdl-header__sr-only"> (새 탭)</span>
            </a>
          </div>
        </div>
      </dialog>
    </>
  );
}
