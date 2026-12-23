const $ = id => document.getElementById(id);
const random = items => items[Math.floor(Math.random() * items.length)];
const size = 4, total = 16;

let level = Number(localStorage.getItem("wordHuntLevel")) || 1;
let highScore = Number(localStorage.getItem("highScore")) || 0;
let score = 0, moves = 10, target = 250;
let board = [], selected = [], found = [];
let dictionary = new Set(), prefixes = new Set();
let dragging = false, busy = true, finished = false;
let soundEnabled = false, audio, lastTile;
let shuffles = 2, hints = 3;

function adjacent(a, b) {
    return a !== b &&
        Math.abs(Math.floor(a / size) - Math.floor(b / size)) <= 1 &&
        Math.abs(a % size - b % size) <= 1;
}

function getWord(path = selected) {
    return path.map(i => board[i]).join("");
}

function getDifficulty() {
    if (level < 5) return { moves: 10, target: 250 };
    if (level < 10) return { moves: 9, target: 240 };
    if (level < 15) return { moves: 8, target: 230 };
    if (level < 20) return { moves: 7, target: 220 };
    if (level < 25) return { moves: 6, target: 200 };
    if (level < 30) return { moves: 5, target: 180 };
    return { moves: 4, target: 150 };
}

function randomLetter() {
    if (Math.random() < 0.4) return random("AEIOU");

    if (Math.random() < Math.min(0.18, level * 0.004)) {
        return random("JKQXZ");
    }

    return random("BCDFGHLMNPRSTVWY");
}

function requiredWordLength() {
    const average = (target - score) / Math.max(1, moves);

    if (average <= 30) return 3;
    if (average <= 40) return 4;
    if (average <= 75) return 5;
    if (average <= 120) return 6;

    return 7;
}

function findWord(minLength = 3) {
    function search(path) {
        const word = getWord(path);

        if (!prefixes.has(word)) return null;

        if (word.length >= minLength && dictionary.has(word)) {
            return path;
        }

        if (path.length >= 8) return null;

        for (let i = 0; i < total; i++) {
            if (!path.includes(i) && adjacent(path.at(-1), i)) {
                const result = search([...path, i]);

                if (result) return result;
            }
        }

        return null;
    }

    for (let i = 0; i < total; i++) {
        const result = search([i]);

        if (result) return result;
    }

    return null;
}

function ensurePlayable() {
    const minLength = requiredWordLength();

    if (findWord(minLength)) return;

    const commonWords = [
        "CAT", "DOG", "SUN", "MAP", "RED",
        "TREE", "RAIN", "STAR", "MOON", "FISH",
        "APPLE", "HOUSE", "PLANT", "WATER",
        "LIGHT", "SMILE", "TRAIN", "CLOUD",
        "FLOWER", "PLANET", "FOREST", "SUMMER",
        "GARDEN", "ORANGE", "SILVER",
        "PICTURE", "ANIMALS", "MORNING",
        "JOURNEY", "RAINBOW", "KITCHEN"
    ];

    const options = commonWords.filter(word =>
        word.length >= minLength && dictionary.has(word)
    );

    if (!options.length) {
        throw new Error("Dictionary is missing fallback words");
    }

    const word = random(options);

    function createPath(path) {
        if (path.length === word.length) return path;

        const neighbors = Array.from(
            { length: total }, (_, i) => i
        ).filter(i =>
            !path.includes(i) && adjacent(path.at(-1), i)
        );

        while (neighbors.length) {
            const next = neighbors.splice(
                Math.floor(Math.random() * neighbors.length), 1
            )[0];

            const result = createPath([...path, next]);

            if (result) return result;
        }

        return null;
    }

    const path = createPath([
        Math.floor(Math.random() * total)
    ]);

    path.forEach((index, i) => board[index] = word[i]);
}

function generateBoard() {
    board = Array.from(
        { length: total }, () => randomLetter()
    );

    ensurePlayable();
}

