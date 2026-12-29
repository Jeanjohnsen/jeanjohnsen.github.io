document.addEventListener("DOMContentLoaded", () => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    initParticles(reduceMotion);
    initScrollProgress();
    initReveal(reduceMotion);
    initSectionNav();
    initSignal(reduceMotion);
});

function initSignal(reduceMotion) {
    const signal = document.getElementById("signal");
    if (!signal) {
        return;
    }

    const trace = signal.querySelector(".signal-trace");
    const setpoint = signal.querySelector(".signal-setpoint");
    const dot = signal.querySelector(".signal-dot");
    const label = signal.querySelector(".signal-label");
    const gradient = signal.querySelector("linearGradient");
    const segments = 900;
    const introDuration = 2400;
    const flowDuration = 2800;
    const flowCycles = 4;
    const travelDuration = 1700;
    const tailLength = 0.4;
    let progress = 1;
    let transients = [];
    let flow = { from: 0, to: 0, start: -flowDuration };
    let animationFrame = 0;

    const getFlow = (now) => {
        const elapsed = Math.min(1, Math.max(0, (now - flow.start) / flowDuration));
        return flow.from + (flow.to - flow.from) * (1 - (1 - elapsed) ** 3);
    };

    // A switching transient: a steep front followed by fast, decaying ringing and noise.
    const getTransient = (t, { origin, start, strength }, now) => {
        const behind = origin + (now - start) / travelDuration - t;
        if (t < origin || behind < 0 || behind > tailLength) {
            return 0;
        }
        const envelope = strength * Math.exp(-behind / 0.06) * (1 - 0.6 * t);
        const noise = (Math.random() - 0.5) * 0.5;
        return envelope * (Math.cos((2 * Math.PI * behind) / 0.018) + noise);
    };

    const draw = (now = performance.now()) => {
        const width = signal.clientWidth;
        const height = signal.clientHeight;
        const middle = height * 0.44;
        const end = width - Math.max(20, (width - 1120) / 2);
        const cycles = width < 760 ? 6 : 10;
        const phase = getFlow(now);
        const lastPoint = Math.round(segments * progress);
        const points = [];

        for (let i = 0; i <= lastPoint; i += 1) {
            const t = i / segments;
            let level = 0.42 * Math.exp(-4.4 * t) * Math.cos(2 * Math.PI * (cycles * t - phase));
            transients.forEach((transient) => {
                level += getTransient(t, transient, now);
            });
            // Fade out at the end so the signal always meets the dot on the setpoint.
            level = Math.max(-0.46, Math.min(0.46, level)) * Math.min(1, (1 - t) / 0.08);
            points.push(`${(t * end).toFixed(1)} ${(middle - height * level).toFixed(1)}`);
        }

        trace.setAttribute("d", `M${points.join("L")}`);
        gradient.setAttribute("x2", end);
        dot.setAttribute("cx", (lastPoint / segments) * end);
        dot.setAttribute("cy", middle);
        setpoint.setAttribute("x2", width);
        setpoint.setAttribute("y1", middle);
        setpoint.setAttribute("y2", middle);
        label.style.left = `${end + 7}px`;
        label.style.top = `${middle}px`;
        label.style.opacity = progress === 1 ? "1" : "0";
    };

    const animate = (now) => {
        transients = transients.filter(
            ({ origin, start }) => origin + (now - start) / travelDuration < 1 + tailLength
        );
        const isActive = transients.length > 0 || now - flow.start < flowDuration;
        if (!isActive) {
            flow = { from: 0, to: 0, start: -flowDuration };
        }
        draw(now);
        animationFrame = isActive ? window.requestAnimationFrame(animate) : 0;
    };

    const disturb = (origin) => {
        const now = performance.now();
        const phase = getFlow(now) % 1;
        // Whole cycles bring the curve back to exactly the same resting shape.
        flow = { from: phase, to: Math.ceil(phase) + flowCycles, start: now };
        transients = [...transients.slice(-3), { origin, start: now, strength: 0.38 }];
        progress = 1;
        window.cancelAnimationFrame(animationFrame);
        animationFrame = window.requestAnimationFrame(animate);
    };

    signal.querySelector(".signal-button").addEventListener("click", () => disturb(0));

    signal.addEventListener("click", (event) => {
        if (!event.target.closest(".signal-button")) {
            const position = (event.clientX - signal.getBoundingClientRect().left) / signal.clientWidth;
            disturb(Math.min(0.9, Math.max(0, position)));
        }
    });

    window.addEventListener("resize", () => draw());

    if (reduceMotion) {
        draw();
        return;
    }

    const introStart = performance.now();
    const intro = (now) => {
        const elapsed = Math.min(1, Math.max(0, (now - introStart) / introDuration));
        progress = 1 - (1 - elapsed) ** 2;
        draw(now);
        animationFrame = elapsed < 1 ? window.requestAnimationFrame(intro) : 0;
    };
    intro(introStart);
}

function initScrollProgress() {
    const progress = document.getElementById("progress");
    if (!progress) {
        return;
    }

    const updateProgress = () => {
        const scrollTop = window.scrollY || window.pageYOffset;
        const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
        const ratio = scrollHeight > 0 ? Math.min(scrollTop / scrollHeight, 1) : 0;
        progress.style.width = `${ratio * 100}%`;
    };

    updateProgress();
    window.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress);
}

