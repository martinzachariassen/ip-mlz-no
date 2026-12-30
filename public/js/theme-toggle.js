const root = document.documentElement;
const toggle = document.querySelector("[data-theme-toggle]");
const theme = window.mlzTheme;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

const current = () =>
  root.getAttribute("data-theme") === "dark" ? "dark" : "light";

function label() {
  toggle.setAttribute(
    "aria-label",
    current() === "dark" ? "Switch to light theme" : "Switch to dark theme",
  );
}

function set(next) {
  theme.apply(next);
  label();
}

// Picking the theme the OS already wants clears the choice, so the page goes
// back to following the system.
function remember(next) {
  try {
    if (next === theme.system()) localStorage.removeItem("theme");
    else localStorage.setItem("theme", next);
  } catch {}
}

let latestTransition;
function switchTo(next) {
  if (!document.startViewTransition || reduced.matches) {
    set(next);
    return;
  }

  const box = toggle.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const radius = Math.hypot(
    Math.max(x, innerWidth - x),
    Math.max(y, innerHeight - y),
  );

  root.classList.add("theme-switching");
  const transition = document.startViewTransition(() => set(next));
  latestTransition = transition;
  transition.ready
    .then(() => {
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${radius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 450,
          easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => {});
  transition.finished.finally(() => {
    if (transition === latestTransition) {
      root.classList.remove("theme-switching");
    }
  });
}

if (toggle && theme) {
  label();
  toggle.addEventListener("click", () => {
    const next = current() === "dark" ? "light" : "dark";
    remember(next);
    switchTo(next);
  });
  theme.query.addEventListener("change", () => {
    if (!theme.stored()) set(theme.system());
  });
}
