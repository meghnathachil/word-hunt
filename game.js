const $ = id => document.getElementById(id);
const random = items => items[Math.floor(Math.random() * items.length)];

const size = 4, total = size * size, exit = total - 1;

let level = Number(localStorage.getItem("wordHuntLevel")) || 1;
let score = Number(localStorage.getItem("wordHuntScore")) || 0;
let highScore = Number(localStorage.getItem("highScore")) || 0;
let moves, position, startingScore;
let board = [], solution = [], selected = [], found = [];
let dictionary = new Set(), wordGroups = {};
let finished = true, dragging = false, soundEnabled = false;
let audio, lastTile;

function adjacent(a, b) {
    return a !== b &&
        Math.abs(Math.floor(a / size) - Math.floor(b / size)) <= 1 &&
        Math.abs(a % size - b % size) <= 1;
}

function getWord(path = selected) {
    return path.map(i => board[i]).join("");
}

function generateChain() {
    const three = Object.values(wordGroups).flat()
        .filter(w => w.length === 3);

    for (let first of three.sort(() => Math.random() - 0.5)) {
        const middle = (wordGroups[first.at(-1)] || [])
            .filter(w => w.length === 4);

        for (let second of middle.sort(() => Math.random() - 0.5)) {
            const last = (wordGroups[second.at(-1)] || [])
                .filter(w => w.length === 3 && w !== first);

            if (last.length) return [first, second, random(last)];
        }
    }

    throw new Error("No valid word chain found.");
}

function generatePath(path = [0]) {
    if (path.length === 7) {
        return adjacent(path.at(-1), exit)
            ? [...path, exit] : null;
    }

    const neighbors = Array.from({ length: exit }, (_, i) => i)
        .filter(i => !path.includes(i) && adjacent(path.at(-1), i));

    while (neighbors.length) {
        const next = neighbors.splice(
            Math.floor(Math.random() * neighbors.length), 1
        )[0];

        const result = generatePath([...path, next]);
        if (result) return result;
    }

    return null;
}

function generateBoard() {
    const letters = "AAAAEEEEIIIIOOOOUUBCDFGHKLMNPRSTVWY";
    const difficulty = Math.min(0.6, 1 - 1 / 1.02 ** (level - 1));

    board = Array.from({ length: total }, () =>
        random(Math.random() < difficulty ? "JQXZKV" : letters)
    );

    const chain = generateChain();
    const path = generatePath();

    solution = [
        path.slice(0, 3),
        path.slice(2, 6),
        path.slice(5, 8)
    ];

    chain.forEach((word, i) =>
        solution[i].forEach((tile, j) => board[tile] = word[j])
    );
}

function animate(id, animation) {
    $(id).classList.remove(animation);
    void $(id).offsetWidth;
    $(id).classList.add(animation);
}

function render() {
    if ($("board").children.length !== total) {
        $("board").innerHTML = board.map((_, i) =>
            `<div data-index="${i}" class="tile"></div>`
        ).join("");
    }

    board.forEach((letter, i) => {
        const tile = $("board").children[i];

        tile.textContent = letter;
        tile.classList.toggle("start", i === 0);
        tile.classList.toggle("exit", i === exit);
        tile.classList.toggle("current", i === position);
        tile.classList.toggle("selected", selected.includes(i));
    });

    $("level").textContent = level;
    $("moves").textContent = moves;
    $("score").textContent = score;
    $("current-word").textContent = getWord() || "---";

    $("found-words").innerHTML = found.map(word =>
        `<span class="word-tag">${word}</span>`
    ).join("");

    drawConnections();
    updateHighScore();
}

function selectTile(i) {
    if (finished) return;

    if (!selected.length && i !== position) {
        $("message").textContent = "Start from your current tile!";
        return;
    }

    if (selected.length > 1 && i === selected.at(-2)) {
        selected.pop();
    } else {
        if (selected.length &&
            (selected.includes(i) || !adjacent(selected.at(-1), i))) return;

        selected.push(i);
        playSound(400 + selected.length * 70);
    }

    render();
}

$("board").onpointerdown = e => {
    if (finished) return;

    e.preventDefault();

    const tile = e.target.closest(".tile");
    if (!tile) return;

    selected = [];
    lastTile = Number(tile.dataset.index);

    if (lastTile !== position) {
        $("message").textContent = "Start from your current tile!";
        return;
    }

    dragging = true;
    selectTile(lastTile);
};

document.addEventListener("pointermove", e => {
    if (!dragging) return;

    const tile = document.elementFromPoint(e.clientX, e.clientY)
        ?.closest(".tile");

    if (tile && Number(tile.dataset.index) !== lastTile) {
        lastTile = Number(tile.dataset.index);
        selectTile(lastTile);
    }
});

document.addEventListener("pointerup", () => {
    if (!dragging) return;

    dragging = false;

    if (selected.length >= 3) {
        submitWord();
    } else {
        $("message").textContent = "Find a word with at least 3 letters!";
    }

    selected = [];
    render();
});

document.addEventListener("pointercancel", () => {
    if (!dragging) return;

    dragging = false;
    selected = [];
    render();
});