function render(falling = []) {
    if ($("board").children.length !== total) {
        $("board").innerHTML = board.map((_, i) =>
            `<div class="tile" data-index="${i}"></div>`
        ).join("");
    }

    board.forEach((letter, i) => {
        const tile = $("board").children[i];

        tile.textContent = letter;
        tile.className = "tile";

        if (selected.includes(i)) {
            tile.classList.add("selected");
        }

        if (falling.includes(i)) {
            tile.classList.add("falling");
        }
    });

    $("level").textContent = level;
    $("moves").textContent = moves;
    $("score").textContent = score;

    if ($("target-score")) {
        $("target-score").textContent = target;
    }

    $("target").textContent = `${score} / ${target}`;

    $("progress-bar").style.width =
        Math.min(100, score / target * 100) + "%";

    $("current-word").textContent = getWord() || "---";
    $("shuffle-btn").textContent = `Shuffle (${shuffles})`;
    $("hint-btn").textContent = `Hint (${hints})`;

    $("found-words").innerHTML = found.map(word =>
        `<span class="word-tag">${word}</span>`
    ).join("");

    highScore = Math.max(highScore, score);

    $("high-score").textContent = highScore;

    localStorage.setItem("highScore", highScore);

    drawConnections();
}

function selectTile(i) {
    if (busy || finished) return;

    if (selected.length > 1 && i === selected.at(-2)) {
        selected.pop();
    } else {
        if (selected.includes(i)) return;

        if (selected.length && !adjacent(selected.at(-1), i)) {
            return;
        }

        selected.push(i);

        playSound(400 + selected.length * 60);
    }

    render();
}

$("board").onpointerdown = e => {
    if (busy || finished) return;

    const tile = e.target.closest(".tile");

    if (!tile) return;

    e.preventDefault();

    selected = [];
    dragging = true;
    lastTile = Number(tile.dataset.index);

    selectTile(lastTile);
};

document.addEventListener("pointermove", e => {
    if (!dragging) return;

    const tile = document.elementFromPoint(
        e.clientX, e.clientY
    )?.closest(".tile");

    if (tile && Number(tile.dataset.index) !== lastTile) {
        lastTile = Number(tile.dataset.index);

        selectTile(lastTile);
    }
});

document.addEventListener("pointerup", () => {
    if (!dragging) return;

    dragging = false;

    submitWord();
});

document.addEventListener("pointercancel", () => {
    if (!dragging) return;

    dragging = false;
    selected = [];

    render();
});

function animate(id, animation) {
    $(id).classList.remove(animation);

    void $(id).offsetWidth;

    $(id).classList.add(animation);
}

function submitWord() {
    if (busy || finished) return;

    const word = getWord();

    if (word.length < 3 || !dictionary.has(word)) {
        $("message").textContent = "Not quite! Try another word.";

        animate("message", "error");
        playSound(180);

        selected = [];

        render();

        return;
    }

    busy = true;

    const points = word.length >= 7 ? 200 :
        word.length === 6 ? 120 :
        word.length === 5 ? 75 : word.length * 10;

    score += points;
    moves--;

    found.push(word);

    let bonus = "";

    if (word.length >= 6) {
        moves++;
        bonus = " +1 extra move!";
    }

    $("message").textContent =
        `${word}! +${points} points${bonus}`;

    render();

    animate("score", "success");
    playSound(850);

    selected.forEach(i =>
        $("board").children[i].classList.add("removing")
    );

    setTimeout(() => {
        selected.forEach(i => board[i] = null);

        selected = [];

        dropLetters();

        if (score >= target) {
            endGame(true);
        } else if (moves <= 0) {
            endGame(false);
        } else if (!findWord()) {
            generateBoard();

            render([...Array(total).keys()]);

            $("message").textContent = "Fresh letters!";
        }

        busy = false;
    }, 260);
}

function dropLetters() {
    const falling = [];

    for (let col = 0; col < size; col++) {
        const remaining = [];

        for (let row = size - 1; row >= 0; row--) {
            const letter = board[row * size + col];

            if (letter) remaining.push(letter);
        }

        for (let row = size - 1; row >= 0; row--) {
            const i = row * size + col;
            const letter = remaining.shift() || randomLetter();

            if (board[i] !== letter) falling.push(i);

            board[i] = letter;
        }
    }

    if (moves > 0 && score < target) {
        const before = [...board];

        ensurePlayable();

        board.forEach((letter, i) => {
            if (letter !== before[i] && !falling.includes(i)) {
                falling.push(i);
            }
        });
    }

    render(falling);
}