function initReveal(reduceMotion) {
    const elements = Array.from(document.querySelectorAll(".reveal"));
    if (!elements.length) {
        return;
    }

    if (reduceMotion || !("IntersectionObserver" in window)) {
        elements.forEach((element) => element.classList.add("is-visible"));
        return;
    }

    const observer = new IntersectionObserver(
        (entries, activeObserver) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) {
                    return;
                }

                entry.target.classList.add("is-visible");
                activeObserver.unobserve(entry.target);
            });
        },
        {
            threshold: 0.18,
            rootMargin: "0px 0px -8% 0px",
        }
    );

    elements.forEach((element) => observer.observe(element));
}

function initSectionNav() {
    const links = Array.from(document.querySelectorAll("[data-nav-link]"));
    const sections = Array.from(document.querySelectorAll("[data-section]"));

    if (!links.length || !sections.length) {
        return;
    }

    const header = document.querySelector(".site-header");
    let currentActiveSection = "";

    const getHeaderOffset = () => {
        const headerHeight = header ? header.getBoundingClientRect().height : 0;
        return headerHeight + 24;
    };

    const setActiveLink = (sectionId) => {
        currentActiveSection = sectionId;
        links.forEach((link) => {
            const isActive = link.dataset.navLink === sectionId;
            link.classList.toggle("is-active", isActive);

            if (isActive) {
                link.setAttribute("aria-current", "true");
            } else {
                link.removeAttribute("aria-current");
            }
        });
    };

    links.forEach((link) => {
        link.addEventListener("click", (event) => {
            const targetId = link.dataset.navLink;
            const target = targetId ? document.getElementById(targetId) : null;

            if (!target) {
                return;
            }

            event.preventDefault();
            const targetTop = target.getBoundingClientRect().top + window.scrollY - getHeaderOffset();

            window.scrollTo({
                top: Math.max(targetTop, 0),
                behavior: "smooth",
            });

            history.replaceState(null, "", `#${targetId}`);
            setActiveLink(targetId);
        });
    });

    if ("IntersectionObserver" in window) {
        const observer = new IntersectionObserver(
            (entries) => {
                const visibleEntries = entries
                    .filter((entry) => entry.isIntersecting)
                    .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

                if (!visibleEntries.length) {
                    return;
                }

                const activeSection = visibleEntries[0].target.dataset.section;
                if (activeSection && activeSection !== currentActiveSection) {
                    setActiveLink(activeSection);
                    history.replaceState(null, "", `#${activeSection}`);
                }
            },
            {
                rootMargin: "-22% 0px -52% 0px",
                threshold: [0, 0.15, 0.3, 0.5, 0.75],
            }
        );

        sections.forEach((section) => observer.observe(section));
    } else {
        const onScroll = () => {
            let activeId = sections[0].dataset.section;
            const offset = getHeaderOffset();

            sections.forEach((section) => {
                if (window.scrollY >= section.offsetTop - offset - 12) {
                    activeId = section.dataset.section;
                }
            });

            if (activeId) {
                setActiveLink(activeId);
            }
        };

        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
    }

    const initialHash = window.location.hash.replace("#", "");
    const initialTarget = initialHash ? document.getElementById(initialHash) : null;

    if (initialTarget) {
        window.requestAnimationFrame(() => {
            const targetTop = initialTarget.getBoundingClientRect().top + window.scrollY - getHeaderOffset();
            window.scrollTo(0, Math.max(targetTop, 0));
        });
        setActiveLink(initialHash);
    } else {
        setActiveLink(sections[0].dataset.section || "");
    }
}

function initParticles(reduceMotion) {
    const canvas = document.getElementById("particles");
    if (!canvas || reduceMotion) {
        return;
    }

    const context = canvas.getContext("2d");
    if (!context) {
        return;
    }

    let width = 0;
    let height = 0;
    let particles = [];
    let animationFrame = 0;

    function resize() {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;

        particles = Array.from({ length: Math.max(32, Math.min(48, Math.round(width / 34))) }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            vx: (Math.random() - 0.5) * 0.38,
            vy: (Math.random() - 0.5) * 0.38,
            radius: Math.random() * 1.6 + 0.5,
            color: Math.random() > 0.5 ? "0,255,204" : "255,0,170",
        }));
    }

    function draw() {
        context.clearRect(0, 0, width, height);

        particles.forEach((particle) => {
            particle.x += particle.vx;
            particle.y += particle.vy;

            if (particle.x < 0 || particle.x > width) {
                particle.vx *= -1;
            }

            if (particle.y < 0 || particle.y > height) {
                particle.vy *= -1;
            }

            context.beginPath();
            context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
            context.fillStyle = `rgba(${particle.color}, 0.6)`;
            context.fill();
        });

        for (let i = 0; i < particles.length; i += 1) {
            for (let j = i + 1; j < particles.length; j += 1) {
                const dx = particles[i].x - particles[j].x;
                const dy = particles[i].y - particles[j].y;
                const distance = Math.hypot(dx, dy);

                if (distance < 120) {
                    context.beginPath();
                    context.moveTo(particles[i].x, particles[i].y);
                    context.lineTo(particles[j].x, particles[j].y);
                    context.strokeStyle = `rgba(0,255,204,${0.12 * (1 - distance / 120)})`;
                    context.lineWidth = 0.5;
                    context.stroke();
                }
            }
        }

        animationFrame = window.requestAnimationFrame(draw);
    }

    window.addEventListener("resize", resize);
    window.addEventListener(
        "beforeunload",
        () => {
            if (animationFrame) {
                window.cancelAnimationFrame(animationFrame);
            }
        },
        { once: true }
    );

    resize();
    draw();
}