function submitWord() {
    if (finished) return;

    const word = getWord();

    if (word.length < 3 || !dictionary.has(word) || found.includes(word)) {
        $("message").textContent = found.includes(word)
            ? "You already found that word!"
            : "Not quite! Try another word.";

        animate("message", "error");
        playSound(180);
        return;
    }

    position = selected.at(-1);
    found.push(word);
    score += word.length * 10;
    moves--;
    selected = [];

    $("message").textContent = `Nice work! +${word.length * 10} points`;

    render();
    animate("score", "success");
    playSound(850);

    if (position === exit) endGame(true);
    else if (!moves) endGame(false);
}

function hint() {
    if (finished || dragging) return;

    function search(path) {
        const word = getWord(path);

        if (word.length >= 3 && dictionary.has(word)
            && !found.includes(word)) return path;

        if (path.length === 6) return null;

        for (let i = 0; i < total; i++) {
            if (!path.includes(i) && adjacent(path.at(-1), i)) {
                const result = search([...path, i]);
                if (result) return result;
            }
        }

        return null;
    }

    const result = solution.find(path =>
        path[0] === position && !found.includes(getWord(path))
    ) || search([position]);

    if (result) {
    selected = [...result];
    render();
    $("message").textContent = `Hint: ${getWord()}`;
} else {
        $("message").textContent = "No hint available.";
    }
}

function drawConnections() {
    const svg = $("connections");
    if (!svg) return;

    const bounds = svg.getBoundingClientRect();
    svg.innerHTML = "";

    for (let i = 1; i < selected.length; i++) {
        const a = $("board").children[selected[i - 1]].getBoundingClientRect();
        const b = $("board").children[selected[i]].getBoundingClientRect();

        svg.innerHTML += `<line
            x1="${a.left + a.width / 2 - bounds.left}"
            y1="${a.top + a.height / 2 - bounds.top}"
            x2="${b.left + b.width / 2 - bounds.left}"
            y2="${b.top + b.height / 2 - bounds.top}"
        />`;
    }
}

function playSound(frequency = 500) {
    if (!soundEnabled) return;

    audio ||= new AudioContext();
    audio.resume();

    const tone = audio.createOscillator();
    const volume = audio.createGain();

    tone.connect(volume);
    volume.connect(audio.destination);
    tone.frequency.value = frequency;
    volume.gain.value = 0.04;
    tone.start();
    tone.stop(audio.currentTime + 0.12);
}

function confetti() {
    if (!$("confetti")) return;

    const colors = ["#8874f5", "#ffd166", "#74d9ad", "#ff91b8"];

    $("confetti").innerHTML = Array.from({ length: 70 }, () =>
        `<div class="confetti-piece" style="
            left: ${Math.random() * 100}%;
            background: ${random(colors)};
            animation-delay: ${Math.random()}s">
        </div>`
    ).join("");

    setTimeout(() => $("confetti").innerHTML = "", 4000);
}

function updateHighScore() {
    highScore = Math.max(highScore, score);
    localStorage.setItem("highScore", highScore);

    if ($("high-score")) $("high-score").textContent = highScore;
}

function endGame(won) {
    finished = true;
    dragging = false;

    $("result-modal").hidden = false;
    $("result-title").textContent = won
        ? "🎉 Congratulations!" : "So close!";

    $("result-message").textContent = won
        ? `Level ${level} complete! Total score: ${score}`
        : "You're out of moves. Give it another try!";

    $("next-level-btn").hidden = !won;
    $("play-again-btn").hidden = won;

    if (won) {
        confetti();
        playSound(1100);
        localStorage.setItem("wordHuntLevel", level + 1);
        localStorage.setItem("wordHuntScore", score);
    }
}

function startLevel() {
    startingScore = score;
    generateBoard();
    restart();
}

function restart() {
    if (!board.length) return;

    moves = Math.max(3, Math.round(10 / 1.02 ** (level - 1)));
    score = startingScore;
    position = 0;
    selected = [];
    found = [];
    finished = false;
    dragging = false;

    $("result-modal").hidden = true;
    $("message").textContent = "Drag letters to form a word!";

    render();
    animate("board", "new-level");
}

$("submit-btn")?.remove();
$("hint-btn").onclick = hint;
$("restart-btn").onclick = restart;
$("play-again-btn").onclick = restart;

$("clear-btn").onclick = () => {
    dragging = false;
    selected = [];
    render();
};

$("next-level-btn").onclick = () => {
    level++;
    startLevel();
};

if ($("play-btn")) {
    $("play-btn").onclick = () => $("welcome-modal").hidden = true;
}

if ($("sound-btn")) {
    $("sound-btn").onclick = () => {
        soundEnabled = !soundEnabled;
        $("sound-btn").textContent = `Sound: ${soundEnabled ? "On" : "Off"}`;
        playSound();
    };
}

if ($("reset-btn")) {
    $("reset-btn").onclick = () => {
        if (confirm("Reset all your progress?")) {
            ["wordHuntLevel", "wordHuntScore", "highScore"]
                .forEach(key => localStorage.removeItem(key));

            location.reload();
        }
    };
}

window.addEventListener("resize", drawConnections);

fetch("words.json")
    .then(res => res.json())
    .then(words => {
        dictionary = new Set(words.map(w => w.toUpperCase()));

        dictionary.forEach(word => {
            if (/^[A-Z]{3,4}$/.test(word)) {
                (wordGroups[word[0]] ||= []).push(word);
            }
        });

        startLevel();
    })
    .catch(() => {
        $("message").textContent = "Could not load or generate the game.";
    });