function hint() {
    if (busy || finished || dragging) return;

    if (!hints) {
        $("message").textContent = "No hints left!";
        return;
    }

    const result = findWord(requiredWordLength()) || findWord();

    if (result) {
        hints--;

        selected = result;

        render();

        $("message").textContent = `Hint: ${getWord()}`;
    }
}

function shuffle() {
    if (busy || finished || dragging) return;

    if (!shuffles) {
        $("message").textContent = "No shuffles left!";
        return;
    }

    shuffles--;
    selected = [];

    for (let i = total - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));

        [board[i], board[j]] = [board[j], board[i]];
    }

    ensurePlayable();

    render([...Array(total).keys()]);

    $("message").textContent = "Board shuffled!";
}

function drawConnections() {
    const svg = $("connections");
    const bounds = svg.getBoundingClientRect();

    svg.innerHTML = "";

    for (let i = 1; i < selected.length; i++) {
        const a = $("board").children[
            selected[i - 1]
        ].getBoundingClientRect();

        const b = $("board").children[
            selected[i]
        ].getBoundingClientRect();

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
    volume.gain.value = .04;

    tone.start();
    tone.stop(audio.currentTime + .12);
}

function confetti() {
    const colors = [
        "#8874f5",
        "#ffd166",
        "#74d9ad",
        "#ff91b8"
    ];

    $("confetti").innerHTML = Array.from(
        { length: 70 }, () =>
            `<div class="confetti-piece" style="
                left:${Math.random() * 100}%;
                background:${random(colors)};
                animation-delay:${Math.random()}s">
            </div>`
    ).join("");

    setTimeout(() => $("confetti").innerHTML = "", 4000);
}

function endGame(won) {
    finished = true;

    $("result-modal").hidden = false;

    $("result-title").textContent = won
        ? "🎉 Congratulations!" : "So close!";

    $("result-message").textContent = won
        ? `Level ${level} complete! You earned ${score} points.`
        : `You scored ${score} out of ${target} points. Try again!`;

    $("next-level-btn").hidden = !won;
    $("play-again-btn").hidden = won;

    if (won) {
        confetti();
        playSound(1100);

        localStorage.setItem("wordHuntLevel", level + 1);
    }
}

function startLevel() {
    if (!dictionary.size) return;

    const difficulty = getDifficulty();

    score = 0;
    moves = difficulty.moves;
    target = difficulty.target;
    shuffles = 2;
    hints = 3;
    selected = [];
    found = [];
    finished = false;
    dragging = false;
    busy = false;

    generateBoard();

    $("result-modal").hidden = true;
    $("message").textContent = "Drag letters to form a word!";

    render([...Array(total).keys()]);
}

$("hint-btn").onclick = hint;

$("shuffle-btn").onclick = shuffle;

$("restart-btn").onclick = () => {
    if (!busy && !dragging && !finished) {
        startLevel();
    }
};

$("play-again-btn").onclick = startLevel;

$("next-level-btn").onclick = () => {
    level++;

    startLevel();
};

$("sound-btn").onclick = () => {
    soundEnabled = !soundEnabled;

    $("sound-btn").textContent =
        `Sound: ${soundEnabled ? "On" : "Off"}`;

    playSound();
};

$("reset-btn").onclick = () => {
    if (confirm("Reset all your progress?")) {
        ["wordHuntLevel", "wordHuntScore", "highScore"]
            .forEach(key => localStorage.removeItem(key));

        location.reload();
    }
};

window.addEventListener("resize", drawConnections);

fetch("words.json")
    .then(res => res.json())
    .then(words => {
        dictionary = new Set(
            words.map(w => w.toUpperCase())
                .filter(w => /^[A-Z]{3,16}$/.test(w))
        );

        dictionary.forEach(word => {
            for (let i = 1; i <= word.length; i++) {
                prefixes.add(word.slice(0, i));
            }
        });

        startLevel();
    })
    .catch(error => {
        console.error(error);

        $("message").textContent = "Could not load game.";
    });