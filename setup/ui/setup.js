const { invoke } = window.__TAURI__.core;

// The same choices as Settings in Cleaminal (ui/settings.ts).
const colors = {
    blue: "#3b82f6",
    teal: "#14b8a6",
    green: "#22c55e",
    purple: "#8b5cf6",
    rose: "#f43f5e",
    amber: "#f59e0b",
};
const strengths = { subtle: 7, medium: 13, strong: 20 };

const element = (id) => document.getElementById(id);
const look = { tint: "none", customTint: "#3b82f6", strength: "medium", glass: false };
// The tint to use if the tint card is picked again.
let color = "blue";
let step = "welcome";
let glassShown;

const mode = () => (look.glass ? "glass" : look.tint === "none" ? "black" : "tint");

function option(group, name, label, pick) {
    const button = document.createElement("button");
    button.type = "button";
    button.role = "radio";
    button.dataset.value = name;
    button.ariaLabel = name;
    button.textContent = label;
    button.addEventListener("click", () => {
        pick();
        draw();
    });
    element(group).append(button);
    return button;
}

for (const [name, value] of Object.entries(colors)) {
    option("colors", name, "", () => (look.tint = color = name)).style.background = value;
}
for (const name of Object.keys(strengths)) {
    option("strengths", name, name[0].toUpperCase() + name.slice(1), () => (look.strength = name));
}
for (const card of document.querySelectorAll("[data-mode]")) {
    card.addEventListener("click", () => {
        look.glass = card.dataset.mode === "glass";
        look.tint = card.dataset.mode === "tint" ? color : "none";
        draw();
    });
}

function draw() {
    for (const card of document.querySelectorAll("[data-mode]")) {
        card.ariaChecked = String(card.dataset.mode === mode());
    }
    for (const button of element("colors").children) {
        button.ariaChecked = String(button.dataset.value === look.tint);
    }
    for (const button of element("strengths").children) {
        button.ariaChecked = String(button.dataset.value === look.strength);
    }
    element("tints").classList.toggle("off", mode() !== "tint");
    const shade = look.tint === "custom" ? look.customTint : colors[color];
    document.documentElement.style.setProperty("--tint", shade);
    document.documentElement.style.setProperty("--amount", `${strengths[look.strength]}%`);

    // Glass is the one choice this window tries on itself.
    if (look.glass !== glassShown) {
        glassShown = look.glass;
        document.documentElement.classList.toggle("glass", look.glass);
        void invoke("set_look", { glass: look.glass, color: "#090909" });
    }
}

const pages = {
    welcome: { title: "", subtitle: "", back: "Cancel", next: "Get started" },
    look: { title: "Pick your look", subtitle: "You can change this later in Settings.", count: "1 of 2", back: "Back", next: "Next" },
    options: { title: "A couple of options", subtitle: "Tick what you want.", count: "2 of 2", back: "Back", next: "Install" },
    working: { title: "Installing Cleaminal", subtitle: "" },
    done: { title: "Cleaminal is installed", subtitle: "", back: "Close", next: "Open Cleaminal" },
    updating: { section: "working", title: "Updating Cleaminal", subtitle: "It opens again when this is done." },
    stopped: { section: "none", title: "Cleaminal was not updated", subtitle: "", back: "Close", next: "Try again" },
    remove: {
        title: "Remove Cleaminal?",
        subtitle: "Replacement mode and the folder menu entry go with it.",
        back: "Cancel",
        next: "Remove",
    },
    removing: { section: "working", title: "Removing Cleaminal", subtitle: "" },
    removed: { section: "none", title: "Cleaminal has been removed", subtitle: "", next: "Close" },
};

function show(name) {
    step = name;
    const page = pages[name];
    for (const section of document.querySelectorAll("section")) {
        section.hidden = section.id !== (page.section ?? name);
    }
    document.body.classList.toggle("first", name === "welcome");
    element("title").textContent = page.title;
    element("subtitle").textContent = page.subtitle;
    element("count").textContent = page.count ?? "";
    element("problem").textContent = "";
    for (const id of ["back", "next"]) {
        element(id).hidden = !page[id];
        element(id).textContent = page[id] ?? "";
    }
}

async function install() {
    show("working");
    const choice = { look, replace: element("replace").checked, nano: element("nano").checked };
    try {
        element("subtitle").textContent = "Getting the latest version";
        const latest = await invoke("fetch");
        element("subtitle").textContent = latest ? `Version ${latest}` : "";
        const note = await invoke("run", { choice });
        show("done");
        if (note) {
            element("note").textContent = note;
        }
    } catch (error) {
        show("options");
        element("problem").textContent = String(error);
    }
}

async function update() {
    show("updating");
    try {
        await invoke("update");
        void invoke("finish", { open: true });
    } catch (error) {
        show("stopped");
        element("problem").textContent = String(error);
    }
}

async function remove() {
    show("removing");
    try {
        await invoke("remove", { settings: element("settings").checked });
        show("removed");
    } catch (error) {
        show("remove");
        element("problem").textContent = String(error);
    }
}

element("next").addEventListener("click", () => {
    if (step === "welcome") {
        show("look");
    } else if (step === "look") {
        show("options");
    } else if (step === "options") {
        void install();
    } else if (step === "stopped") {
        void update();
    } else if (step === "remove") {
        void remove();
    } else {
        void invoke("finish", { open: step === "done" });
    }
});

element("back").addEventListener("click", () => {
    if (step === "options") {
        show("look");
    } else if (step === "look") {
        show("welcome");
    } else {
        void invoke("finish", { open: false });
    }
});

document.addEventListener("contextmenu", (event) => event.preventDefault());

async function start() {
    const mode = await invoke("mode");
    const found = await invoke("found");
    Object.assign(look, found.look);
    if (colors[look.tint]) {
        color = look.tint;
    }
    element("replace").checked = found.replacing;
    element("nano-row").hidden = found.nano;
    draw();
    if (mode === "update") {
        void update();
    } else {
        show(mode === "uninstall" ? "remove" : "welcome");
    }
    document.body.hidden = false;
}

draw();
void start();
