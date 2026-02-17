// ====================
// Skribbl Helper Script
// ====================

let wordList = [];
let wordsByLength = {};
let suggestionListElement = null;

// Load saved wordlist from localStorage
const saved = localStorage.getItem("skrWordList");
if (saved) wordList = JSON.parse(saved);

// Load JSON wordlist and merge with saved
fetch(chrome.runtime.getURL("wordlist.json"))
  .then(res => res.json())
  .then(data => {
    const lowerData = data.map(w => w.toLowerCase());
    wordList = Array.from(new Set([...wordList, ...lowerData])); // merge
    groupWordsByLength();
    spaSafeSuggestionObserver();
    initWordLearning();
  });

// --------------------
// Group words by length
// --------------------
function groupWordsByLength() {
    wordsByLength = {};
    wordList.forEach(word => {
        const len = word.length;
        if (!wordsByLength[len]) wordsByLength[len] = [];
        wordsByLength[len].push(word);
    });
}

// =====================
// SPA-Safe Suggestion Box Observer
// =====================
function spaSafeSuggestionObserver() {
    const observer = new MutationObserver(() => {
        const container = document.querySelector(".hints .container");

        if (container) {
            // Game started: create box if missing
            if (!document.querySelector("#skribbl-suggestions")) {
                createSuggestionBox();
                initializeHintObserver(container);
            }
        } else {
            // No game / homepage: remove suggestion box if exists
            const existing = document.querySelector("#skribbl-suggestions");
            if (existing) existing.remove();
            suggestionListElement = null;
        }
    });

    observer.observe(document.body, { childList: true, subtree: true });
}

// --------------------
// Initialize hints mutation observer for live suggestions
// --------------------
function initializeHintObserver(container) {
    const observer = new MutationObserver(() => {
        const pattern = getCurrentPattern();
        if (!pattern || !pattern.includes("_")) {
            suggestionListElement.innerHTML = "";
            return;
        }
        const matches = findMatches(pattern);
        displayMatches(matches);
    });

    observer.observe(container, {
        childList: true,
        subtree: true,
        characterData: true
    });
}

// --------------------
// Extract pattern from hints (multi-word + spaces)
// --------------------
function getCurrentPattern() {
    const hintContainer = document.querySelector(".hints .container");
    if (!hintContainer) return null;

    const hintElements = hintContainer.querySelectorAll(".hint");
    if (!hintElements.length) return null;

    let pattern = "";
    hintElements.forEach(el => {
        let char = el.textContent;
        if (char === "_") pattern += "_";
        else if (char === " " || char === "\u00A0" || char === "" || char.charCodeAt(0) === 160) {
            pattern += " ";
        } else pattern += char.toLowerCase();
    });
    return pattern;
}

// --------------------
// Find matches using regex
// --------------------
function findMatches(pattern) {
    const regexPattern = "^" +
        pattern.replace(/ /g, "\\s")
               .replace(/_/g, "[a-zA-Z]") +
        "$";

    const regex = new RegExp(regexPattern, "i");
    const possibleWords = wordsByLength[pattern.length] || [];

    // Show all matches, scroll handled by CSS
    return possibleWords.filter(word => regex.test(word));
}


// --------------------
// Create suggestion box inside .ad-2
// --------------------
function createSuggestionBox() {
    const box = document.createElement("div");
    box.id = "skribbl-suggestions";

    const title = document.createElement("div");
    // title.className = "title";
    // title.innerText = "Suggestions";
    box.appendChild(title);

    const list = document.createElement("div");
    list.id = "suggestion-list";
    box.appendChild(list);

    const adWrapper = document.querySelector(".ad-2");
    if (adWrapper) {
        adWrapper.style.position = "relative";

        box.style.position = "absolute";
        box.style.top = "0";
        box.style.left = "0";
        box.style.width = "100%";
        box.style.height = "100%";
        box.style.overflowY = "auto";
        box.style.background = "rgba(0,0,0,0.85)";
        box.style.color = "#00ff99";
        box.style.padding = "8px";
        box.style.fontSize = "12px";
        box.style.borderRadius = "4px";
        box.style.boxSizing = "border-box";
        box.style.zIndex = "9999";

        adWrapper.appendChild(box);
    } else {
        // fallback
        document.body.appendChild(box);
    }

    suggestionListElement = list;
}

// --------------------
// Display matches (clickable)
// --------------------
function displayMatches(matches) {
    if (!matches.length) {
        suggestionListElement.innerHTML = "<em>-</em>";
        return;
    }

    suggestionListElement.innerHTML = "";

    matches.forEach((word, index) => {
        const span = document.createElement("span");
        span.className = "suggestion-item";
        span.innerText = word;
        span.addEventListener("click", () => typeAndSend(word));
        suggestionListElement.appendChild(span);

        // Add comma wrapped in a span to control color
        if (index < matches.length - 1) {
            const comma = document.createElement("span");
            comma.className = "comma";
            comma.innerText = ", ";
            suggestionListElement.appendChild(comma);
        }
    });
}



// --------------------
// Type message into chat input
// --------------------
function typeMessage(word) {
    const input = document.querySelector(".chat-form input[type='text']");
    if (!input) return;
    input.value = word;
    input.dispatchEvent(new Event("input", { bubbles: true }));
}

// --------------------
// Submit chat form directly
// --------------------
function sendMessage() {
    const form = document.querySelector(".chat-form");
    if (!form) return;
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
}

// --------------------
// Type + Send combined
// --------------------
function typeAndSend(word) {
    typeMessage(word);
    sendMessage();
}

// =====================
// Auto-learn new words
// =====================
function learnNewWord(word) {
    word = word.toLowerCase().trim();
    if (!word || wordList.includes(word)) return;

    wordList.push(word);

    const len = word.length;
    if (!wordsByLength[len]) wordsByLength[len] = [];
    wordsByLength[len].push(word);

    localStorage.setItem("skrWordList", JSON.stringify(wordList));
    console.log("Learned new word:", word);
}

// --------------------
// Detect revealed words from hints or announcements
// --------------------
function initWordLearning() {
    const gameArea = document.querySelector("#game") || document.body;

    const observer = new MutationObserver(() => {
        // a) From fully revealed hints
        const container = document.querySelector(".hints .container");
        if (container) {
            const hints = container.querySelectorAll(".hint.uncover");
            if (hints.length) {
                const word = Array.from(hints).map(el => el.textContent).join("").trim();
                if (word) learnNewWord(word);
            }
        }

        // b) From "The word was" announcement
        const wordEl = document.querySelector("span.word");
        if (wordEl) {
            const word = wordEl.textContent.trim();
            if (word) learnNewWord(word);
        }

    });

    observer.observe(gameArea, { childList: true, subtree: true });
}
